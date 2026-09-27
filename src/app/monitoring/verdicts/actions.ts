"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { buildReviewerSafeResponse } from "@/lib/monitoring/response-template";

const value = (formData: FormData, key: string) => {
  const field = formData.get(key);
  return typeof field === "string" ? field.trim() : "";
};

const urls = (formData: FormData) => value(formData, "evidence_urls").split(/\r?\n/).map((url) => url.trim()).filter((url) => /^https?:\/\//i.test(url)).slice(0, 10);

export async function createVerdict(formData: FormData) {
  const context = await requireUser();
  const canonicalClaim = value(formData, "canonical_claim");
  const verdict = value(formData, "verdict");
  const summary = value(formData, "verdict_summary");
  const wording = value(formData, "safe_public_wording");
  const evidenceUrls = urls(formData);
  if (!canonicalClaim || !summary || !wording || evidenceUrls.length === 0) throw new Error("A claim, evidence-backed summary, safe wording, and at least one source are required.");
  if (!['supported', 'misleading', 'false', 'outdated', 'unverified', 'insufficient_evidence'].includes(verdict)) throw new Error("Choose a valid evidence verdict.");

  const { data: row, error } = await context.supabase.from("monitoring_verdicts").insert({
    organization_id: context.profile.organization_id, canonical_claim: canonicalClaim,
    claim_subject: value(formData, "claim_subject") || null, claim_type: value(formData, "claim_type") || null,
    verdict, verdict_summary: summary, safe_public_wording: wording, review_status: "in_review",
    reviewed_by: context.user.id, reviewed_at: new Date().toISOString(), recheck_after: value(formData, "recheck_after") || null,
  }).select("id").single<{ id: string }>();
  if (error || !row) throw new Error(error?.message ?? "Unable to create verdict.");
  const { error: evidenceError } = await context.supabase.from("monitoring_verdict_evidence").insert(evidenceUrls.map((source_url) => ({
    organization_id: context.profile.organization_id, verdict_id: row.id, source_url, created_by: context.user.id,
  })));
  if (evidenceError) throw new Error(evidenceError.message);
  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.verdict_created", entity_type: "monitoring_verdict", entity_id: row.id, metadata: { verdict, evidence_count: evidenceUrls.length },
  }});
  revalidatePath("/monitoring/verdicts");
  revalidatePath("/monitoring/triage");
}

export async function approveVerdict(formData: FormData) {
  const context = await requireUser();
  if (context.profile.role !== "admin" && context.profile.role !== "manager") throw new Error("Only an admin or manager can approve a reusable verdict.");
  const id = value(formData, "verdict_id");
  const { count } = await context.supabase.from("monitoring_verdict_evidence").select("id", { count: "exact", head: true }).eq("verdict_id", id);
  if (!id || !count) throw new Error("An approved verdict needs at least one evidence source.");
  const { error } = await context.supabase.from("monitoring_verdicts").update({
    review_status: "approved", approved_by: context.user.id, approved_at: new Date().toISOString(), effective_from: new Date().toISOString(),
  }).eq("id", id).eq("organization_id", context.profile.organization_id).is("archived_at", null);
  if (error) throw new Error(error.message);
  revalidatePath("/monitoring/verdicts");
  revalidatePath("/monitoring/triage");
}

export async function updateVerdict(formData: FormData) {
  const context = await requireUser();
  const id = value(formData, "verdict_id");
  const canonicalClaim = value(formData, "canonical_claim");
  const verdict = value(formData, "verdict");
  const summary = value(formData, "verdict_summary");
  const wording = value(formData, "safe_public_wording");
  if (!id || !canonicalClaim || !summary || !wording) throw new Error("Claim, summary, and safe public wording are required.");
  if (!['supported', 'misleading', 'false', 'outdated', 'unverified', 'insufficient_evidence'].includes(verdict)) throw new Error("Choose a valid evidence verdict.");
  const { error } = await context.supabase.from("monitoring_verdicts").update({
    canonical_claim: canonicalClaim, claim_subject: value(formData, "claim_subject") || null,
    claim_type: value(formData, "claim_type") || null, verdict, verdict_summary: summary,
    safe_public_wording: wording, recheck_after: value(formData, "recheck_after") || null,
  }).eq("id", id).eq("organization_id", context.profile.organization_id).is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.verdict_updated", entity_type: "monitoring_verdict", entity_id: id, metadata: { verdict },
  }});
  revalidatePath("/monitoring/verdicts");
  revalidatePath("/monitoring/triage");
}

export async function archiveVerdict(formData: FormData) {
  const context = await requireUser();
  if (context.profile.role !== "admin" && context.profile.role !== "manager") throw new Error("Only an admin or manager can retire a verdict.");
  const id = value(formData, "verdict_id");
  if (!id) throw new Error("Verdict is required.");
  const { error } = await context.supabase.from("monitoring_verdicts").update({
    review_status: "superseded", archived_at: new Date().toISOString(), archived_by: context.user.id,
  }).eq("id", id).eq("organization_id", context.profile.organization_id).is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.verdict_archived", entity_type: "monitoring_verdict", entity_id: id, metadata: {},
  }});
  revalidatePath("/monitoring/verdicts");
  revalidatePath("/monitoring/triage");
}

export async function createResponseDraft(formData: FormData) {
  const context = await requireUser();
  const verdictId = value(formData, "verdict_id");
  const claimId = value(formData, "claim_id");
  if (!verdictId || !claimId) throw new Error("A confirmed claim match and verdict are required.");
  const [matchResult, verdictResult, claimResult, evidenceResult] = await Promise.all([
    context.supabase.from("monitoring_verdict_matches").select("id").eq("verdict_id", verdictId).eq("claim_id", claimId).eq("match_status", "confirmed").maybeSingle(),
    context.supabase.from("monitoring_verdicts").select("canonical_claim, verdict, verdict_summary, review_status, expires_at").eq("id", verdictId).maybeSingle<{ canonical_claim: string; verdict: string; verdict_summary: string; review_status: string; expires_at: string | null }>(),
    context.supabase.from("public_content_claims").select("claim_text").eq("id", claimId).maybeSingle<{ claim_text: string }>(),
    context.supabase.from("monitoring_verdict_evidence").select("source_url").eq("verdict_id", verdictId),
  ]);
  const verdict = verdictResult.data;
  if (!matchResult.data || !verdict || !claimResult.data || verdict.review_status !== "approved" || (verdict.expires_at && new Date(verdict.expires_at) <= new Date())) {
    throw new Error("Response drafts require a confirmed match and an approved, active verdict.");
  }
  const evidenceUrls = (evidenceResult.data ?? []).map((row) => row.source_url).filter(Boolean);
  if (!evidenceUrls.length) throw new Error("The approved verdict has no evidence links.");
  const body = buildReviewerSafeResponse({ claimText: claimResult.data.claim_text, verdict: verdict.verdict, summary: verdict.verdict_summary, evidenceUrls });
  const { error } = await context.supabase.from("monitoring_response_drafts").insert({
    organization_id: context.profile.organization_id, verdict_id: verdictId, claim_id: claimId, body, created_by: context.user.id,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/monitoring/triage");
  revalidatePath("/monitoring/responses");
}

export async function updateResponseDraft(formData: FormData) {
  const context = await requireUser();
  const id = value(formData, "response_draft_id");
  const body = value(formData, "body");
  if (!id || !body) throw new Error("Response text is required.");
  const { error } = await context.supabase.from("monitoring_response_drafts").update({ body })
    .eq("id", id).eq("organization_id", context.profile.organization_id).eq("status", "draft").is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.response_draft_updated", entity_type: "monitoring_response_draft", entity_id: id, metadata: {},
  }});
  revalidatePath("/monitoring/responses");
}

export async function approveResponseDraft(formData: FormData) {
  const context = await requireUser();
  if (context.profile.role !== "admin" && context.profile.role !== "manager") throw new Error("Only an admin or manager can approve a response draft.");
  const id = value(formData, "response_draft_id");
  if (!id) throw new Error("Response draft is required.");
  const { error } = await context.supabase.from("monitoring_response_drafts").update({
    status: "approved", approved_by: context.user.id, approved_at: new Date().toISOString(),
  }).eq("id", id).eq("organization_id", context.profile.organization_id).eq("status", "draft").is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.response_draft_approved", entity_type: "monitoring_response_draft", entity_id: id, metadata: {},
  }});
  revalidatePath("/monitoring/responses");
}

export async function archiveResponseDraft(formData: FormData) {
  const context = await requireUser();
  const id = value(formData, "response_draft_id");
  if (!id) throw new Error("Response draft is required.");
  const { error } = await context.supabase.from("monitoring_response_drafts").update({
    archived_at: new Date().toISOString(), archived_by: context.user.id,
  }).eq("id", id).eq("organization_id", context.profile.organization_id).is("archived_at", null);
  if (error) throw new Error(error.message);
  await appendAuditEntry({ supabase: context.supabase, entry: {
    organization_id: context.profile.organization_id, actor_id: context.user.id, actor_name: context.profile.full_name, actor_role: context.profile.role,
    action: "monitoring.response_draft_archived", entity_type: "monitoring_response_draft", entity_id: id, metadata: {},
  }});
  revalidatePath("/monitoring/responses");
}
