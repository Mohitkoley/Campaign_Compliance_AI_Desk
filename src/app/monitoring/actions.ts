"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";

function value(formData: FormData, key: string) {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

function requireSourceManager(role: string) {
  if (role !== "admin" && role !== "manager") {
    throw new Error("Only an admin or manager can configure public monitoring sources.");
  }
}

export async function addMonitoringSource(formData: FormData) {
  const context = await requireUser();
  requireSourceManager(context.profile.role);

  const name = value(formData, "name");
  const platform = value(formData, "platform");
  const apifyTaskId = value(formData, "apify_task_id");
  const queryDescription = value(formData, "query_description") || null;
  const retention = Number(value(formData, "retention_days") || "30");
  if (!name || !platform || !apifyTaskId) {
    throw new Error("Name, platform, and Apify task ID are required.");
  }
  if (!Number.isInteger(retention) || retention < 7 || retention > 90) {
    throw new Error("Choose a retention period between 7 and 90 days.");
  }

  const { data, error } = await context.supabase
    .from("monitoring_sources")
    .insert({
      organization_id: context.profile.organization_id,
      created_by: context.user.id,
      name,
      platform,
      apify_task_id: apifyTaskId,
      query_description: queryDescription,
      retention_days: retention,
      public_only: true,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Unable to add monitoring source.");

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "monitoring.source_created",
      entity_type: "monitoring_source",
      entity_id: data.id,
      metadata: { platform, retention_days: retention, public_only: true },
    },
  });
  revalidatePath("/monitoring");
}

export async function toggleMonitoringSource(formData: FormData) {
  const context = await requireUser();
  requireSourceManager(context.profile.role);
  const id = value(formData, "source_id");
  const active = value(formData, "active") === "true";
  if (!id) throw new Error("Monitoring source is required.");

  const { error } = await context.supabase
    .from("monitoring_sources")
    .update({ active })
    .eq("id", id)
    .eq("organization_id", context.profile.organization_id);
  if (error) throw new Error(error.message);
  revalidatePath("/monitoring");
}

export async function reviewPublicContentClaim(formData: FormData) {
  const context = await requireUser();
  const claimId = value(formData, "claim_id");
  const assessment = value(formData, "assessment");
  const reviewStatus = value(formData, "review_status");
  const notes = value(formData, "notes");
  const evidenceUrls = value(formData, "evidence_urls")
    .split(/\r?\n/)
    .map((url) => url.trim())
    .filter((url) => /^https?:\/\//.test(url))
    .slice(0, 10);

  if (!claimId || !notes) throw new Error("A review note is required.");
  if (!['supported', 'contradicted', 'insufficient_evidence', 'not_checkable'].includes(assessment)) {
    throw new Error("Choose a cautious evidence assessment.");
  }
  if (!['reviewed', 'escalated', 'closed'].includes(reviewStatus)) {
    throw new Error("Choose a review status.");
  }

  const { data: claim } = await context.supabase
    .from("public_content_claims")
    .select("id, claim_text")
    .eq("id", claimId)
    .eq("organization_id", context.profile.organization_id)
    .maybeSingle<{ id: string; claim_text: string }>();
  if (!claim) throw new Error("Claim not found in this workspace.");

  const { error: reviewError } = await context.supabase.from("public_content_claim_reviews").insert({
    organization_id: context.profile.organization_id,
    claim_id: claim.id,
    reviewer_id: context.user.id,
    reviewer_name: context.profile.full_name,
    reviewer_role: context.profile.role,
    assessment,
    review_status: reviewStatus,
    notes,
    evidence_urls: evidenceUrls,
  });
  if (reviewError) throw new Error(reviewError.message);

  const { error: updateError } = await context.supabase
    .from("public_content_claims")
    .update({ assessment, review_status: reviewStatus })
    .eq("id", claim.id)
    .eq("organization_id", context.profile.organization_id);
  if (updateError) throw new Error(updateError.message);

  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "monitoring.claim_reviewed",
      entity_type: "public_content_claim",
      entity_id: claim.id,
      metadata: { assessment, review_status: reviewStatus, evidence_url_count: evidenceUrls.length },
    },
  });
  revalidatePath("/monitoring");
}
