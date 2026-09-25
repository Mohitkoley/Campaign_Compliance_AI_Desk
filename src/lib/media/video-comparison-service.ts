import "server-only";

import { describeVideoDifferences } from "@/lib/ai/video-comparison";
import type { requireUser } from "@/lib/auth";
import { storageBucket } from "@/lib/env";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { extractMedia } from "@/lib/media/fingerprint";
import {
  algorithmVersion,
  buildFingerprint,
  compareMedia,
  fromStoredFrameHashes,
  quickOverlapSeconds,
  toStoredFingerprint,
  type ComparisonResult,
  type ExtractedMedia,
  type Hash64,
} from "@/lib/media/video-match";
import { recordUsage } from "@/lib/usage/meter";

/**
 * Storage and search around the pure comparison in `video-match.ts`.
 *
 * Every preserved video gets a fingerprint row. That is what lets a campaign
 * upload its original once and find every modified copy already sitting in
 * its evidence, and lets a newly checked clip be traced back to a registered
 * original automatically.
 */

type Context = Awaited<ReturnType<typeof requireUser>>;

/** A video on hand for a comparison: its decoded media plus its records. */
export type ComparableVideo = {
  media: ExtractedMedia;
  title: string;
  filePath: string;
  contentHash: string | null;
  fingerprintId: string | null;
  evidenceItemId: string | null;
};

type FingerprintRow = {
  id: string;
  role: "original" | "copy";
  title: string | null;
  file_path: string;
  content_hash: string | null;
  duration_seconds: number;
  frame_hashes: (string | null)[];
  evidence_item_id: string | null;
};

/** How much overlap makes a preserved video worth a full comparison. */
const minOverlapSeconds = 3;
/** Most candidates given a full comparison in one search. */
const maxCandidates = 5;
/** Most unfingerprinted videos decoded on the way into one search. */
const maxBackfill = 5;

export async function storeFingerprint({
  context,
  media,
  role,
  title,
  filePath,
  contentHash,
  evidenceItemId = null,
  forensicsCheckId = null,
}: {
  context: Context;
  media: ExtractedMedia;
  role: "original" | "copy";
  title: string;
  filePath: string;
  contentHash: string | null;
  evidenceItemId?: string | null;
  forensicsCheckId?: string | null;
}) {
  const stored = toStoredFingerprint(buildFingerprint(media));

  const { data, error } = await context.supabase
    .from("media_fingerprints")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      evidence_item_id: evidenceItemId,
      forensics_check_id: forensicsCheckId,
      role,
      title,
      file_path: filePath,
      content_hash: contentHash,
      duration_seconds: stored.duration_seconds,
      sample_rate: stored.sample_rate,
      frame_hashes: stored.frame_hashes,
      truncated: media.truncated,
      algorithm_version: algorithmVersion,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to record the video fingerprint.");
  }

  return { id: data.id as string, frameHashes: fromStoredFrameHashes(stored.frame_hashes) };
}

async function downloadFile(context: Context, filePath: string) {
  const { data, error } = await context.supabase.storage.from(storageBucket).download(filePath);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}

/**
 * Fingerprints preserved videos that predate this feature, a few at a time,
 * so searches cover them without a separate migration job.
 */
export async function backfillFingerprints(context: Context) {
  const [{ data: evidence }, { data: existing }] = await Promise.all([
    context.supabase
      .from("evidence_items")
      .select("id, title, file_path, content_hash")
      .eq("evidence_type", "video")
      .not("file_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(200),
    context.supabase.from("media_fingerprints").select("file_path").limit(2000),
  ]);

  const known = new Set((existing ?? []).map((row) => row.file_path as string));
  const pending = (evidence ?? [])
    .filter((row) => row.file_path && !known.has(row.file_path))
    .slice(0, maxBackfill);

  let added = 0;
  for (const row of pending) {
    try {
      const bytes = await downloadFile(context, row.file_path);
      if (!bytes) continue;
      const media = await extractMedia(bytes);
      await storeFingerprint({
        context,
        media,
        role: "copy",
        title: row.title ?? "Preserved video",
        filePath: row.file_path,
        contentHash: row.content_hash ?? null,
        evidenceItemId: row.id,
      });
      added += 1;
    } catch {
      // An unreadable file stays unfingerprinted; the search still runs.
    }
  }

  return added;
}

/**
 * Preserved videos that share footage with `frameHashes`, best first.
 *
 * `direction` says which way round the overlap is measured. Searching from an
 * original asks how much of each stored video comes from it; tracing a copy
 * asks how much of the copy comes from each stored original.
 */
export async function findOverlappingVideos({
  context,
  frameHashes,
  excludeFilePath,
  direction,
}: {
  context: Context;
  frameHashes: Hash64[];
  excludeFilePath: string;
  direction: "stored_is_copy" | "stored_is_original";
}) {
  let query = context.supabase
    .from("media_fingerprints")
    .select("id, role, title, file_path, content_hash, duration_seconds, frame_hashes, evidence_item_id")
    .neq("file_path", excludeFilePath)
    .order("created_at", { ascending: false })
    .limit(500);

  if (direction === "stored_is_original") query = query.eq("role", "original");

  const { data } = await query;
  const rows = (data ?? []) as FingerprintRow[];

  const scored = rows.map((row) => {
    const stored = fromStoredFrameHashes(row.frame_hashes);
    const overlap =
      direction === "stored_is_copy"
        ? quickOverlapSeconds(frameHashes, stored)
        : quickOverlapSeconds(stored, frameHashes);
    const copyDuration =
      direction === "stored_is_copy" ? Number(row.duration_seconds) : frameHashes.length / 2;
    return { row, overlap, copyDuration };
  });

  return {
    scanned: rows.length,
    matches: scored
      .filter(
        ({ overlap, copyDuration }) =>
          overlap >= Math.min(minOverlapSeconds, Math.max(copyDuration * 0.5, 1)),
      )
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, maxCandidates)
      .map(({ row, overlap }) => ({ ...row, overlap })),
  };
}

/** Decodes a stored video for a full comparison. Null if it cannot be read. */
export async function loadStoredVideo(
  context: Context,
  row: Pick<FingerprintRow, "id" | "title" | "file_path" | "content_hash" | "evidence_item_id">,
): Promise<ComparableVideo | null> {
  const bytes = await downloadFile(context, row.file_path);
  if (!bytes) return null;
  try {
    return {
      media: await extractMedia(bytes),
      title: row.title ?? "Preserved video",
      filePath: row.file_path,
      contentHash: row.content_hash,
      fingerprintId: row.id,
      evidenceItemId: row.evidence_item_id,
    };
  } catch {
    return null;
  }
}

async function signedUrl(context: Context, path: string) {
  const { data } = await context.supabase.storage
    .from(storageBucket)
    .createSignedUrl(path, 60 * 30);
  return data?.signedUrl ?? null;
}

/**
 * Compares two videos and, unless `save` is false, records the comparison.
 * When `describe` is set, Gemini is asked to put the differences into words;
 * that step is optional and a failure there does not fail the comparison.
 */
export async function runComparison({
  context,
  original,
  suspect,
  trigger,
  searchId = null,
  forensicsCheckId = null,
  describe,
}: {
  context: Context;
  original: ComparableVideo;
  suspect: ComparableVideo;
  trigger: "pair" | "search" | "forensics_check";
  searchId?: string | null;
  forensicsCheckId?: string | null;
  describe: boolean;
}) {
  const started = Date.now();

  const result: ComparisonResult = compareMedia({
    original: original.media,
    suspect: suspect.media,
    identicalFile: Boolean(
      original.contentHash && original.contentHash === suspect.contentHash,
    ),
  });

  let description: Awaited<ReturnType<typeof describeVideoDifferences>> = null;
  if (
    describe &&
    (result.relationship === "modified_copy" || result.relationship === "partial_reuse")
  ) {
    const [originalUrl, suspectUrl] = await Promise.all([
      signedUrl(context, original.filePath),
      signedUrl(context, suspect.filePath),
    ]);
    if (originalUrl && suspectUrl) {
      description = await describeVideoDifferences({ originalUrl, suspectUrl, result }).catch(
        () => null,
      );
    }
  }

  return { result, description, durationMs: Date.now() - started, save: saveComparison };

  async function saveComparison(overrides: { forensicsCheckId?: string | null } = {}) {
    const checkId = overrides.forensicsCheckId ?? forensicsCheckId;
    const durationMs = Date.now() - started;

    const { data, error } = await context.supabase
      .from("video_comparisons")
      .insert({
        organization_id: context.profile.organization_id,
        created_by: context.user.id,
        original_fingerprint_id: original.fingerprintId,
        suspect_fingerprint_id: suspect.fingerprintId,
        original_evidence_item_id: original.evidenceItemId,
        suspect_evidence_item_id: suspect.evidenceItemId,
        forensics_check_id: checkId,
        original_title: original.title,
        suspect_title: suspect.title,
        original_file_path: original.filePath,
        suspect_file_path: suspect.filePath,
        original_content_hash: original.contentHash,
        suspect_content_hash: suspect.contentHash,
        trigger,
        search_id: searchId,
        relationship: result.relationship,
        summary: result.summary,
        suspect_coverage: result.suspect_coverage,
        original_coverage: result.original_coverage,
        findings: result.findings,
        result,
        ai_description: description?.description ?? null,
        model_name: description?.modelName ?? null,
        algorithm_version: result.algorithm_version,
        assessment_duration_ms: durationMs,
        human_review_required: true,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Unable to record the comparison.");
    }

    await appendAuditEntry({
      supabase: context.supabase,
      entry: {
        organization_id: context.profile.organization_id,
        actor_id: context.user.id,
        actor_name: context.profile.full_name,
        actor_role: context.profile.role,
        action: "video_comparison.created",
        entity_type: "video_comparison",
        entity_id: data.id,
        metadata: {
          trigger,
          relationship: result.relationship,
          original_content_hash: original.contentHash,
          suspect_content_hash: suspect.contentHash,
          finding_count: result.findings.length,
          algorithm_version: result.algorithm_version,
        },
      },
    });

    await recordUsage({
      supabase: context.supabase,
      organizationId: context.profile.organization_id,
      userId: context.user.id,
      events: [
        {
          eventType: "video_comparison",
          entityType: "video_comparison",
          entityId: data.id,
          sourceType: "video",
          modelName: description?.modelName ?? null,
          metadata: {
            trigger,
            assessment_duration_ms: durationMs,
            analysed_seconds: result.original_duration + result.suspect_duration,
          },
        },
      ],
    });

    return data.id as string;
  }
}

/**
 * Traces a video just checked by the forensics desk back to a registered
 * original. Fingerprints the video either way, so later searches find it.
 *
 * Returns what was found and a `save` to call once the forensics check row
 * exists, so the comparison can point at it.
 */
export async function traceToOriginal({
  context,
  bytes,
  title,
  filePath,
  contentHash,
  evidenceItemId,
}: {
  context: Context;
  bytes: ArrayBuffer | Buffer;
  title: string;
  filePath: string;
  contentHash: string | null;
  evidenceItemId: string | null;
}) {
  const media = await extractMedia(bytes);
  const fingerprint = await storeFingerprint({
    context,
    media,
    role: "copy",
    title,
    filePath,
    contentHash,
    evidenceItemId,
  });

  const linkFingerprint = async (checkId: string) => {
    await context.supabase
      .from("media_fingerprints")
      .update({ forensics_check_id: checkId })
      .eq("id", fingerprint.id);
  };

  const { matches } = await findOverlappingVideos({
    context,
    frameHashes: fingerprint.frameHashes,
    excludeFilePath: filePath,
    direction: "stored_is_original",
  });

  const original = matches[0] ? await loadStoredVideo(context, matches[0]) : null;
  if (!original) {
    return { match: null, save: linkFingerprint };
  }

  const comparison = await runComparison({
    context,
    original,
    suspect: {
      media,
      title,
      filePath,
      contentHash,
      fingerprintId: fingerprint.id,
      evidenceItemId,
    },
    trigger: "forensics_check",
    // The forensics check is already waiting on one Gemini call.
    describe: false,
  });

  return {
    match: { originalTitle: original.title, result: comparison.result },
    save: async (checkId: string) => {
      await linkFingerprint(checkId);
      return comparison.save({ forensicsCheckId: checkId });
    },
  };
}
