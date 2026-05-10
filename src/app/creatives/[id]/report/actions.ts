"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import type { ReviewDecision } from "@/lib/types";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

const statusByDecision: Record<ReviewDecision, string> = {
  approved: "approved",
  rejected: "rejected",
  needs_revision: "revision_required",
  legal_review: "needs_legal_review",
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

  const { error: reviewError } = await context.supabase
    .from("human_reviews")
    .insert({
      organization_id: context.profile.organization_id,
      creative_id: creativeId,
      reviewer_id: context.user.id,
      reviewer_name: reviewerName,
      reviewer_role: reviewerRole,
      decision,
      notes,
    });

  if (reviewError) {
    throw new Error(reviewError.message);
  }

  await context.supabase
    .from("creatives")
    .update({ status: nextStatus })
    .eq("id", creativeId);

  await context.supabase.from("audit_logs").insert({
    organization_id: context.profile.organization_id,
    actor_id: context.user.id,
    actor_name: context.profile.full_name,
    actor_role: context.profile.role,
    action: `human_review.${decision}`,
    entity_type: "creative",
    entity_id: creativeId,
    metadata: { decision, notes },
  });

  await context.supabase.from("vault_items").insert({
    organization_id: context.profile.organization_id,
    created_by: context.user.id,
    title: `Human review: ${decision.replaceAll("_", " ")}`,
    record_type: "human_review",
    entity_type: "creative",
    entity_id: creativeId,
    summary: notes ?? "Human reviewer decision recorded.",
  });

  revalidatePath(`/creatives/${creativeId}/report`);
}
