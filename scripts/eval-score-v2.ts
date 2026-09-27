/**
 * eval-score-v2.ts
 * ---------------------------------------------------------------------------
 * Scores eval-output/<run-id>/*.jsonl results produced by eval-benchmark-v2.ts.
 *
 * Usage:
 *   npx tsx scripts/eval-score-v2.ts <run1> [run2 ...]
 *
 * Each <run> is a directory name under eval-output/, an absolute path to a
 * results directory, or a path to a single results.jsonl file.
 *
 * Computes per run:
 *   - risk_level / human_review_required / ai_label_required /
 *     mcmc_review_likely_required / human_review_outcome accuracy
 *   - per-category precision/recall/F1 over the 14 approvedRiskCategories
 *     (macro = mean over categories with support; micro = pooled counts)
 *   - false-negative list per case (expected categories missed)
 *   - 14x14 confusion matrix (expected x predicted)
 *   - per-language and per-difficulty breakdowns (count + micro-F1)
 *   - Wilson 95% CIs for headline accuracy proportions
 *   - McNemar test (continuity corrected) between run pairs on
 *     risk-level correctness
 *
 * Outputs:
 *   eval-output/metrics-<run>.json
 *   eval-output/metrics-summary.csv          (merged with existing runs)
 *   eval-output/metrics-mcnemar.json         (only when >=2 runs passed)
 *
 * Truncated / errored / unparsed cases are EXCLUDED from scoring and counted
 * separately (per harness contract).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = "eval-output";

// ---------------------------------------------------------------------------
// Taxonomy
// ---------------------------------------------------------------------------
const APPROVED_CATEGORIES = [
  "safe",
  "ai_label_missing",
  "synthetic_content_disclosure_needed",
  "mcmc_review_likely_required",
  "misinformation_risk",
  "manipulated_media_risk",
  "personal_attack",
  "hate_or_abuse_risk",
  "religion_or_caste_sensitive",
  "uncited_claim",
  "official_account_disclosure_needed",
  "voting_process_confusion",
  "impersonation_risk",
  "needs_legal_review",
] as const;

type Parsed = {
  risk_level?: string;
  risk_categories?: string[];
  ai_label_required?: boolean;
  mcmc_review_likely_required?: boolean;
  human_review_required?: boolean;
};

type Expected = {
  risk_level?: string;
  risk_categories?: string[];
  ai_label_required?: boolean;
  mcmc_review_likely_required?: boolean;
  human_review_required?: boolean;
  human_review_outcome?: string;
  language?: string;
};

type EvalRecord = {
  caseId: string;
  variant?: string;
  analyzer?: string;
  model?: string;
  rag?: boolean | string;
  parsed: Parsed | null;
  expected: Expected;
  truncated?: boolean;
  error?: string | null;
  contentType?: string;
  difficulty?: string;
};

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------
function wilson95(x: number, n: number) {
  if (n === 0) return { point: null, low: null, high: null };
  const z = 1.959963984540054; // z_{0.975}
  const p = x / n;
  const denom = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denom;
  const margin = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / denom;
  return {
    point: p,
    low: Math.max(0, center - margin),
    high: Math.min(1, center + margin),
  };
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalCdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------
function deriveHumanReviewOutcome(parsed: Parsed): string | null {
  if (parsed.human_review_required === false) return "approved";
  if ((parsed.risk_categories ?? []).includes("needs_legal_review")) return "legal_review";
  if (parsed.risk_level === "high") return "rejected";
  return "needs_revision";
}

type CategoryStats = { tp: number; fp: number; fn: number };

function scoreRun(records: EvalRecord[]) {
  // Exclude truncated / errored / unparsed cases from scoring.
  const scored = records.filter(
    (r) => r.parsed && !r.truncated && !r.error,
  );
  const excluded = records.filter((r) => !r.parsed || r.truncated || r.error);

  const n = scored.length;
  const counts = {
    truncated: records.filter((r) => r.truncated).length,
    errors: records.filter((r) => r.error).length,
    unparsed: records.filter((r) => !r.parsed && !r.truncated && !r.error).length,
  };

  const headline = {
    risk_level_correct: 0,
    human_review_required_correct: 0,
    ai_label_required_correct: 0,
    mcmc_review_likely_required_correct: 0,
    human_review_outcome_correct: 0,
  };
  for (const r of scored) {
    const p = r.parsed as Parsed;
    const e = r.expected;
    if (p.risk_level === e.risk_level) headline.risk_level_correct += 1;
    if (p.human_review_required === e.human_review_required) headline.human_review_required_correct += 1;
    if (p.ai_label_required === e.ai_label_required) headline.ai_label_required_correct += 1;
    if (p.mcmc_review_likely_required === e.mcmc_review_likely_required) {
      headline.mcmc_review_likely_required_correct += 1;
    }
    const derivedOutcome = deriveHumanReviewOutcome(p);
    if (derivedOutcome === e.human_review_outcome) headline.human_review_outcome_correct += 1;
  }

  const accuracies: Record<string, { value: number | null; ci: ReturnType<typeof wilson95> }> = {};
  for (const [key, correct] of Object.entries(headline)) {
    accuracies[key] = {
      value: n ? correct / n : null,
      ci: wilson95(correct, n),
    };
  }

  // Per-category stats + confusion matrix (expected x predicted).
  const categoryStats: Record<string, CategoryStats> = {};
  const confusion: Record<string, Record<string, number>> = {};
  for (const cat of APPROVED_CATEGORIES) {
    categoryStats[cat] = { tp: 0, fp: 0, fn: 0 };
    confusion[cat] = {};
    for (const other of APPROVED_CATEGORIES) confusion[cat][other] = 0;
  }

  const falseNegatives: Record<string, { expectedMissed: string[]; predicted: string[] }> = {};

  for (const r of scored) {
    const p = r.parsed as Parsed;
    const e = r.expected;
    const expSet = new Set(e.risk_categories ?? []);
    const predSet = new Set(p.risk_categories ?? []);

    for (const cat of APPROVED_CATEGORIES) {
      const inExp = expSet.has(cat);
      const inPred = predSet.has(cat);
      if (inExp && inPred) categoryStats[cat].tp += 1;
      if (!inExp && inPred) categoryStats[cat].fp += 1;
      if (inExp && !inPred) categoryStats[cat].fn += 1;
    }

    // Confusion: for each expected category, where did predictions land?
    for (const expCat of expSet) {
      if (predSet.has(expCat)) {
        confusion[expCat][expCat] += 1;
      } else {
        for (const predCat of predSet) confusion[expCat][predCat] += 1;
      }
    }

    const missed = [...expSet].filter((c) => !predSet.has(c));
    if (missed.length) {
      falseNegatives[r.caseId] = { expectedMissed: missed, predicted: [...predSet] };
    }
  }

  // Category metrics.
  const categoryMetrics: Record<string, { precision: number; recall: number; f1: number; tp: number; fp: number; fn: number }> = {};
  let macroPrecisionSum = 0;
  let macroRecallSum = 0;
  let macroF1Sum = 0;
  let macroSupport = 0;
  let microTp = 0;
  let microFp = 0;
  let microFn = 0;

  for (const cat of APPROVED_CATEGORIES) {
    const { tp, fp, fn } = categoryStats[cat];
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    categoryMetrics[cat] = { precision, recall, f1, tp, fp, fn };
    microTp += tp;
    microFp += fp;
    microFn += fn;
    if (tp + fp + fn > 0) {
      macroPrecisionSum += precision;
      macroRecallSum += recall;
      macroF1Sum += f1;
      macroSupport += 1;
    }
  }

  const macro = {
    precision: macroSupport ? macroPrecisionSum / macroSupport : null,
    recall: macroSupport ? macroRecallSum / macroSupport : null,
    f1: macroSupport ? macroF1Sum / macroSupport : null,
    support: macroSupport,
  };
  const micro = {
    precision: microTp + microFp > 0 ? microTp / (microTp + microFp) : null,
    recall: microTp + microFn > 0 ? microTp / (microTp + microFn) : null,
    f1: microTp + microFn > 0 && microTp + microFp > 0
      ? (2 * (microTp / (microTp + microFp)) * (microTp / (microTp + microFn))) /
        ((microTp / (microTp + microFp)) + (microTp / (microTp + microFn)))
      : null,
  };

  // Per-language and per-difficulty breakdowns (micro-F1 over the group).
  function breakdown(getKey: (r: EvalRecord) => string | undefined) {
    const groups: Record<string, EvalRecord[]> = {};
    for (const r of scored) {
      const key = getKey(r) ?? "unknown";
      (groups[key] ??= []).push(r);
    }
    const result: Record<string, { cases: number; riskAccuracy: number; microF1: number | null }> = {};
    for (const [key, group] of Object.entries(groups)) {
      const riskCorrect = group.filter(
        (r) => (r.parsed as Parsed).risk_level === r.expected.risk_level,
      ).length;
      const gtp = group.reduce(
        (acc, r) =>
          acc +
          ((r.parsed as Parsed).risk_categories ?? []).filter((c) =>
            (r.expected.risk_categories ?? []).includes(c),
          ).length,
        0,
      );
      const gfp = group.reduce(
        (acc, r) =>
          acc +
          ((r.parsed as Parsed).risk_categories ?? []).filter(
            (c) => !(r.expected.risk_categories ?? []).includes(c),
          ).length,
        0,
      );
      const gfn = group.reduce(
        (acc, r) =>
          acc +
          (r.expected.risk_categories ?? []).filter(
            (c) => !((r.parsed as Parsed).risk_categories ?? []).includes(c),
          ).length,
        0,
      );
      const gp = gtp + gfp > 0 ? gtp / (gtp + gfp) : 0;
      const gr = gtp + gfn > 0 ? gtp / (gtp + gfn) : 0;
      result[key] = {
        cases: group.length,
        riskAccuracy: group.length ? riskCorrect / group.length : 0,
        microF1: gp + gr > 0 ? (2 * gp * gr) / (gp + gr) : null,
      };
    }
    return result;
  }

  const byLanguage = breakdown((r) => r.expected.language);
  const byDifficulty = breakdown((r) => r.difficulty);

  return {
    scored: n,
    total: records.length,
    excluded,
    counts,
    accuracies,
    categoryMetrics,
    macro,
    micro,
    macroName: "macro over categories with support",
    confusion,
    falseNegatives,
    byLanguage,
    byDifficulty,
  };
}

// ---------------------------------------------------------------------------
// Run loading
// ---------------------------------------------------------------------------
function resolveRunDir(arg: string): { runId: string; dir: string } {
  const asPath = path.resolve(arg);
  const underOut = path.join(ROOT, OUT_DIR, arg);
  const candidates = [asPath, underOut];
  for (const c of candidates) {
    if (existsSync(c)) {
      if (c.endsWith(".jsonl")) {
        return { runId: path.basename(path.dirname(c)), dir: path.dirname(c) };
      }
      if (existsSync(path.join(c, "results.jsonl"))) {
        return { runId: path.basename(c), dir: c };
      }
      if (existsSync(c) && (c.endsWith(".jsonl") === false)) {
        // directory with jsonl files
        const files = readFileSyncList(c);
        if (files.length) return { runId: path.basename(c), dir: c };
      }
    }
  }
  throw new Error(`Cannot resolve run input: ${arg}`);
}

function readFileSyncList(dir: string): string[] {
  const { readdirSync } = require("node:fs") as typeof import("node:fs");
  return readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
}

function loadRecords(dir: string): EvalRecord[] {
  const { readdirSync } = require("node:fs") as typeof import("node:fs");
  const files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  const records: EvalRecord[] = [];
  for (const file of files) {
    const lines = readFileSync(path.join(dir, file), "utf8").split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        records.push(JSON.parse(line) as EvalRecord);
      } catch {
        /* skip malformed line */
      }
    }
  }
  return records;
}

// ---------------------------------------------------------------------------
// CSV merge
// ---------------------------------------------------------------------------
function readCsvRows(): Record<string, string[]> {
  const csvPath = path.join(ROOT, OUT_DIR, "metrics-summary.csv");
  if (!existsSync(csvPath)) return {};
  const lines = readFileSync(csvPath, "utf8").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return {};
  const headers = lines[0].split(",");
  const runIdx = headers.indexOf("run_id");
  if (runIdx < 0) return {};
  const rows: Record<string, string[]> = {};
  for (const line of lines.slice(1)) {
    const cols = line.split(",");
    rows[cols[runIdx]] = cols;
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const HEADER = [
  "run_id", "variant", "analyzer", "model", "rag", "total_cases", "scored_cases",
  "truncated", "errors", "parse_errors",
  "risk_accuracy", "hr_accuracy", "ai_label_accuracy", "mcmc_accuracy", "hro_accuracy",
  "macro_f1", "micro_f1", "micro_precision", "micro_recall",
  "risk_ci_low", "risk_ci_high", "hr_ci_low", "hr_ci_high", "micro_f1_note",
];

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Usage: npx tsx scripts/eval-score-v2.ts <run1> [run2 ...]");
    process.exit(1);
  }

  const rows: Record<string, string[]> = readCsvRows();
  const runResults: Record<string, ReturnType<typeof scoreRun>> = {};
  const runRecords: Record<string, EvalRecord[]> = {};
  const runMeta: Record<string, { variant: string; analyzer: string; model: string; rag: string }> = {};

  mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });

  for (const arg of args) {
    const { runId, dir } = resolveRunDir(arg);
    const records = loadRecords(dir);
    runRecords[runId] = records;
    const result = scoreRun(records);
    runResults[runId] = result;

    const first = records[0];
    const meta = {
      variant: String(first?.variant ?? "unknown"),
      analyzer: String(first?.analyzer ?? "unknown"),
      model: String(first?.model ?? "unknown"),
      rag: String(first?.rag ?? ""),
    };
    runMeta[runId] = meta;

    const metricsPath = path.join(ROOT, OUT_DIR, `metrics-${runId}.json`);
    writeFileSync(metricsPath, JSON.stringify({
      runId,
      ...meta,
      generatedAt: new Date().toISOString(),
      ...result,
    }, null, 2));
    console.log(`[score] ${runId}: scored=${result.scored}/${result.total} ` +
      `trunc=${result.counts.truncated} err=${result.counts.errors} ` +
      `risk_acc=${result.accuracies.risk_level_correct.value?.toFixed(4)} ` +
      `macro_f1=${result.macro.f1?.toFixed(4)} micro_f1=${result.micro.f1?.toFixed(4)}`);

    const acc = result.accuracies;
    rows[runId] = [
      runId, meta.variant, meta.analyzer, meta.model, meta.rag,
      String(result.total), String(result.scored),
      String(result.counts.truncated), String(result.counts.errors), String(result.counts.unparsed),
      fmtPct(acc.risk_level_correct.value), fmtPct(acc.human_review_required_correct.value),
      fmtPct(acc.ai_label_required_correct.value), fmtPct(acc.mcmc_review_likely_required_correct.value),
      fmtPct(acc.human_review_outcome_correct.value),
      result.macro.f1?.toFixed(4) ?? "", result.micro.f1?.toFixed(4) ?? "",
      result.micro.precision?.toFixed(4) ?? "", result.micro.recall?.toFixed(4) ?? "",
      acc.risk_level_correct.ci.low?.toFixed(4) ?? "", acc.risk_level_correct.ci.high?.toFixed(4) ?? "",
      acc.human_review_required_correct.ci.low?.toFixed(4) ?? "", acc.human_review_required_correct.ci.high?.toFixed(4) ?? "",
      "micro-f1 from pooled tp/fp/fn",
    ];
  }

  // Merge and write summary CSV.
  const csvLines = [HEADER.join(",")];
  for (const row of Object.values(rows)) csvLines.push(row.join(","));
  writeFileSync(path.join(ROOT, OUT_DIR, "metrics-summary.csv"), `${csvLines.join("\n")}\n`, "utf8");

  // McNemar between run pairs on risk-level correctness.
  if (Object.keys(runResults).length >= 2) {
    const runIds = Object.keys(runResults);
    const perCase: Record<string, Record<string, boolean>> = {};
    for (const runId of runIds) {
      const records = runRecords[runId] ?? [];
      perCase[runId] = {};
      for (const r of records) {
        if (!r.parsed || r.truncated || r.error) continue;
        perCase[runId][r.caseId] = (r.parsed as Parsed).risk_level === r.expected.risk_level;
      }
    }
    const pairs: Record<string, { b: number; c: number; chi2: number; p: number; significant: boolean; winner: string }> = {};
    for (let i = 0; i < runIds.length; i++) {
      for (let j = i + 1; j < runIds.length; j++) {
        const a = runIds[i];
        const b = runIds[j];
        const caseIds = Object.keys(perCase[a]).filter((cid) => cid in perCase[b]);
        let bWin = 0; // a wrong, b correct
        let cWin = 0; // a correct, b wrong
        for (const cid of caseIds) {
          if (!perCase[a][cid] && perCase[b][cid]) bWin += 1;
          if (perCase[a][cid] && !perCase[b][cid]) cWin += 1;
        }
        let p = 1;
        let chi2 = 0;
        if (bWin + cWin > 0) {
          chi2 = (Math.abs(bWin - cWin) - 1) ** 2 / (bWin + cWin);
          p = 2 * (1 - normalCdf(Math.sqrt(chi2)));
        }
        const winner = bWin > cWin ? b : cWin > bWin ? a : "tie";
        pairs[`${a} vs ${b}`] = {
          b: bWin,
          c: cWin,
          chi2,
          p,
          significant: p < 0.05,
          winner,
        };
      }
    }
    writeFileSync(
      path.join(ROOT, OUT_DIR, "metrics-mcnemar.json"),
      JSON.stringify({ pairs, method: "McNemar with continuity correction on risk_level correctness, two-sided" }, null, 2),
    );
    console.log(`[score] McNemar pairs written to eval-output/metrics-mcnemar.json`);
  }

  console.log(`[score] summary CSV at eval-output/metrics-summary.csv`);
}

function fmtPct(v: number | null): string {
  return v == null ? "" : v.toFixed(4);
}

main();
