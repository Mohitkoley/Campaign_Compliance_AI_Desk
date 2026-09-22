import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { analyzeCreative } from "@/lib/ai/analyzer";
import { resolveLanguage } from "@/lib/ai/languages";
import { storageBucket } from "@/lib/env";
import { appendAuditEntry, hashContent } from "@/lib/evidence/integrity";
import { dispatchNotifications } from "@/lib/notifications/dispatch";
import { startTiming } from "@/lib/telemetry/timing";
import { recordUsage, type UsageEvent } from "@/lib/usage/meter";
import { formatRiskCard, reportUrlFor } from "@/lib/creatives/risk-card";
import type { AnalysisReport, IntakeChannel, SourceType } from "@/lib/types";
import { safeFileName } from "@/lib/utils";

/**
 * Single ingestion path for a creative.
 *
 * Web uploads, WhatsApp intake, and bulk batches all land here so that one
 * creative is analyzed, recorded, audited, and vaulted the same way regardless
 * of how it arrived.
 */

export type IngestFile = {
  body: Blob | ArrayBuffer | Buffer;
  name: string;
  contentType: string;
};

export type IngestCreativeInput = {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  actorName?: string | null;
  actorRole?: string | null;
  title: string;
  description?: string | null;
  rawText?: string | null;
  language?: string | null;
  sourceType: SourceType;
  file?: IngestFile | null;
  intakeChannel: IntakeChannel;
  batchId?: string | null;
};

export type IngestCreativeResult = {
  creativeId: string;
  analysisId: string;
  report: AnalysisReport;
  detectedLanguage: string | null;
  filePath: string | null;
  title: string;
};

/** How long the analyzer's signed media URL stays valid. */
const signedUrlTtlSeconds = 60 * 15;

export function sourceTypeFromMimeType(
  mimeType: string,
  fileName?: string,
): SourceType | null {
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf") return "pdf";

  const ext = fileName?.split(".").pop()?.toLowerCase();
  if (!ext) return null;
  if (["mp4", "mov", "webm", "m4v", "avi", "mpeg"].includes(ext)) return "video";
  if (["mp3", "wav", "m4a", "ogg", "aac", "opus"].includes(ext)) return "audio";
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  if (ext === "pdf") return "pdf";

  return null;
}

export async function ingestCreative(
  input: IngestCreativeInput,
): Promise<IngestCreativeResult> {
  const { supabase, organizationId, userId } = input;

  // The clock starts at submission, not at the model call: the client
  // experiences upload, extraction and analysis as one wait.
  const timing = startTiming();

  let filePath: string | null = null;
  let contentHash: string | null = null;
  let fileBytes = 0;
  let fileType: string | null = null;
  let signedAnalysisUrl: string | null = null;
  let sourceType = input.sourceType;

  if (input.file) {
    sourceType =
      sourceTypeFromMimeType(input.file.contentType, input.file.name) ?? input.sourceType;

    // Hash before upload so the recorded hash is of exactly what was
    // submitted, independent of anything storage does to it afterwards.
    const bytes =
      input.file.body instanceof Blob
        ? await input.file.body.arrayBuffer()
        : input.file.body;
    contentHash = hashContent(bytes);
    fileBytes = bytes instanceof ArrayBuffer ? bytes.byteLength : bytes.length;

    const path = `${organizationId}/${userId}/${crypto.randomUUID()}-${safeFileName(input.file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from(storageBucket)
      .upload(path, bytes, {
        contentType: input.file.contentType || "application/octet-stream",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    filePath = path;
    fileType = input.file.contentType || input.file.name.split(".").pop() || null;

    // Every media type now needs a readable URL, not just video: extraction
    // pulls on-screen text and speech out of images, PDFs, and audio too.
    const { data: signedUrlData } = await supabase.storage
      .from(storageBucket)
      .createSignedUrl(path, signedUrlTtlSeconds);

    signedAnalysisUrl = signedUrlData?.signedUrl ?? null;
  }

  const declaredLanguage = resolveLanguage(input.language)?.code ?? input.language ?? null;

  const { data: creative, error: creativeError } = await supabase
    .from("creatives")
    .insert({
      organization_id: organizationId,
      created_by: userId,
      title: input.title,
      description: input.description ?? null,
      file_path: filePath,
      file_type: fileType,
      raw_text: input.rawText ?? null,
      source_type: sourceType,
      language: declaredLanguage,
      intake_channel: input.intakeChannel,
      batch_id: input.batchId ?? null,
      content_hash: contentHash,
      status: "ai_analysis_complete",
    })
    .select("id")
    .single();

  if (creativeError || !creative) {
    throw new Error(creativeError?.message ?? "Unable to create creative.");
  }

  const analysis = await analyzeCreative({
    supabase,
    input: {
      title: input.title,
      rawText: input.rawText ?? null,
      sourceType,
      hasFile: Boolean(filePath),
      filePath: filePath ? signedAnalysisUrl : null,
      organizationId,
      language: declaredLanguage,
    },
  });

  const { report, extraction, detectedLanguage } = analysis;

  // "fallback" is a distinct outcome from "completed": the mock analyzer
  // returning quickly must not look like a fast real assessment.
  const assessmentTiming = timing.finish(
    report.analyzer_mode === "mock" ? "fallback" : "completed",
  );

  // Write extraction results back so vernacular content is searchable and the
  // MCMC packet can reuse the transcript without a second model call.
  if (extraction || detectedLanguage) {
    await supabase
      .from("creatives")
      .update({
        detected_language: report.detected_language ?? detectedLanguage,
        language_confidence: extraction?.language_confidence ?? null,
        extracted_text: extraction?.extracted_text || null,
        transcript: extraction?.transcript || null,
        english_gloss: extraction?.english_gloss || null,
      })
      .eq("id", creative.id);
  }

  const { data: analysisRow, error: analysisError } = await supabase
    .from("analysis_results")
    .insert({
      organization_id: organizationId,
      creative_id: creative.id,
      risk_level: report.risk_level,
      risk_categories: report.risk_categories,
      ai_label_required: report.ai_label_required,
      mcmc_review_likely_required: report.mcmc_review_likely_required,
      issues: report.issues,
      safe_rewrite_suggestions: report.safe_rewrite_suggestions,
      human_review_required: report.human_review_required,
      final_recommendation: report.final_recommendation,
      report,
      model_name: analysis.modelName,
      prompt_version: analysis.promptVersion,
      ...assessmentTiming,
    })
    .select("id")
    .single();

  if (analysisError || !analysisRow) {
    throw new Error(analysisError?.message ?? "Unable to create analysis report.");
  }

  if (analysis.retrievedContext.length > 0) {
    await supabase.from("analysis_context_links").insert(
      analysis.retrievedContext.map((chunk) => ({
        organization_id: organizationId,
        analysis_result_id: analysisRow.id,
        creative_id: creative.id,
        knowledge_chunk_id: chunk.chunk_id,
        rank: chunk.rank,
        similarity: chunk.similarity,
        quoted_context: chunk.quoted_context,
      })),
    );
  }

  await appendAuditEntry({
    supabase,
    entry: {
      organization_id: organizationId,
      actor_id: userId,
      actor_name: input.actorName ?? null,
      actor_role: input.actorRole ?? null,
      action: "creative.created_and_analyzed",
      entity_type: "creative",
      entity_id: creative.id,
      metadata: {
        source_type: sourceType,
        analyzer_mode: report.analyzer_mode,
        retrieved_context_count: analysis.retrievedContext.length,
        intake_channel: input.intakeChannel,
        detected_language: report.detected_language ?? detectedLanguage,
        content_hash: contentHash,
        assessment_duration_ms: assessmentTiming.assessment_duration_ms,
      },
    },
  });

  await supabase.from("vault_items").insert({
    organization_id: organizationId,
    created_by: userId,
    title: `Creative report: ${input.title}`,
    record_type: "creative_report",
    entity_type: "creative",
    entity_id: creative.id,
    summary: report.final_recommendation,
    file_path: filePath,
  });

  // Metering, like alerting, never fails the work it describes.
  const usageEvents: UsageEvent[] = [
    {
      eventType: "creative_analyzed",
      entityType: "creative",
      entityId: creative.id,
      intakeChannel: input.intakeChannel,
      sourceType,
      modelName: analysis.modelName,
      metadata: {
        analyzer_mode: report.analyzer_mode,
        assessment_duration_ms: assessmentTiming.assessment_duration_ms,
      },
    },
  ];

  if (fileBytes > 0) {
    usageEvents.push({
      eventType: "storage_bytes",
      quantity: fileBytes,
      unit: "bytes",
      entityType: "creative",
      entityId: creative.id,
      sourceType,
    });
  }

  // Video is the real cost of goods, since multimodal analysis bills by
  // duration. Duration is not extracted yet, so this records the fact of a
  // video rather than guessing a length — a wrong number is worse than none.
  if (sourceType === "video") {
    usageEvents.push({
      eventType: "video_minutes",
      quantity: 0,
      unit: "minutes",
      entityType: "creative",
      entityId: creative.id,
      sourceType,
      metadata: { duration_unknown: true, bytes: fileBytes },
    });
  }

  await recordUsage({ supabase, organizationId, userId, events: usageEvents });

  // Alerting is best effort: a notification outage must not fail an analysis
  // that is already recorded.
  await dispatchNotifications({
    supabase,
    organizationId,
    eventType: "analysis_completed",
    payload: {
      subject: `${report.risk_level.toUpperCase()} risk: ${input.title}`,
      body: formatRiskCard({
        title: input.title,
        report,
        reportUrl: reportUrlFor(creative.id),
        detectedLanguage: report.detected_language ?? detectedLanguage,
      }),
      entityType: "creative",
      entityId: creative.id,
      riskLevel: report.risk_level,
      categories: report.risk_categories,
      data: {
        intake_channel: input.intakeChannel,
        detected_language: report.detected_language ?? detectedLanguage,
        ai_label_required: report.ai_label_required,
        mcmc_review_likely_required: report.mcmc_review_likely_required,
      },
    },
  }).catch(() => 0);

  return {
    creativeId: creative.id,
    analysisId: analysisRow.id,
    report,
    detectedLanguage: report.detected_language ?? detectedLanguage,
    filePath,
    title: input.title,
  };
}
