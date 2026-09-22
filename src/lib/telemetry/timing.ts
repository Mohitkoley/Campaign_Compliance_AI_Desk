/**
 * Assessment timing.
 *
 * An SLA cannot be written into a contract for a number nobody has measured.
 * This records submission, start and completion for every assessment — and
 * deliberately records failures too, because a timeout is the data point that
 * matters most when deciding what turnaround to promise.
 */

export type AssessmentOutcome = "completed" | "fallback" | "failed";

export type AssessmentTiming = {
  submitted_at: string;
  assessment_started_at: string;
  assessment_completed_at: string;
  assessment_duration_ms: number;
  assessment_outcome: AssessmentOutcome;
};

/**
 * Starts a timer at the moment work is submitted.
 *
 * `submittedAt` is separate from the start of the assessment because a
 * creative may be uploaded and stored before analysis begins; the client
 * experiences the whole span, not just the model call.
 */
export function startTiming(submittedAt: Date = new Date()) {
  const startedAt = new Date();
  const startMark = performance.now();

  return {
    /** Closes the timer and returns columns ready to persist. */
    finish(outcome: AssessmentOutcome): AssessmentTiming {
      const completedAt = new Date();

      return {
        submitted_at: submittedAt.toISOString(),
        assessment_started_at: startedAt.toISOString(),
        assessment_completed_at: completedAt.toISOString(),
        // performance.now() is monotonic, so this stays correct across a
        // system clock adjustment mid-assessment.
        assessment_duration_ms: Math.round(performance.now() - startMark),
        assessment_outcome: outcome,
      };
    },
  };
}

export type TimingSummary = {
  count: number;
  median_ms: number | null;
  p95_ms: number | null;
  max_ms: number | null;
  failure_rate: number;
};

function percentile(sorted: number[], fraction: number) {
  if (sorted.length === 0) return null;

  // Nearest-rank: with few samples this is more honest than interpolating
  // between points that were never measured.
  const rank = Math.ceil(fraction * sorted.length);
  return sorted[Math.min(Math.max(rank, 1), sorted.length) - 1];
}

/**
 * Summarises a set of durations.
 *
 * Promise the 95th percentile with headroom, never the median: half your
 * assessments are slower than the median by definition.
 */
export function summariseTimings(
  rows: Array<{ assessment_duration_ms: number | null; assessment_outcome: string | null }>,
): TimingSummary {
  const durations = rows
    .map((row) => row.assessment_duration_ms)
    .filter((value): value is number => typeof value === "number" && value >= 0)
    .sort((a, b) => a - b);

  const failures = rows.filter((row) => row.assessment_outcome === "failed").length;

  return {
    count: rows.length,
    median_ms: percentile(durations, 0.5),
    p95_ms: percentile(durations, 0.95),
    max_ms: durations.length > 0 ? durations[durations.length - 1] : null,
    failure_rate: rows.length > 0 ? failures / rows.length : 0,
  };
}

export function formatDuration(ms: number | null) {
  if (ms === null) return "Not measured";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;

  return `${(ms / 60_000).toFixed(1)} min`;
}
