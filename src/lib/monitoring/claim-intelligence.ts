import type { SupabaseClient } from "@supabase/supabase-js";

type ClaimType =
  | "statistical" | "policy_or_programme" | "event_or_process" | "quote_or_attribution"
  | "media_authenticity" | "health_or_safety" | "cause_and_effect" | "prediction"
  | "identity_or_impersonation" | "other";

export type ClaimIntelligence = {
  claimText: string;
  claimSubject: string | null;
  claimType: ClaimType;
  checkworthinessScore: number;
  explanation: Record<string, number | string | boolean>;
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/**
 * Conservative, explainable first-pass enrichment. It extracts a potential
 * checkable assertion and never assesses whether it is true or who intended it.
 */
export function extractClaimIntelligence(caption: string): ClaimIntelligence | null {
  const claimText = caption.replace(/\s+/g, " ").trim().split(/(?<=[.!?।])\s+/)[0]?.slice(0, 1_500);
  if (!claimText || claimText.length < 12) return null;

  const lower = claimText.toLowerCase();
  const containsNumber = /\d|\b(percent|crore|lakh|million|billion)\b/i.test(claimText);
  const hasClaimVerb = /\b(is|are|was|were|will|has|have|said|announced|banned|won|caused|proved|fake|deepfake)\b/i.test(claimText);
  const hasQuestion = /\?$/.test(claimText);
  if (!containsNumber && !hasClaimVerb || hasQuestion) return null;

  let claimType: ClaimType = "other";
  if (/\b(fake|deepfake|edited|doctored|generated|ai image|ai video)\b/i.test(lower)) claimType = "media_authenticity";
  else if (/\b(impersonat|fake account|pretending to be)\b/i.test(lower)) claimType = "identity_or_impersonation";
  else if (/\b(percent|crore|lakh|million|billion|data|survey|poll)\b/i.test(lower)) claimType = "statistical";
  else if (/\b(policy|scheme|programme|program|manifesto|benefit|subsidy)\b/i.test(lower)) claimType = "policy_or_programme";
  else if (/\b(election|vote|polling|booth|result|deadline)\b/i.test(lower)) claimType = "event_or_process";
  else if (/\b(said|quote|statement|claimed)\b/i.test(lower)) claimType = "quote_or_attribution";
  else if (/\b(caused|because|led to|resulted in)\b/i.test(lower)) claimType = "cause_and_effect";
  else if (/\b(will|forecast|predict|by 20\d{2})\b/i.test(lower)) claimType = "prediction";

  const specificity = containsNumber ? 0.9 : 0.6;
  const sensitivity = /\b(election|vote|health|death|violence|emergency|fraud)\b/i.test(lower) ? 0.8 : 0.35;
  const score = clamp(0.45 * specificity + 0.35 * sensitivity + 0.2 * (claimText.length > 50 ? 0.7 : 0.4));
  const subject = claimText.match(/^(.{3,100}?)(?:\s+(?:is|are|was|were|will|has|have|said|announced|banned|won|caused)\b)/i)?.[1] ?? null;

  return { claimText, claimSubject: subject, claimType, checkworthinessScore: score, explanation: { extractor: "deterministic-v1", specificity, sensitivity, checkable: true } };
}

export async function suggestVerdictMatches({ supabase, organizationId, claimId, intelligence }: {
  supabase: SupabaseClient; organizationId: string; claimId: string; intelligence: ClaimIntelligence;
}) {
  const rpc = supabase.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: Array<{ verdict_id: string; match_method: "exact" | "trigram"; score: number; rationale: string }> | null; error: { message: string } | null }>;
  const { data, error } = await rpc("find_monitoring_verdict_candidates", {
    p_organization_id: organizationId, p_claim_text: intelligence.claimText, p_claim_type: intelligence.claimType, p_limit: 8,
  });
  if (error || !data?.length) return [];
  const rows = data.filter((candidate) => candidate.score >= 0.8).map((candidate) => ({
    organization_id: organizationId, claim_id: claimId, verdict_id: candidate.verdict_id,
    match_method: candidate.match_method, score: candidate.score, rationale: candidate.rationale,
  }));
  const { error: upsertError } = await supabase.from("monitoring_verdict_matches").upsert(rows, { onConflict: "claim_id,verdict_id" });
  if (upsertError) throw new Error(upsertError.message);
  return rows;
}
