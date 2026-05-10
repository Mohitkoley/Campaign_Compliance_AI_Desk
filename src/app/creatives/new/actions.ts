"use server";

import { redirect } from "next/navigation";

import { analyzeCreativeMock } from "@/lib/ai/mock";
import { storageBucket } from "@/lib/env";
import { requireUser } from "@/lib/auth";
import type { SourceType } from "@/lib/types";
import { safeFileName } from "@/lib/utils";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createCreative(formData: FormData) {
  const context = await requireUser();

  if (!context.configured) {
    redirect("/login");
  }

  const title = getString(formData, "title") || "Untitled creative";
  const description = getString(formData, "description") || null;
  const rawText = getString(formData, "raw_text") || null;
  const sourceType = (getString(formData, "source_type") || "text") as SourceType;
  const language = getString(formData, "language") || null;
  const file = formData.get("file");
  let filePath: string | null = null;
  let fileType: string | null = null;

  if (file instanceof File && file.size > 0) {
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

  const report = analyzeCreativeMock({
    title,
    rawText,
    sourceType,
    hasFile: Boolean(filePath),
  });

  const { error: analysisError } = await context.supabase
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
      model_name: "mock-compliance-analyzer",
      prompt_version: "mock-v1",
    });

  if (analysisError) {
    throw new Error(analysisError.message);
  }

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: "creative.created_and_analyzed",
    entity_type: "creative",
    entity_id: creative.id,
    metadata: { source_type: sourceType, mock_analysis: true },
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
