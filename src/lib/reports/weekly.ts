import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { languageName } from "@/lib/ai/languages";
import { summariseTimings, type TimingSummary } from "@/lib/telemetry/timing";
import { getUsageSummary, type UsageSummary } from "@/lib/usage/meter";
import type { RiskLevel } from "@/lib/types";
import { titleCase } from "@/lib/utils";

/**
 * Weekly manager digest.
 *
 * The person who signs the invoice is not the person uploading creatives.
 * They need one number that says what the desk prevented this week, which is
 * also the number that decides whether the contract renews.
 */

export type WeeklyMetrics = {
  total_creatives: number;
  high_risk: number;
  medium_risk: number;
  low_risk: number;
  human_review_required: number;
  ai_label_flagged: number;
  mcmc_flagged: number;
  stopped_before_publish: number;
  approved: number;
  reviews_recorded: number;
  median_turnaround_minutes: number | null;
  by_channel: Record<string, number>;
  by_language: Record<string, number>;
  top_categories: Array<{ category: string; count: number }>;
  forensics_checks: number;
  packets_prepared: number;
  complaint_packets: number;
  /** Assessment latency, which is what an SLA can actually be written against. */
  assessment_timing: TimingSummary;
  reviewer_overrides: number;
};

export type WeeklyDigest = {
  period_start: string;
  period_end: string;
  usage: UsageSummary;
  metrics: WeeklyMetrics;
  highlights: string[];
  summary: string;
};

type CreativeRow = {
  id: string;
  created_at: string;
  status: string;
  intake_channel: string | null;
  detected_language: string | null;
  language: string | null;
};

type AnalysisRow = {
  creative_id: string;
  assessment_duration_ms: number | null;
  assessment_outcome: string | null;
  risk_level: RiskLevel;
  risk_categories: string[] | null;
  ai_label_required: boolean;
  mcmc_review_likely_required: boolean;
  human_review_required: boolean;
  created_at: string;
};

type ReviewRow = {
  creative_id: string;
  decision: string;
  created_at: string;
};

/** ISO date (YYYY-MM-DD) for a Date, in UTC. */
function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

/**
 * The seven-day window ending the day before `reference`, so a digest sent on
 * Monday covers the week that just closed rather than a partial day.
 */
export function weeklyPeriod(reference = new Date()) {
  const end = new Date(reference);
  end.setUTCDate(end.getUTCDate() - 1);
  end.setUTCHours(23, 59, 59, 999);

  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 6);
  start.setUTCHours(0, 0, 0, 0);

  return { start, end, periodStart: isoDate(start), periodEnd: isoDate(end) };
}

function median(values: number[]) {
  if (values.length === 0) return null;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? Math.round((sorted[middle - 1] + sorted[middle]) / 2)
    : sorted[middle];
}

function tally(values: Array<string | null | undefined>) {
  const counts: Record<string, number> = {};

  for (const value of values) {
    const key = value ?? "unknown";
    counts[key] = (counts[key] ?? 0) + 1;
  }

  return counts;
}

export async function buildWeeklyDigest({
  supabase,
  organizationId,
  reference = new Date(),
}: {
  supabase: SupabaseClient;
  organizationId: string;
  reference?: Date;
}): Promise<WeeklyDigest> {
  const { start, end, periodStart, periodEnd } = weeklyPeriod(reference);
  const startIso = start.toISOString();
  const endIso = end.toISOString();

  const [
    creativesResult,
    analysesResult,
    reviewsResult,
    forensicsResult,
    packetsResult,
    complaintsResult,
    overridesResult,
    usage,
  ] = await Promise.all([
      supabase
        .from("creatives")
        .select("id, created_at, status, intake_channel, detected_language, language")
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabase
        .from("analysis_results")
        .select(
          "creative_id, risk_level, risk_categories, ai_label_required, mcmc_review_likely_required, human_review_required, created_at, assessment_duration_ms, assessment_outcome",
        )
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabase
        .from("human_reviews")
        .select("creative_id, decision, created_at")
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabase
        .from("media_forensics_checks")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabase
        .from("mcmc_packets")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabase
        .from("complaint_packets")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabase
        .from("reviewer_overrides")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      getUsageSummary({ supabase, organizationId }),
    ]);

  const creatives = (creativesResult.data ?? []) as CreativeRow[];
  const analyses = (analysesResult.data ?? []) as AnalysisRow[];
  const reviews = (reviewsResult.data ?? []) as ReviewRow[];

  // One analysis per creative: the latest, matching what the report page shows.
  const latestByCreative = new Map<string, AnalysisRow>();
  for (const analysis of analyses) {
    const existing = latestByCreative.get(analysis.creative_id);
    if (!existing || analysis.created_at > existing.created_at) {
      latestByCreative.set(analysis.creative_id, analysis);
    }
  }
  const latestAnalyses = [...latestByCreative.values()];

  const categoryCounts: Record<string, number> = {};
  for (const analysis of latestAnalyses) {
    for (const category of analysis.risk_categories ?? []) {
      if (category === "safe") continue;
      categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
    }
  }

  const creativeCreatedAt = new Map(creatives.map((creative) => [creative.id, creative.created_at]));
  const turnaroundMinutes = reviews.flatMap((review) => {
    const createdAt = creativeCreatedAt.get(review.creative_id);
    if (!createdAt) return [];

    const minutes =
      (new Date(review.created_at).getTime() - new Date(createdAt).getTime()) / 60000;

    return minutes >= 0 ? [minutes] : [];
  });

  // "Stopped before publish" counts creatives a reviewer rejected or sent back
  // for revision — the outcome the desk exists to produce.
  const stopped = reviews.filter(
    (review) => review.decision === "rejected" || review.decision === "needs_revision",
  ).length;

  const metrics: WeeklyMetrics = {
    total_creatives: creatives.length,
    high_risk: latestAnalyses.filter((entry) => entry.risk_level === "high").length,
    medium_risk: latestAnalyses.filter((entry) => entry.risk_level === "medium").length,
    low_risk: latestAnalyses.filter((entry) => entry.risk_level === "low").length,
    human_review_required: latestAnalyses.filter((entry) => entry.human_review_required).length,
    ai_label_flagged: latestAnalyses.filter((entry) => entry.ai_label_required).length,
    mcmc_flagged: latestAnalyses.filter((entry) => entry.mcmc_review_likely_required).length,
    stopped_before_publish: stopped,
    approved: reviews.filter((review) => review.decision === "approved").length,
    reviews_recorded: reviews.length,
    median_turnaround_minutes: median(turnaroundMinutes),
    by_channel: tally(creatives.map((creative) => creative.intake_channel)),
    by_language: tally(
      creatives.map((creative) =>
        creative.detected_language || creative.language
          ? languageName(creative.detected_language || creative.language)
          : "Unknown",
      ),
    ),
    top_categories: Object.entries(categoryCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([category, count]) => ({ category, count })),
    forensics_checks: forensicsResult.count ?? 0,
    packets_prepared: packetsResult.count ?? 0,
    complaint_packets: complaintsResult.count ?? 0,
    assessment_timing: summariseTimings(latestAnalyses),
    reviewer_overrides: overridesResult.count ?? 0,
  };

  return {
    period_start: periodStart,
    period_end: periodEnd,
    usage,
    metrics,
    highlights: buildHighlights(metrics),
    summary: buildSummary(metrics, periodStart, periodEnd),
  };
}

function buildHighlights(metrics: WeeklyMetrics): string[] {
  const highlights: string[] = [];

  if (metrics.total_creatives === 0) {
    return ["No creatives were submitted for review this week."];
  }

  highlights.push(
    `${metrics.total_creatives} creative(s) checked, ${metrics.high_risk} flagged high risk.`,
  );

  if (metrics.stopped_before_publish > 0) {
    highlights.push(
      `${metrics.stopped_before_publish} creative(s) were rejected or sent back for revision before publication.`,
    );
  }

  if (metrics.median_turnaround_minutes !== null) {
    highlights.push(
      `Median time from submission to a recorded review decision: ${formatMinutes(metrics.median_turnaround_minutes)}.`,
    );
  }

  if (metrics.human_review_required > metrics.reviews_recorded) {
    highlights.push(
      `${metrics.human_review_required - metrics.reviews_recorded} creative(s) flagged for human review have no recorded decision yet.`,
    );
  }

  if (metrics.mcmc_flagged > 0) {
    highlights.push(
      `${metrics.mcmc_flagged} creative(s) may need MCMC pre-certification; ${metrics.packets_prepared} packet(s) were prepared.`,
    );
  }

  if (metrics.ai_label_flagged > 0) {
    highlights.push(`${metrics.ai_label_flagged} creative(s) may need an AI/synthetic label.`);
  }

  if (metrics.forensics_checks > 0) {
    highlights.push(
      `${metrics.forensics_checks} suspected manipulated or impersonating item(s) were assessed.`,
    );
  }

  if (metrics.assessment_timing.count > 0) {
    // The 95th percentile is what an SLA should be written against; half of
    // everything is slower than the median by definition.
    highlights.push(
      `Assessment turnaround: median ${formatMinutes(metrics.assessment_timing.median_ms! / 60000)}, 95th percentile ${formatMinutes(metrics.assessment_timing.p95_ms! / 60000)}.`,
    );
  }

  if (metrics.assessment_timing.failure_rate > 0) {
    highlights.push(
      `${Math.round(metrics.assessment_timing.failure_rate * 100)}% of assessments failed and fell back to a stored record without analysis.`,
    );
  }

  if (metrics.reviewer_overrides > 0) {
    highlights.push(
      `Reviewers corrected the assessment ${metrics.reviewer_overrides} time(s). Each correction is kept as evaluation data.`,
    );
  }

  if (metrics.complaint_packets > 0) {
    highlights.push(`${metrics.complaint_packets} complaint packet(s) prepared for filing.`);
  }

  const topCategory = metrics.top_categories[0];
  if (topCategory) {
    highlights.push(
      `Most frequent flag: ${titleCase(topCategory.category)} (${topCategory.count}).`,
    );
  }

  return highlights;
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${Math.round(minutes)} min`;

  const hours = minutes / 60;
  if (hours < 24) return `${hours.toFixed(1)} hr`;

  return `${(hours / 24).toFixed(1)} days`;
}

function buildSummary(metrics: WeeklyMetrics, periodStart: string, periodEnd: string) {
  if (metrics.total_creatives === 0) {
    return `No creatives were submitted between ${periodStart} and ${periodEnd}.`;
  }

  return [
    `Between ${periodStart} and ${periodEnd}, ${metrics.total_creatives} creative(s) were checked.`,
    `${metrics.high_risk} came back high risk and ${metrics.human_review_required} were flagged for human review.`,
    metrics.stopped_before_publish > 0
      ? `${metrics.stopped_before_publish} were stopped before publication.`
      : "No creatives were rejected or sent back for revision.",
    "These are AI-assisted risk counts. They are not a statement that published content was compliant.",
  ].join(" ");
}

export function digestPlainText(digest: WeeklyDigest) {
  const lines = [
    `Compliance desk summary: ${digest.period_start} to ${digest.period_end}`,
    "",
    ...digest.highlights.map((highlight) => `• ${highlight}`),
    "",
    "Metered usage this billing period:",
    `  Creatives analyzed: ${digest.usage.creatives_analyzed}`,
    `  Forensics checks: ${digest.usage.forensics_checks}`,
    `  Packets generated: ${digest.usage.packets_generated}`,
    "",
    "Breakdown by intake channel:",
    ...Object.entries(digest.metrics.by_channel).map(
      ([channel, count]) => `  ${titleCase(channel)}: ${count}`,
    ),
    "",
    "Breakdown by language:",
    ...Object.entries(digest.metrics.by_language).map(
      ([language, count]) => `  ${language}: ${count}`,
    ),
    "",
    digest.summary,
  ];

  return lines.join("\n");
}

/** Stores the digest so the same week is not recomputed on every view. */
export async function saveWeeklyDigest({
  supabase,
  organizationId,
  digest,
}: {
  supabase: SupabaseClient;
  organizationId: string;
  digest: WeeklyDigest;
}) {
  await supabase.from("weekly_digests").upsert(
    {
      organization_id: organizationId,
      period_start: digest.period_start,
      period_end: digest.period_end,
      metrics: digest.metrics,
      highlights: digest.highlights,
      summary: digest.summary,
    },
    { onConflict: "organization_id,period_start,period_end" },
  );
}
