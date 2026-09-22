"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { extractOverrides, type HumanCorrection } from "@/lib/reviews/overrides";
import { approvedRiskCategories } from "@/lib/ai/schemas";
import type { AnalysisReport, ReviewDecision, RiskLevel } from "@/lib/types";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Tri-state: "" means the reviewer expressed no view, which is not agreement. */
function getOptionalBoolean(formData: FormData, key: string): boolean | null {
  const value = getString(formData, key);
  if (value === "yes") return true;
  if (value === "no") return false;

  return null;
}

const statusByDecision: Record<ReviewDecision, string> = {
  approved: "approved",
  rejected: "rejected",
  needs_revision: "revision_required",
  legal_review: "needs_legal_review",
};

type AnalysisRow = {
  id: string;
  risk_level: RiskLevel;
  risk_categories: string[];
  ai_label_required: boolean;
  mcmc_review_likely_required: boolean;
  report: AnalysisReport;
  model_name: string | null;
  prompt_version: string | null;
};

export async function saveHumanReview(formData: FormData) {
  const context = await requireUser();
  const creativeId = getString(formData, "creative_id");
  const decision = getString(formData, "decision") as ReviewDecision;
  const reviewerName =
    getString(formData, "reviewer_name") || context.profile.full_name || null;
  const reviewerRole = getString(formData, "reviewer_role") || context.profile.role;
  const notes = getString(formData, "notes") || null;

  const nextStatus = statusByDecision[decision];

  if (!creativeId || !nextStatus) {
    throw new Error("Invalid human review submission.");
  }

  // The reviewer may correct the model rather than only accept or reject it.
  // A field left blank records no view and is not treated as agreement.
  const correctedRiskLevel = getString(formData, "corrected_risk_level") || null;
  const rawCategories = (formData.getAll("corrected_risk_categories") as string[])
    .map((value) => value.trim())
    .filter((value) => (approvedRiskCategories as readonly string[]).includes(value));
  const categoriesTouched = getString(formData, "categories_reviewed") === "yes";
  const correctedCategories = categoriesTouched ? rawCategories : null;
  const correctedAiLabel = getOptionalBoolean(formData, "corrected_ai_label_required");
  const correctedMcmc = getOptionalBoolean(formData, "corrected_mcmc_required");
  const correctionRationale = getString(formData, "correction_rationale") || null;

  const { data: analysisData } = await context.supabase
    .from("analysis_results")
    .select(
      "id, risk_level, risk_categories, ai_label_required, mcmc_review_likely_required, report, model_name, prompt_version",
    )
    .eq("creative_id", creativeId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const analysis = analysisData as AnalysisRow | null;

  const { data: review, error: reviewError } = await context.supabase
    .from("human_reviews")
    .insert({
      organization_id: context.profile.organization_id,
      creative_id: creativeId,
      analysis_result_id: analysis?.id ?? null,
      reviewer_id: context.user.id,
      reviewer_name: reviewerName,
      reviewer_role: reviewerRole,
      decision,
      notes,
      corrected_risk_level: correctedRiskLevel,
      corrected_risk_categories: correctedCategories,
      corrected_ai_label_required: correctedAiLabel,
      corrected_mcmc_required: correctedMcmc,
      correction_rationale: correctionRationale,
    })
    .select("id")
    .single();

  if (reviewError) {
    throw new Error(reviewError.message);
  }

  const correction: HumanCorrection = {
    risk_level: correctedRiskLevel,
    risk_categories: correctedCategories,
    ai_label_required: correctedAiLabel,
    mcmc_review_likely_required: correctedMcmc,
  };

  const overrides = analysis
    ? extractOverrides({
        model: {
          risk_level: analysis.risk_level,
          risk_categories: analysis.risk_categories ?? [],
          ai_label_required: analysis.ai_label_required,
          mcmc_review_likely_required: analysis.mcmc_review_likely_required,
        },
        correction,
      })
    : [];

  if (overrides.length > 0) {
    // Denormalised on purpose: this is the evaluation set, and it has to stay
    // meaningful after the creative is gone or the prompt has moved on.
    await context.supabase.from("reviewer_overrides").insert(
      overrides.map((override) => ({
        organization_id: context.profile.organization_id,
        human_review_id: review?.id ?? null,
        creative_id: creativeId,
        analysis_result_id: analysis?.id ?? null,
        field: override.field,
        model_value: override.model_value,
        human_value: override.human_value,
        rationale: correctionRationale,
        detected_language: analysis?.report?.detected_language ?? null,
        source_type: analysis?.report?.analyzer_mode ?? null,
        model_name: analysis?.model_name ?? null,
        prompt_version: analysis?.prompt_version ?? null,
        reviewer_role: reviewerRole,
      })),
    );
  }

  await context.supabase
    .from("creatives")
    .update({ status: nextStatus })
    .eq("id", creativeId);

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: `human_review.${decision}`,
      entity_type: "creative",
      entity_id: creativeId,
      metadata: {
        decision,
        notes,
        override_count: overrides.length,
        overridden_fields: overrides.map((override) => override.field),
      },
    },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Human review: ${decision.replaceAll("_", " ")}`,
    record_type: "human_review",
    entity_type: "creative",
    entity_id: creativeId,
    summary:
      overrides.length > 0
        ? `${notes ?? "Human reviewer decision recorded."} Reviewer corrected: ${overrides
            .map((override) => override.field)
            .join(", ")}.`
        : (notes ?? "Human reviewer decision recorded."),
  });

  revalidatePath(`/creatives/${creativeId}/report`);
}
