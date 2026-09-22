/**
 * Reviewer override extraction.
 *
 * Every time a human disagrees with the model, that disagreement is labelled
 * Indian-election-compliance data that cannot be bought. A competitor can copy
 * a prompt; they cannot copy an accumulated record of what reviewers actually
 * corrected.
 *
 * Kept free of server-only imports so the diffing rule is directly testable —
 * a bug here quietly poisons the training set rather than failing loudly.
 */

export type OverrideField =
  | "risk_level"
  | "risk_categories"
  | "ai_label_required"
  | "mcmc_review_likely_required";

export type ModelAssessment = {
  risk_level: string;
  risk_categories: string[];
  ai_label_required: boolean;
  mcmc_review_likely_required: boolean;
};

export type HumanCorrection = {
  risk_level?: string | null;
  risk_categories?: string[] | null;
  ai_label_required?: boolean | null;
  mcmc_review_likely_required?: boolean | null;
};

export type Override = {
  field: OverrideField;
  model_value: unknown;
  human_value: unknown;
};

/** Order-insensitive, duplicate-insensitive comparison of category sets. */
function sameCategories(a: string[], b: string[]) {
  const left = [...new Set(a)].sort();
  const right = [...new Set(b)].sort();

  return left.length === right.length && left.every((value, i) => value === right[i]);
}

/**
 * Returns one entry per field the reviewer actually changed.
 *
 * A field the reviewer left blank is not a correction — it means they did not
 * express a view. Recording blanks as agreement would inflate the apparent
 * agreement rate, which is the metric the whole exercise exists to measure.
 */
export function extractOverrides({
  model,
  correction,
}: {
  model: ModelAssessment;
  correction: HumanCorrection;
}): Override[] {
  const overrides: Override[] = [];

  if (
    typeof correction.risk_level === "string" &&
    correction.risk_level.length > 0 &&
    correction.risk_level !== model.risk_level
  ) {
    overrides.push({
      field: "risk_level",
      model_value: model.risk_level,
      human_value: correction.risk_level,
    });
  }

  if (
    Array.isArray(correction.risk_categories) &&
    !sameCategories(correction.risk_categories, model.risk_categories)
  ) {
    overrides.push({
      field: "risk_categories",
      model_value: model.risk_categories,
      human_value: correction.risk_categories,
    });
  }

  if (
    typeof correction.ai_label_required === "boolean" &&
    correction.ai_label_required !== model.ai_label_required
  ) {
    overrides.push({
      field: "ai_label_required",
      model_value: model.ai_label_required,
      human_value: correction.ai_label_required,
    });
  }

  if (
    typeof correction.mcmc_review_likely_required === "boolean" &&
    correction.mcmc_review_likely_required !== model.mcmc_review_likely_required
  ) {
    overrides.push({
      field: "mcmc_review_likely_required",
      model_value: model.mcmc_review_likely_required,
      human_value: correction.mcmc_review_likely_required,
    });
  }

  return overrides;
}

export type OverrideStats = {
  total: number;
  by_field: Record<string, number>;
  /**
   * Cases where the reviewer raised the risk above what the model said. These
   * are the expensive misses — a creative the desk would have let through.
   */
  under_calls: number;
  /** Cases where the reviewer lowered the risk: noise, not danger. */
  over_calls: number;
};

const riskRank: Record<string, number> = { low: 0, medium: 1, high: 2 };

export function summariseOverrides(
  rows: Array<{ field: string; model_value: unknown; human_value: unknown }>,
): OverrideStats {
  const byField: Record<string, number> = {};
  let underCalls = 0;
  let overCalls = 0;

  for (const row of rows) {
    byField[row.field] = (byField[row.field] ?? 0) + 1;

    if (row.field !== "risk_level") continue;

    const modelRank = riskRank[String(row.model_value)] ?? -1;
    const humanRank = riskRank[String(row.human_value)] ?? -1;

    if (modelRank < 0 || humanRank < 0) continue;
    if (humanRank > modelRank) underCalls += 1;
    if (humanRank < modelRank) overCalls += 1;
  }

  return {
    total: rows.length,
    by_field: byField,
    under_calls: underCalls,
    over_calls: overCalls,
  };
}
