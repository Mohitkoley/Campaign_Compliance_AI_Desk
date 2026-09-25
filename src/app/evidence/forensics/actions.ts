"use server";

import { revalidatePath } from "next/cache";

import {
  analyzeMediaForensics,
  matchOfficialHandle,
  type OfficialHandle,
} from "@/lib/ai/forensics";
import { appendAuditEntry, hashContent } from "@/lib/evidence/integrity";
import { traceToOriginal } from "@/lib/media/video-comparison-service";
import { relationshipSignal } from "@/lib/media/video-match";
import { startTiming } from "@/lib/telemetry/timing";
import { recordUsage } from "@/lib/usage/meter";
import { requireUser } from "@/lib/auth";
import { sourceTypeFromMimeType } from "@/lib/creatives/ingest";
import { storageBucket } from "@/lib/env";
import { dispatchNotifications } from "@/lib/notifications/dispatch";
import { safeFileName } from "@/lib/utils";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Runs a manipulation and impersonation check on a suspected piece of media
 * and preserves it as evidence.
 *
 * Only uploaded files are accepted. The source URL is recorded as metadata but
 * never fetched: pulling arbitrary campaign-season URLs server-side would make
 * this endpoint a request proxy.
 */
export async function runForensicsCheck(formData: FormData) {
  const context = await requireUser();

  const timing = startTiming();

  const title = getString(formData, "title");
  const subjectName = getString(formData, "subject_name") || null;
  const sourceUrl = getString(formData, "source_url") || null;
  const notes = getString(formData, "notes") || null;
  // When the media was seen on the platform, as opposed to when it reached
  // this system. The gap between them is the window in which the source post
  // could have been edited or deleted.
  const observedAtInput = getString(formData, "observed_at");
  const observedAt = observedAtInput ? new Date(observedAtInput).toISOString() : null;
  const file = formData.get("file");

  if (!title) {
    throw new Error("Give the suspected media a title so it can be found later.");
  }

  if (!(file instanceof File) || file.size === 0) {
    throw new Error(
      "Upload the media file itself. Save the post first, then attach the saved file.",
    );
  }

  const bytes = await file.arrayBuffer();
  const contentHash = hashContent(bytes);
  const sourceType = sourceTypeFromMimeType(file.type, file.name) ?? "image";

  const path = `${context.profile.organization_id}/${context.user.id}/forensics-${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error: uploadError } = await context.supabase.storage
    .from(storageBucket)
    .upload(path, bytes, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  // Preserve it as evidence first. If the assessment fails, the team still has
  // the file, the hash, and the capture time.
  const { data: evidence, error: evidenceError } = await context.supabase
    .from("evidence_items")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      title,
      source_url: sourceUrl,
      file_path: path,
      evidence_type: sourceType === "video" ? "video" : sourceType === "audio" ? "audio" : "screenshot",
      risk_classification: "Potentially manipulated / requires verification",
      notes,
      observed_at: observedAt,
      content_hash: contentHash,
    })
    .select("id")
    .single();

  if (evidenceError || !evidence) {
    throw new Error(evidenceError?.message ?? "Unable to record the evidence item.");
  }

  // A video may be an edited copy of footage the campaign registered as an
  // original. Tracing runs alongside the assessment and is best-effort: a
  // failure here must never lose the forensics check.
  const tracePromise =
    sourceType === "video"
      ? traceToOriginal({
          context,
          bytes,
          title,
          filePath: path,
          contentHash,
          evidenceItemId: evidence.id,
        }).catch(() => null)
      : Promise.resolve(null);

  const { data: signedUrlData } = await context.supabase.storage
    .from(storageBucket)
    .createSignedUrl(path, 60 * 15);

  const analysis = signedUrlData?.signedUrl
    ? await analyzeMediaForensics({
        fileUrl: signedUrlData.signedUrl,
        sourceType,
      }).catch(() => null)
    : null;

  const assessmentTiming = timing.finish(analysis ? "completed" : "failed");

  const { data: handlesData } = await context.supabase
    .from("official_handles")
    .select("id, owner_name, owner_type, platform, handle, profile_url, verified");

  const handles = (handlesData ?? []) as OfficialHandle[];

  const handleMatch = analysis
    ? matchOfficialHandle({
        claimedIdentity: analysis.report.claimed_identity,
        visibleText: analysis.report.visible_text,
        handles,
      })
    : null;

  const signals = analysis ? [...analysis.report.signals] : [];

  if (handleMatch) {
    signals.push({
      category: "account_presentation",
      observation: handleMatch.note,
      weight: handleMatch.kind === "exact" ? "high" : "medium",
    });
  }

  const trace = await tracePromise;
  const traceSignal = trace?.match
    ? relationshipSignal(trace.match.originalTitle, trace.match.result)
    : null;
  if (traceSignal) signals.push(traceSignal);

  const impersonationIndication = analysis
    ? handleMatch && analysis.report.impersonation_indication === "no_clear_indication"
      ? "possible_indication"
      : analysis.report.impersonation_indication
    : "inconclusive";

  const { data: check, error: checkError } = await context.supabase
    .from("media_forensics_checks")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      evidence_item_id: evidence.id,
      check_type: "combined",
      subject_name: subjectName,
      source_url: sourceUrl,
      file_path: path,
      media_type: sourceType,
      content_hash: contentHash,
      manipulation_indication: analysis?.report.manipulation_indication ?? "inconclusive",
      impersonation_indication: impersonationIndication,
      confidence_note:
        analysis?.report.confidence_note ??
        "Automated assessment was unavailable, so nothing about this media has been assessed. The file and its hash have been preserved for human review.",
      signals,
      matched_handle_id: handleMatch?.handle.id ?? null,
      recommended_actions: analysis?.report.recommended_actions ?? [
        "Preserve the original file, source URL, and capture time.",
        "Have a human reviewer assess the media directly.",
        "Route to legal review before filing a complaint or making any public statement.",
      ],
      report: analysis?.report ?? {},
      analyzer_mode: analysis ? "gemini-forensics" : "unavailable",
      model_name: analysis?.modelName ?? null,
      human_review_required: true,
      observed_at: observedAt,
      ...assessmentTiming,
    })
    .select("id")
    .single();

  if (checkError || !check) {
    throw new Error(checkError?.message ?? "Unable to record the forensics check.");
  }

  await trace?.save(check.id).catch(() => null);

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "forensics.check_created",
      entity_type: "media_forensics_check",
      entity_id: check.id,
      metadata: {
        content_hash: contentHash,
        observed_at: observedAt,
        manipulation_indication: analysis?.report.manipulation_indication ?? "inconclusive",
        impersonation_indication: impersonationIndication,
        matched_handle: handleMatch?.handle.handle ?? null,
        assessment_duration_ms: assessmentTiming.assessment_duration_ms,
      },
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Forensics check: ${title}`,
    record_type: "forensics_check",
    entity_type: "media_forensics_check",
    entity_id: check.id,
    summary: `SHA-256 ${contentHash}. Indications only; human verification required.`,
    file_path: path,
  });

  await recordUsage({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
    userId: context.user.id,
    events: [
      {
        eventType: "forensics_check",
        entityType: "media_forensics_check",
        entityId: check.id,
        sourceType,
        modelName: analysis?.modelName ?? null,
        metadata: { assessment_duration_ms: assessmentTiming.assessment_duration_ms },
      },
      {
        eventType: "storage_bytes",
        quantity: bytes.byteLength,
        unit: "bytes",
        entityType: "media_forensics_check",
        entityId: check.id,
        sourceType,
      },
    ],
  });

  const strong =
    analysis?.report.manipulation_indication === "strong_indication" ||
    analysis?.report.manipulation_indication === "possible_indication" ||
    impersonationIndication === "strong_indication" ||
    impersonationIndication === "possible_indication";

  if (strong) {
    await dispatchNotifications({
      supabase: context.supabase,
      organizationId: context.profile.organization_id,
      eventType: "forensics_completed",
      payload: {
        subject: `Suspected manipulated or impersonating content: ${title}`,
        body: [
          `Manipulation: ${analysis?.report.manipulation_indication ?? "inconclusive"}`,
          `Impersonation: ${impersonationIndication}`,
          analysis?.report.confidence_note ?? "",
          "",
          "Indications only. Verify with a human reviewer before any public statement or complaint.",
        ].join("\n"),
        entityType: "media_forensics_check",
        entityId: check.id,
        riskLevel: "high",
        categories: ["manipulated_media_risk", "impersonation_risk"],
      },
    }).catch(() => 0);
  }

  revalidatePath("/evidence/forensics");
  revalidatePath("/evidence");
}

export async function addOfficialHandle(formData: FormData) {
  const context = await requireUser();

  const ownerName = getString(formData, "owner_name");
  const platform = getString(formData, "platform");
  const handle = getString(formData, "handle");

  if (!ownerName || !platform || !handle) {
    throw new Error("Owner, platform, and handle are all required.");
  }

  const { error } = await context.supabase.from("official_handles").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    owner_name: ownerName,
    owner_type: getString(formData, "owner_type") || "candidate",
    platform,
    handle: handle.replace(/^@+/, ""),
    profile_url: getString(formData, "profile_url") || null,
    verified: getString(formData, "verified") === "on",
    notes: getString(formData, "notes") || null,
  });

  if (error) {
    throw new Error(
      error.code === "23505"
        ? "That handle is already registered for this platform."
        : error.message,
    );
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "official_handle.added",
    entity_type: "official_handle",
    metadata: { platform, handle, owner_name: ownerName },
  });

  revalidatePath("/evidence/forensics");
}

export async function removeOfficialHandle(formData: FormData) {
  const context = await requireUser();
  const id = getString(formData, "id");

  if (!id) {
    throw new Error("Missing handle.");
  }

  await context.supabase.from("official_handles").delete().eq("id", id);

  revalidatePath("/evidence/forensics");
}
