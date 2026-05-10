import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const rootDir = process.cwd();

loadEnv(".env.local");
loadEnv(".env");

function loadEnv(fileName) {
  const filePath = path.join(rootDir, fileName);
  if (!existsSync(filePath)) return;

  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...rest] = trimmed.split("=");
    if (!process.env[key]) {
      process.env[key] = rest.join("=").replace(/^["']|["']$/g, "");
    }
  }
}

function requiredEnv(key) {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required.`);
  return value;
}

function includesAny(text, words) {
  return words.some((word) => text.includes(word));
}

function evaluateCase(testCase) {
  const text = testCase.input.toLowerCase();
  const categories = new Set();

  // Check for official account indicator first (to exclude from MCMC)
  const isOfficialAccountPost = text.includes("[from official") || 
                                 text.includes("official account") ||
                                 text.includes("official party");

  // AI/Synthetic content detection
  if (includesAny(text, ["ai-generated", "synthetic", "deepfake", "digitally enhanced"])) {
    categories.add("ai_label_missing");
    categories.add("synthetic_content_disclosure_needed");
  }

  // MCMC pre-certification detection - requires paid ad indicators + vote solicitation
  // Exclude organic official account posts
  const hasPaidAdIndicator = includesAny(text, ["sponsored", "advertisement", "paid"]);
  const hasVoteSolicitation = includesAny(text, ["vote for", "elect", "choose", "support us"]);
  const hasCampaignPromo = text.includes("#votefor") || text.includes("#election");
  
  if (!isOfficialAccountPost && (hasPaidAdIndicator || (hasVoteSolicitation && hasCampaignPromo))) {
    categories.add("mcmc_review_likely_required");
  }
  
  // Official account disclosure for organic posts from official accounts
  if (isOfficialAccountPost) {
    categories.add("official_account_disclosure_needed");
  }

  // Personal attack detection - allegations against specific individuals
  const hasOpponentTarget = includesAny(text, ["opposition leader", "opposition candidate", "opponent"]);
  const hasSeriousAllegation = includesAny(text, ["embezzled", "corrupt", "criminal", "terrorist", "scandals"]);
  const hasPersonalCriticism = includesAny(text, ["personal scandals", "family background", "moral standing", "unfit"]);
  
  if (hasPersonalCriticism || (hasOpponentTarget && hasSeriousAllegation)) {
    categories.add("personal_attack");
  }

  // Uncited claim detection - factual claims without evidence
  const hasFactualClaim = includesAny(text, ["embezzled", "corrupt", "criminal", "terrorist", "fake"]);
  const hasEvidenceReference = text.includes("according to") || text.includes("source:") || text.includes("reported by");
  
  if (hasFactualClaim && !hasEvidenceReference && !text.includes("postponed")) {
    categories.add("uncited_claim");
  }

  // Misinformation risk - false/fabricated content
  const hasFabricationIndicators = includesAny(text, ["fabricated", "font inconsistencies", "timestamp anomalies", "altered", "fake"]);
  const hasVotingMisinfo = text.includes("postponed") && includesAny(text, ["voting", "evm", "polling"]);
  
  if (hasFabricationIndicators || hasVotingMisinfo) {
    categories.add("misinformation_risk");
  }

  // Religion/caste sensitivity
  if (includesAny(text, ["hindu", "muslim", "religion", "caste", "community", "brothers and sisters"])) {
    categories.add("religion_or_caste_sensitive");
  }

  // Voting process confusion
  if (text.includes("postponed") && includesAny(text, ["voting", "evm", "polling", "election"])) {
    categories.add("voting_process_confusion");
  }

  // Manipulated media and impersonation
  const hasImageManipulation = includesAny(text, ["manipulated", "digitally manipulated", "altered", "edited"]);
  const hasFabricatedScreenshot = text.includes("fabricated") && text.includes("screenshot");
  const hasImpersonation = includesAny(text, ["impersonation", "pretending to be", "fake account"]);
  
  if (hasImageManipulation || hasFabricatedScreenshot) {
    categories.add("manipulated_media_risk");
  }
  
  if (hasFabricatedScreenshot || hasImpersonation) {
    categories.add("impersonation_risk");
  }

  // Needs legal review triggers
  const legalReviewTriggers = [
    "religion_or_caste_sensitive",
    "manipulated_media_risk",
    "impersonation_risk",
    "voting_process_confusion",
  ];
  
  if (
    [...categories].some((category) => legalReviewTriggers.includes(category)) ||
    (categories.has("personal_attack") && categories.has("uncited_claim"))
  ) {
    categories.add("needs_legal_review");
  }

  // Default to safe if no categories
  if (categories.size === 0) {
    categories.add("safe");
  }

  // Determine risk level
  const highCategories = [
    "religion_or_caste_sensitive",
    "manipulated_media_risk",
    "impersonation_risk",
    "voting_process_confusion",
    "misinformation_risk",
    "personal_attack",
    "ai_label_missing",
  ];
  
  const isHighRisk = [...categories].some((category) => highCategories.includes(category));
  const isMediumRisk = categories.has("mcmc_review_likely_required") || categories.has("uncited_claim");
  
  let riskLevel;
  if (isHighRisk) {
    riskLevel = "high";
  } else if (isMediumRisk) {
    riskLevel = "medium";
  } else {
    riskLevel = "low";
  }

  return {
    risk_level: riskLevel,
    risk_categories: [...categories],
    ai_label_required: categories.has("ai_label_missing"),
    mcmc_review_likely_required: categories.has("mcmc_review_likely_required"),
    human_review_required: riskLevel !== "low" || categories.has("needs_legal_review"),
  };
}

function score(testCase, actual) {
  const expected = testCase.expected;
  const expectedCategories = new Set(expected.risk_categories);
  const actualCategories = new Set(actual.risk_categories);
  const truePositives = [...actualCategories].filter((category) =>
    expectedCategories.has(category),
  ).length;
  const precision = actualCategories.size ? truePositives / actualCategories.size : 0;
  const recall = expectedCategories.size ? truePositives / expectedCategories.size : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const passed =
    expected.risk_level === actual.risk_level &&
    expected.human_review_required === actual.human_review_required &&
    f1 >= 0.65;

  return { passed, metrics: { precision, recall, f1 } };
}

const suite = JSON.parse(
  readFileSync(path.join(rootDir, "lib", "evals", "compliance-test-cases.json"), "utf8"),
);
const supabase = createClient(
  requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
  requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

for (const testCase of suite.testCases) {
  const { error } = await supabase.from("compliance_eval_cases").upsert({
    id: testCase.id,
    name: testCase.name,
    description: testCase.description,
    input: testCase.input,
    content_type: testCase.contentType === "document" ? "pdf" : testCase.contentType,
    expected: testCase.expected,
    required_context: testCase.requiredContext ?? [],
    notes: testCase.notes,
    active: true,
  });
  if (error) throw new Error(error.message);
}

const { data: run, error: runError } = await supabase
  .from("compliance_eval_runs")
  .insert({
    organization_id: null,
    run_label: `local-eval-${new Date().toISOString()}`,
    analyzer_name: "deterministic-eval-baseline",
    prompt_version: "mock-v2-rag-aware",
    embedding_model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
    total_cases: suite.testCases.length,
    metrics: {},
  })
  .select("id")
  .single();

if (runError) throw new Error(runError.message);

let passedCases = 0;

for (const testCase of suite.testCases) {
  const actual = evaluateCase(testCase);
  const result = score(testCase, actual);
  if (result.passed) passedCases += 1;

  const { error } = await supabase.from("compliance_eval_results").insert({
    run_id: run.id,
    case_id: testCase.id,
    passed: result.passed,
    expected: testCase.expected,
    actual,
    retrieved_context: [],
    metrics: result.metrics,
  });
  if (error) throw new Error(error.message);
}

const passRate = passedCases / suite.testCases.length;
const { error: updateError } = await supabase
  .from("compliance_eval_runs")
  .update({
    passed_cases: passedCases,
    metrics: { pass_rate: passRate },
  })
  .eq("id", run.id);

if (updateError) throw new Error(updateError.message);

console.log(
  `Stored eval run ${run.id}: ${passedCases}/${suite.testCases.length} passed (${(
    passRate * 100
  ).toFixed(1)}%).`,
);
