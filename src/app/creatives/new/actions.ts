"use server";

import { redirect } from "next/navigation";

import { analyzeCreative } from "@/lib/ai/analyzer";
import { storageBucket } from "@/lib/env";
import { requireUser } from "@/lib/auth";
import type { SourceType } from "@/lib/types";
import { safeFileName } from "@/lib/utils";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function sourceTypeFromFile(file: File): SourceType | null {
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "application/pdf") return "pdf";

  return null;
}

export async function createCreative(formData: FormData) {
  const context = await requireUser();

  if (!context.configured) {
    redirect("/login");
  }

  const title = getString(formData, "title") || "Untitled creative";
  const description = getString(formData, "description") || null;
  const rawText = getString(formData, "raw_text") || null;
  const submittedSourceType = (getString(formData, "source_type") || "text") as SourceType;
  const language = getString(formData, "language") || null;
  const file = formData.get("file");
  let filePath: string | null = null;
  let fileType: string | null = null;
  let signedAnalysisFileUrl: string | null = null;
  let sourceType = submittedSourceType;

  if (file instanceof File && file.size > 0) {
    sourceType = sourceTypeFromFile(file) ?? submittedSourceType;

    const path = `${context.profile.organization_id}/${context.user.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await context.supabase.storage
      .from(storageBucket)
      .upload(path, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    filePath = path;
    fileType = file.type || file.name.split(".").pop() || null;

    if (sourceType === "video") {
      const { data: signedUrlData } = await context.supabase.storage
        .from(storageBucket)
        .createSignedUrl(path, 60 * 15);

      signedAnalysisFileUrl = signedUrlData?.signedUrl ?? null;
    }
  }

  const { data: creative, error: creativeError } = await context.supabase
    .from("creatives")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      title,
      description,
      file_path: filePath,
      file_type: fileType,
      raw_text: rawText,
      source_type: sourceType,
      language,
      status: "ai_analysis_complete",
    })
    .select("id")
    .single();

  if (creativeError || !creative) {
    throw new Error(creativeError?.message ?? "Unable to create creative.");
  }

  const analysis = await analyzeCreative({
    supabase: context.supabase,
    input: {
      title,
      rawText,
      sourceType,
      hasFile: Boolean(filePath),
      filePath: sourceType === "video" ? signedAnalysisFileUrl : filePath,
      organizationId: context.profile.organization_id,
    },
  });
  const { report } = analysis;

  const { data: analysisRow, error: analysisError } = await context.supabase
    .from("analysis_results")
    .insert({
      organization_id: context.profile.organization_id,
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
    })
    .select("id")
    .single();

  if (analysisError || !analysisRow) {
    throw new Error(analysisError?.message ?? "Unable to create analysis report.");
  }

  if (analysis.retrievedContext.length > 0) {
    await context.supabase.from("analysis_context_links").insert(
      analysis.retrievedContext.map((chunk) => ({
        organization_id: context.profile.organization_id,
        analysis_result_id: analysisRow.id,
        creative_id: creative.id,
        knowledge_chunk_id: chunk.chunk_id,
        rank: chunk.rank,
        similarity: chunk.similarity,
        quoted_context: chunk.quoted_context,
      })),
    );
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "creative.created_and_analyzed",
    entity_type: "creative",
    entity_id: creative.id,
    metadata: {
      source_type: sourceType,
      analyzer_mode: report.analyzer_mode,
      retrieved_context_count: analysis.retrievedContext.length,
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Creative report: ${title}`,
    record_type: "creative_report",
    entity_type: "creative",
    entity_id: creative.id,
    summary: report.final_recommendation,
    file_path: filePath,
  });

  redirect(`/creatives/${creative.id}/report`);
}
