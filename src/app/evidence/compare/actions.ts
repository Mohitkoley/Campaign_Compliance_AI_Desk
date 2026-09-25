"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import { storageBucket } from "@/lib/env";
import { appendAuditEntry, hashContent } from "@/lib/evidence/integrity";
import { extractMedia, NoVideoStreamError } from "@/lib/media/fingerprint";
import {
  backfillFingerprints,
  findOverlappingVideos,
  loadStoredVideo,
  runComparison,
  storeFingerprint,
  type ComparableVideo,
} from "@/lib/media/video-comparison-service";
import { buildFingerprint } from "@/lib/media/video-match";
import { recordUsage } from "@/lib/usage/meter";
import { safeFileName } from "@/lib/utils";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

type Context = Awaited<ReturnType<typeof requireUser>>;

/**
 * Preserves an uploaded video as an evidence item, decodes it, and stores its
 * fingerprint. The file is kept even if decoding later fails elsewhere.
 */
async function preserveVideo({
  context,
  file,
  role,
  title,
  sourceUrl,
  observedAt,
  notes,
}: {
  context: Context;
  file: File;
  role: "original" | "copy";
  title: string;
  sourceUrl: string | null;
  observedAt: string | null;
  notes: string | null;
}): Promise<ComparableVideo> {
  const bytes = Buffer.from(await file.arrayBuffer());

  let media;
  try {
    media = await extractMedia(bytes);
  } catch (error) {
    throw new Error(
      error instanceof NoVideoStreamError
        ? `"${file.name}" is not a video that can be read. Upload an MP4, MOV, or WebM file.`
        : `"${file.name}" could not be decoded.`,
    );
  }

  const contentHash = hashContent(bytes);
  const path = `${context.profile.organization_id}/${context.user.id}/${role}-${crypto.randomUUID()}-${safeFileName(file.name)}`;

  const { error: uploadError } = await context.supabase.storage
    .from(storageBucket)
    .upload(path, bytes, {
      contentType: file.type || "video/mp4",
      upsert: false,
    });

  if (uploadError) throw new Error(uploadError.message);

  const { data: evidence, error: evidenceError } = await context.supabase
    .from("evidence_items")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      title,
      source_url: sourceUrl,
      file_path: path,
      evidence_type: "video",
      risk_classification:
        role === "original"
          ? "Reference original supplied by the campaign"
          : "Potentially modified copy / requires verification",
      notes,
      observed_at: observedAt,
      content_hash: contentHash,
    })
    .select("id")
    .single();

  if (evidenceError || !evidence) {
    throw new Error(evidenceError?.message ?? "Unable to record the evidence item.");
  }

  const fingerprint = await storeFingerprint({
    context,
    media,
    role,
    title,
    filePath: path,
    contentHash,
    evidenceItemId: evidence.id,
  });

  await recordUsage({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
    userId: context.user.id,
    events: [
      {
        eventType: "storage_bytes",
        quantity: bytes.byteLength,
        unit: "bytes",
        entityType: "evidence_item",
        entityId: evidence.id,
        sourceType: "video",
      },
    ],
  });

  return {
    media,
    title,
    filePath: path,
    contentHash,
    fingerprintId: fingerprint.id,
    evidenceItemId: evidence.id,
  };
}

/**
 * Compares an original with a copy, or, when no copy is attached, searches
 * every preserved video for modified copies of the original.
 *
 * Both files are preserved as evidence with content hashes before anything
 * is compared, so the record exists even if the comparison fails.
 */
export async function compareVideos(formData: FormData) {
  const context = await requireUser();

  const title = getString(formData, "title");
  const notes = getString(formData, "notes") || null;
  const sourceUrl = getString(formData, "source_url") || null;
  const observedAtInput = getString(formData, "observed_at");
  const observedAt = observedAtInput ? new Date(observedAtInput).toISOString() : null;
  const originalFile = formData.get("original");
  const copyFile = formData.get("copy");

  if (!title) {
    throw new Error("Give the original a title so it can be found later.");
  }

  if (!(originalFile instanceof File) || originalFile.size === 0) {
    throw new Error("Upload the original video.");
  }

  const hasCopy = copyFile instanceof File && copyFile.size > 0;

  const original = await preserveVideo({
    context,
    file: originalFile,
    role: "original",
    title: `Original: ${title}`,
    sourceUrl: null,
    observedAt: null,
    notes,
  });

  if (hasCopy) {
    const suspect = await preserveVideo({
      context,
      file: copyFile,
      role: "copy",
      title: `Copy: ${title}`,
      sourceUrl,
      observedAt,
      notes,
    });

    const comparison = await runComparison({
      context,
      original,
      suspect,
      trigger: "pair",
      describe: true,
    });
    const id = await comparison.save();

    revalidatePath("/evidence/compare");
    revalidatePath("/evidence");
    redirect(`/evidence/compare/${id}`);
  }

  // Search mode: find modified copies of the original among preserved media.
  const searchId = crypto.randomUUID();
  await backfillFingerprints(context);

  const { scanned, matches } = await findOverlappingVideos({
    context,
    frameHashes: buildFingerprint(original.media).frameHashes,
    excludeFilePath: original.filePath,
    direction: "stored_is_copy",
  });

  let recorded = 0;
  for (const [index, match] of matches.entries()) {
    const suspect = await loadStoredVideo(context, match);
    if (!suspect) continue;
    const comparison = await runComparison({
      context,
      original,
      suspect,
      trigger: "search",
      searchId,
      // Describing every match would multiply the wait; the best match gets
      // a description and the rest can be re-run as a pair.
      describe: index === 0,
    });
    await comparison.save();
    recorded += 1;
  }

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "video_comparison.search_completed",
      entity_type: "media_fingerprint",
      entity_id: original.fingerprintId,
      metadata: {
        search_id: searchId,
        original_content_hash: original.contentHash,
        videos_scanned: scanned,
        matches_recorded: recorded,
      },
    },
  });

  revalidatePath("/evidence/compare");
  revalidatePath("/evidence");
  redirect(`/evidence/compare?search=${searchId}&scanned=${scanned}&found=${recorded}`);
}
