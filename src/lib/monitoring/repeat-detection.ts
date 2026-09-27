import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CandidateMatch = {
  candidate_id: string;
  match_method: "exact_url" | "exact_caption" | "trigram_caption";
  score: number;
};

export function normalizeCaption(value: string | null) {
  if (!value) return null;
  const normalized = value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized || null;
}

export function captionHash(normalized: string | null) {
  return normalized
    ? createHash("sha256").update(normalized, "utf8").digest("hex")
    : null;
}

/**
 * Stores deterministic duplicate suggestions. It deliberately does not create
 * incidents or make conclusions: a reviewer decides if repeated material
 * belongs in a case.
 */
export async function recordRepeatCandidates({
  supabase,
  organizationId,
  contentId,
  normalizedCaption,
  normalizedCaptionHash,
  sourceUrl,
}: {
  supabase: SupabaseClient;
  organizationId: string;
  contentId: string;
  normalizedCaption: string | null;
  normalizedCaptionHash: string | null;
  sourceUrl: string | null;
}) {
  if (!normalizedCaption && !sourceUrl) return [] as CandidateMatch[];

  const { data, error } = await supabase.rpc("find_public_content_candidates", {
    p_organization_id: organizationId,
    p_content_id: contentId,
    p_caption_normalized: normalizedCaption,
    p_caption_hash: normalizedCaptionHash,
    p_source_url: sourceUrl,
    p_limit: 20,
  });
  if (error) throw new Error(error.message);

  const matches = (data ?? []) as CandidateMatch[];
  const newMatches: CandidateMatch[] = [];
  for (const match of matches) {
    const [contentOneId, contentTwoId] = [contentId, match.candidate_id].sort();
    const { data: existing } = await supabase
      .from("monitoring_matches")
      .select("id")
      .eq("content_one_id", contentOneId)
      .eq("content_two_id", contentTwoId)
      .eq("match_method", match.match_method)
      .maybeSingle<{ id: string }>();
    if (existing) continue;
    await supabase.from("monitoring_matches").upsert(
      {
        organization_id: organizationId,
        content_one_id: contentOneId,
        content_two_id: contentTwoId,
        match_method: match.match_method,
        score: Math.min(Math.max(Number(match.score), 0), 1),
      },
      { onConflict: "content_one_id,content_two_id,match_method", ignoreDuplicates: true },
    );
    newMatches.push(match);
  }

  return newMatches;
}
