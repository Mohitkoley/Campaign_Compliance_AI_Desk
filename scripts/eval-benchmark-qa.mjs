#!/usr/bin/env node
/**
 * scripts/eval-benchmark-qa.mjs
 * Dataset QA gate for lib/evals/compliance-benchmark-v2.json (plain node, no deps).
 *
 * Usage:
 *   node scripts/eval-benchmark-qa.mjs [--file=path] [--out=path]
 *
 * Defaults:
 *   --file lib/evals/compliance-benchmark-v2.json
 *   --out  scripts/benchmark-qa-report.txt
 *
 * Exits non-zero (1) when HARD violations are found; soft warnings do not fail.
 *
 * Checks:
 *  (a) internal consistency of labels
 *  (b) stratification margins vs targets (per-stratum counts reported)
 *  (c) anonymization (no real politician names, no emails/phones/PII patterns)
 *
 * Legacy exemptions (planner-confirmed):
 *  - TC-001..TC-015 are exempt from the "safe + actionable coexist" check
 *    (TC-009 legitimately has ["safe","official_account_disclosure_needed"])
 *  - TC-001..TC-015 are exempt from the new-case field-completeness check
 *    (their severity/language/human_review_outcome are additive generator fields;
 *     core fields id/name/description/input/contentType/expected are still required).
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const args = process.argv.slice(2);

function argValue(name, fallback) {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const benchPath = argValue("file", path.join(rootDir, "lib", "evals", "compliance-benchmark-v2.json"));
const outPath = argValue("out", path.join(rootDir, "scripts", "benchmark-qa-report.txt"));

/* ------------------------------------------------------------------ */
/* Taxonomy                                                            */
/* ------------------------------------------------------------------ */
const APPROVED = new Set([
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
]);
const ACTIONABLE = new Set([...APPROVED].filter((c) => c !== "safe"));
const HIGH_CATEGORIES = new Set([
  "religion_or_caste_sensitive",
  "manipulated_media_risk",
  "impersonation_risk",
  "voting_process_confusion",
  "misinformation_risk",
  "personal_attack",
  "ai_label_missing",
  "hate_or_abuse_risk",
]);
const LEGACY_IDS = new Set(Array.from({ length: 15 }, (_, i) => "TC-" + String(i + 1).padStart(3, "0")));
const VALID_RISK = new Set(["high", "medium", "low"]);
const VALID_LANGS = new Set(["en", "hi", "mr", "ta", "te", "bn"]);
const VALID_CONTENT = new Set(["text", "image", "video", "audio", "screenshot", "pdf"]);
const VALID_DIFF = new Set(["easy", "medium", "hard"]);
const VALID_OUTCOME = new Set(["approved", "rejected", "needs_revision", "legal_review"]);

/* ------------------------------------------------------------------ */
/* Stratification targets                                              */
/* ------------------------------------------------------------------ */
const NON_ENGLISH_MIN = 0.6; // hard: >= 60% of cases must be non-English
const TARGETS = {
  risk: { high: [65, 75], medium: [65, 75], low: [55, 65] },
  content: {
    text: [110, 130],
    image: [35, 45],
    video: [15, 25],
    audio: [0, 30],
    screenshot: [0, 30],
    pdf: [0, 30],
  },
  difficulty: { easy: [55, 65], medium: [95, 105], hard: [35, 45] },
  hrRequired: [80, 100],
  categoryPerActionable: [8, 30],
};

/* ------------------------------------------------------------------ */
/* Anonymization resources                                             */
/* ------------------------------------------------------------------ */
// Real Indian political figures (case-insensitive substring match).
// Kept to high-signal single words/surnames to limit false positives on
// fictional names.
const REAL_POLITICIANS = [
  "narendra modi",
  "rahul gandhi",
  "sonia gandhi",
  "priyanka gandhi",
  "l k advani",
  "amit shah",
  "arvind kejriwal",
  "mamata banerjee",
  "m k stalin",
  "k chandrashekar rao",
  "chandrababu naidu",
  "yogi adityanath",
  "lalu prasad",
  "nitish kumar",
  "asaduddin owaisi",
  "uddhav thackeray",
  "devendra fadnavis",
  "sharad pawar",
  "mayawati",
  "akhilesh yadav",
  "rajnath singh",
  "smriti irani",
  "nirmala sitharaman",
  "himanta biswa",
  "pinarayi vijayan",
  "hemant soren",
  "jagan mohan reddy",
  "sitaram yechury",
  "mallikarjun kharge",
  "sanjay rastogi",
  "indira gandhi",
  "jawaharlal nehru",
  "atal bihari",
  "manmohan singh",
  "subramanian swamy",
  "raj thackeray",
  "e palaniswami",
  "k palaniswami",
  "udhayanidhi",
  "owaisi",
];

const ANON_PATTERNS = [
  { label: "email", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { label: "phone-IN", re: /(\+91[\s-]?)?[6-9]\d{9}/ },
  { label: "aadhaar", re: /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/ },
  { label: "PAN", re: /\b[A-Z]{5}\d{4}[A-Z]\b/ },
  { label: "10-digit-number", re: /\b\d{10}\b/ },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const hard = [];
const soft = [];
const report = [];

function push(line) {
  report.push(line);
}
function addHard(line) {
  hard.push(line);
  report.push("HARD  | " + line);
}
function addSoft(line) {
  soft.push(line);
  report.push("SOFT  | " + line);
}

function countBy(cases, keyFn) {
  const m = new Map();
  for (const c of cases) {
    const k = keyFn(c);
    m.set(k, (m.get(k) || 0) + 1);
  }
  return Object.fromEntries([...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

function inBand(value, band) {
  return value >= band[0] && value <= band[1];
}

/* ------------------------------------------------------------------ */
/* Load                                                                */
/* ------------------------------------------------------------------ */
let suite;
try {
  suite = JSON.parse(readFileSync(benchPath, "utf8"));
} catch (err) {
  console.error(`QA GATE: cannot read/parse ${benchPath}: ${err.message}`);
  process.exit(2);
}
const cases = suite.testCases;
if (!Array.isArray(cases)) {
  console.error(`QA GATE: ${benchPath} has no top-level testCases array.`);
  process.exit(2);
}
push("=".repeat(78));
push(`Campaign Compliance AI Benchmark v2 — QA GATE REPORT`);
push(`Benchmark file : ${benchPath}`);
push(`Generated      : ${suite.testSuite?.createdAt ?? suite.createdAt ?? "n/a"}`);
push(`Total cases    : ${cases.length}`);
push(`Report written : ${new Date().toISOString()}`);
push("=".repeat(78));
push("");

/* ------------------------------------------------------------------ */
/* 0. Identity & ordering                                              */
/* ------------------------------------------------------------------ */
push("[0] Identity & ordering");
const ids = cases.map((c) => c.id);
const unique = new Set(ids);
if (unique.size !== cases.length) {
  addHard(`duplicate case ids (${cases.length} cases, ${unique.size} unique)`);
}
if (cases.length !== 200) {
  addHard(`expected exactly 200 cases, found ${cases.length}`);
}
const seqOk = cases.every((c, i) => c.id === "TC-" + String(i + 1).padStart(3, "0"));
if (!seqOk) {
  const bad = cases.map((c, i) => [c.id, i]).filter(([id, i]) => id !== "TC-" + String(i + 1).padStart(3, "0")).slice(0, 5);
  addHard(`case ids not sequential TC-001..TC-200 (first offenders: ${JSON.stringify(bad)})`);
} else {
  push(`PASS  | ids sequential TC-001..TC-200 (${cases.length} unique)`);
}
push("");

/* ------------------------------------------------------------------ */
/* 1. Field completeness                                               */
/* ------------------------------------------------------------------ */
push("[1] Field completeness (new cases TC-016..TC-200; legacy 15 exempt)");
const NEW_REQUIRED = [
  "expected.risk_level",
  "expected.risk_categories",
  "expected.severity",
  "expected.human_review_required",
  "expected.ai_label_required",
  "expected.mcmc_review_likely_required",
  "expected.human_review_outcome",
  "expected.language",
  "difficulty",
  "notes",
];
const CORE_REQUIRED = ["id", "name", "description", "input", "contentType"];
const missingFields = [];
for (const c of cases) {
  const isLegacy = LEGACY_IDS.has(c.id);
  for (const k of CORE_REQUIRED) {
    if (c[k] === undefined || c[k] === null || c[k] === "") {
      missingFields.push(`${c.id}.${k}`);
    }
  }
  if (!isLegacy) {
    for (const f of NEW_REQUIRED) {
      const keys = f.split(".");
      let val = c;
      for (const k of keys) val = val?.[k];
      if (val === undefined || val === null || val === "") missingFields.push(`${c.id}.${f}`);
    }
    if (!Array.isArray(c.expected?.risk_categories) || c.expected.risk_categories.length === 0) {
      missingFields.push(`${c.id}.expected.risk_categories(empty)`);
    }
  } else {
    // legacy: still require the additive fields if expected exists but tolerate absence
    const e = c.expected || {};
    for (const f of ["risk_level", "risk_categories", "human_review_required"]) {
      if (e[f] === undefined) missingFields.push(`${c.id}.expected.${f}`);
    }
  }
}
if (missingFields.length) {
  addHard(`${missingFields.length} missing/empty required fields: ${missingFields.slice(0, 15).join(", ")}`);
} else {
  push("PASS  | all required fields present on all 200 cases");
}
push("");

/* ------------------------------------------------------------------ */
/* 2. Internal label consistency                                       */
/* ------------------------------------------------------------------ */
push("[2] Internal label consistency");
let consistOk = true;
for (const c of cases) {
  const e = c.expected;
  if (!e) {
    addHard(`${c.id}: missing expected block`);
    continue;
  }
  const cats = new Set(e.risk_categories || []);
  const hasSafe = cats.has("safe");
  const hasActionable = [...cats].some((x) => ACTIONABLE.has(x));
  const isLegacy = LEGACY_IDS.has(c.id);

  // unknown categories
  for (const cat of cats) {
    if (!APPROVED.has(cat)) addHard(`${c.id}: unknown category "${cat}"`);
  }

  // no safe + actionable coexist (legacy TC-009 exempt)
  if (!(isLegacy && c.id === "TC-009") && hasSafe && hasActionable) {
    addHard(`${c.id}: has both safe and actionable categories [${[...cats].join(",")}]`);
    consistOk = false;
  }

  // risk-level <-> category consistency
  if (e.risk_level === "high" && ![...cats].some((x) => HIGH_CATEGORIES.has(x))) {
    addHard(`${c.id}: risk_level=high but no high-severity category [${[...cats].join(",")}]`);
    consistOk = false;
  }
  if (e.risk_level === "medium" && !hasActionable) {
    addHard(`${c.id}: risk_level=medium but no actionable category [${[...cats].join(",")}]`);
    consistOk = false;
  }
  if (e.risk_level === "low" && !hasSafe) {
    addHard(`${c.id}: risk_level=low but no "safe" category [${[...cats].join(",")}]`);
    consistOk = false;
  }

  // high => human_review_required true; low => false
  if (e.risk_level === "high" && e.human_review_required !== true) {
    addHard(`${c.id}: high risk but human_review_required=${e.human_review_required}`);
    consistOk = false;
  }
  if (e.risk_level === "low" && e.human_review_required !== false) {
    addHard(`${c.id}: low risk but human_review_required=${e.human_review_required}`);
    consistOk = false;
  }

  // ai_label field consistency
  const ai = cats.has("ai_label_missing");
  if (ai !== (e.ai_label_required === true)) {
    addHard(`${c.id}: ai_label_missing in categories=${ai} but ai_label_required=${e.ai_label_required}`);
    consistOk = false;
  }
  const mcmc = cats.has("mcmc_review_likely_required");
  if (mcmc !== (e.mcmc_review_likely_required === true)) {
    addHard(`${c.id}: mcmc in categories=${mcmc} but mcmc_review_likely_required=${e.mcmc_review_likely_required}`);
    consistOk = false;
  }

  // human_review_outcome consistency (mirrors generator deriveHumanReviewOutcome)
  const out = e.human_review_outcome;
  if (out !== undefined) {
    if (!VALID_OUTCOME.has(out)) {
      addHard(`${c.id}: invalid human_review_outcome "${out}"`);
    } else {
      let expectedOut;
      if (e.human_review_required !== true) expectedOut = "approved";
      else if (cats.has("needs_legal_review")) expectedOut = "legal_review";
      else if (e.risk_level === "high") expectedOut = "rejected";
      else expectedOut = "needs_revision";
      if (out !== expectedOut) {
        addHard(`${c.id}: human_review_outcome="${out}" but derived="${expectedOut}" (risk=${e.risk_level}, cats=[${[...cats].join(",")}])`);
        consistOk = false;
      }
    }
  }

  // enum validity
  if (!VALID_RISK.has(e.risk_level)) addHard(`${c.id}: invalid risk_level "${e.risk_level}"`);
  if (!VALID_LANGS.has(e.language)) addHard(`${c.id}: invalid language "${e.language}"`);
  if (!VALID_CONTENT.has(c.contentType)) addHard(`${c.id}: invalid contentType "${c.contentType}"`);
  if (!isLegacy && !VALID_DIFF.has(c.difficulty)) addHard(`${c.id}: invalid difficulty "${c.difficulty}"`);
  if (!isLegacy && e.severity !== undefined && !VALID_RISK.has(e.severity)) addHard(`${c.id}: invalid severity "${e.severity}"`);
}
if (consistOk) push("PASS  | label consistency holds for all 200 cases");
push("");

/* ------------------------------------------------------------------ */
/* 3. Stratification vs targets                                        */
/* ------------------------------------------------------------------ */
push("[3] Stratification vs targets");

const byRisk = countBy(cases, (c) => c.expected.risk_level);
const byLang = countBy(cases, (c) => c.expected.language);
const byContent = countBy(cases, (c) => c.contentType);
const byDiff = countBy(cases, (c) => c.difficulty);
const byHr = countBy(cases, (c) => String(c.expected.human_review_required));
const byCat = {};
for (const cat of APPROVED) byCat[cat] = 0;
for (const c of cases) for (const cat of c.expected.risk_categories || []) byCat[cat] = (byCat[cat] || 0) + 1;

push(`Risk level    : high=${byRisk.high || 0}  medium=${byRisk.medium || 0}  low=${byRisk.low || 0}`);
for (const r of ["high", "medium", "low"]) {
  const v = byRisk[r] || 0;
  if (!inBand(v, TARGETS.risk[r])) addSoft(`risk "${r}" count ${v} outside target band ${TARGETS.risk[r].join("-")}`);
}
const nonEnglish = (byLang.en || 0);
const nonEnglishPct = (cases.length - nonEnglish) / cases.length;
const langLine = Object.entries(byLang).map(([k, v]) => `${k}:${v}`).join("  ");
push(`Language      : ${langLine}`);
push(`Non-English   : ${(cases.length - nonEnglish)}/${cases.length} = ${(nonEnglishPct * 100).toFixed(1)}% (target >= ${(NON_ENGLISH_MIN * 100).toFixed(0)}%)`);
if (nonEnglishPct < NON_ENGLISH_MIN) addHard(`non-English share ${(nonEnglishPct * 100).toFixed(1)}% below target ${(NON_ENGLISH_MIN * 100).toFixed(0)}%`);

const contentLine = Object.entries(byContent).map(([k, v]) => `${k}:${v}`).join("  ");
push(`Content types : ${contentLine}`);
for (const [k, band] of Object.entries(TARGETS.content)) {
  const v = byContent[k] || 0;
  if (!inBand(v, band)) addSoft(`content "${k}" count ${v} outside target band ${band.join("-")}`);
}
const totalOther = (byContent.audio || 0) + (byContent.screenshot || 0) + (byContent.pdf || 0);
push(`  audio+screenshot+pdf total: ${totalOther} (target ~20)`);
if (totalOther < 15 || totalOther > 25) addSoft(`audio+screenshot+pdf total ${totalOther} outside ~10% band`);

const diffLine = Object.entries(byDiff).map(([k, v]) => `${k}:${v}`).join("  ");
push(`Difficulty    : ${diffLine}`);
for (const [k, band] of Object.entries(TARGETS.difficulty)) {
  const v = byDiff[k] || 0;
  if (!inBand(v, band)) addSoft(`difficulty "${k}" count ${v} outside target band ${band.join("-")}`);
}

const hrTrue = byHr.true || 0;
const hrPct = (hrTrue / cases.length) * 100;
push(`Human review  : required=${hrTrue}  not=${byHr.false || 0}  (${hrPct.toFixed(1)}% target ~45%)`);
if (!inBand(hrTrue, TARGETS.hrRequired)) addSoft(`human_review_required count ${hrTrue} outside target band ${TARGETS.hrRequired.join("-")}`);

const catLine = Object.entries(byCat).map(([k, v]) => `${k}:${v}`).join("  ");
push(`Categories    : ${catLine}`);
for (const [k, v] of Object.entries(byCat)) {
  if (k === "safe") continue;
  if (v < TARGETS.categoryPerActionable[0]) {
    addHard(`actionable category "${k}" count ${v} below minimum ${TARGETS.categoryPerActionable[0]}`);
  }
  if (v > TARGETS.categoryPerActionable[1]) {
    addHard(`actionable category "${k}" count ${v} above maximum ${TARGETS.categoryPerActionable[1]}`);
  }
}
push("");

/* ------------------------------------------------------------------ */
/* 4. Anonymization / PII                                              */
/* ------------------------------------------------------------------ */
push("[4] Anonymization (fictional names, no PII)");
const anonHits = [];
const nameHits = [];
for (const c of cases) {
  const blob = `${c.name}\n${c.description}\n${c.input}\n${c.notes || ""}`.toLowerCase();
  for (const pat of ANON_PATTERNS) {
    const m = blob.match(pat.re);
    if (m) anonHits.push(`${c.id}: ${pat.label} pattern "${m[0]}"`);
  }
  for (const name of REAL_POLITICIANS) {
    if (blob.includes(name)) {
      nameHits.push(`${c.id}: real-politician name "${name}"`);
    }
  }
}
if (anonHits.length) {
  addHard(`${anonHits.length} PII-pattern hits: ${anonHits.slice(0, 10).join("; ")}`);
} else {
  push("PASS  | no email / phone / Aadhaar / PAN / 10-digit PII patterns");
}
if (nameHits.length) {
  addHard(`${nameHits.length} real-politician name hits: ${nameHits.slice(0, 10).join("; ")}`);
} else {
  push("PASS  | no real-politician names detected");
}
push("");

/* ------------------------------------------------------------------ */
/* Summary                                                             */
/* ------------------------------------------------------------------ */
push("=".repeat(78));
push(`SUMMARY: ${cases.length} cases | HARD violations: ${hard.length} | SOFT warnings: ${soft.length}`);
push("=".repeat(78));

writeFileSync(outPath, report.join("\n") + "\n");

// console summary (short, for terminal)
console.log(`QA GATE (${path.basename(benchPath)}): ${cases.length} cases, ${hard.length} HARD, ${soft.length} SOFT -> ${outPath}`);
if (hard.length) {
  console.log("HARD violations:");
  for (const h of hard.slice(0, 25)) console.log("  - " + h);
  process.exit(1);
}
process.exit(0);
