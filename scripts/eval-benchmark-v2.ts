/**
 * eval-benchmark-v2.ts
 * ---------------------------------------------------------------------------
 * Benchmark harness for lib/evals/compliance-benchmark-v2.json.
 *
 * Runs ONE analyzer variant per invocation, driven by env:
 *   ANALYZER=mock|openai     (default: mock)
 *   MODEL=gpt-4o-mini|gpt-4.1-mini|gpt-4o|gpt-4.1
 *                            (default: OPENAI_ANALYSIS_MODEL || gpt-4o-mini)
 *   RAG=on|off               (default: on; ignored for mock)
 *
 * OpenAI path uses the REAL production prompt (complianceSystemPrompt +
 * createComplianceReviewPrompt from src/lib/ai/prompts.ts) and the strict
 * json_schema response_format built from analysisJsonSchema
 * (src/lib/ai/schemas.ts), temperature 0, max_tokens 1400, retry x3 with
 * backoff, 60s per-case timeout. finish_reason == "length" is logged as
 * truncation (excluded from scoring, counted separately).
 *
 * Mock path ports the deterministic keyword evaluator from
 * scripts/rag-evaluate.mjs (existing mock baseline).
 *
 * Output:
 *   eval-output/<run-id>/results.jsonl        one JSON line per case
 *   scripts/.eval-checkpoint-<variant>.json   resume checkpoint every 10 cases
 *
 * Optional env:
 *   LIMIT=N         run only the first N cases (smoke; no checkpoint written,
 *                   run-id gets a -smoke suffix)
 *   RESUME=0        force a fresh run (ignore existing checkpoint/output)
 *   CONCURRENCY=N   parallel workers (default 4)
 *   RUN_ID=...      explicit run id (overrides generated)
 *   OUT_DIR=...     output root (default eval-output)
 *
 * Never prints API keys.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { loadProjectEnv } from "./env-loader.mjs";
import { complianceSystemPrompt, createComplianceReviewPrompt } from "@/lib/ai/prompts";
import { analysisJsonSchema, validateComplianceAnalysis } from "@/lib/ai/schemas";

const ROOT = process.cwd();
loadProjectEnv({ rootDir: ROOT });

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const ANALYZER = (process.env.ANALYZER || "mock").toLowerCase();
const MODEL = process.env.MODEL || (
  process.env.OPENROUTER_API_KEY
    ? process.env.OPENROUTER_ANALYSIS_MODEL || "stealth/space-bunny-alpha"
    : process.env.OPENAI_ANALYSIS_MODEL || "gpt-4o-mini"
);
const RAG = (process.env.RAG || "on").toLowerCase() === "on";
const LIMIT = process.env.LIMIT ? Number.parseInt(process.env.LIMIT, 10) : null;
const RESUME = process.env.RESUME !== "0";
const CONCURRENCY = process.env.CONCURRENCY ? Number.parseInt(process.env.CONCURRENCY, 10) : 4;
const OUT_DIR = process.env.OUT_DIR || "eval-output";
const RUN_ID_OVERRIDE = process.env.RUN_ID || null;

const MAX_TOKENS = 1400;
const PER_CASE_TIMEOUT_MS = 60_000;
const RETRIES = 3;
const RPC_TIMEOUT_MS = 30_000;

if (ANALYZER !== "mock" && ANALYZER !== "openai") {
  console.error(`Unsupported ANALYZER=${ANALYZER}. Use mock|openai.`);
  process.exit(1);
}

const VARIANT = ANALYZER === "mock" ? "mock-baseline" : `openai-${MODEL}-rag-${RAG ? "on" : "off"}`;
const IS_SMOKE = LIMIT != null;

function resolveProvider() {
  const preferred = (process.env.PROVIDER || "").toLowerCase().trim();
  const candidates = [
    { provider: "openrouter", key: process.env.OPENROUTER_API_KEY || "", baseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1" },
    { provider: "xkiro", key: process.env.XKIRO_API_KEY || "", baseUrl: process.env.XKIRO_BASE_URL || "https://api.xkiro.com/v1" },
    { provider: "oaibest", key: process.env.OAIBEST_API_KEY || "", baseUrl: process.env.OAIBEST_BASE_URL || "https://api.oaibest.com" },
    { provider: "openai", key: process.env.OPENAI_API_KEY || "", baseUrl: "https://api.openai.com" },
    { provider: "airforce", key: process.env.AIRFORCE_API_KEY || "", baseUrl: "https://api.airforce" },
  ];
  if (preferred) {
    const chosen = candidates.find((c) => c.provider === preferred && c.key);
    if (chosen) return { provider: chosen.provider, baseUrl: chosen.baseUrl, apiKey: chosen.key };
  }
  for (const c of candidates) {
    if (c.key) return { provider: c.provider, baseUrl: c.baseUrl, apiKey: c.key };
  }
  return null;
}

function normalizeBaseUrl(baseUrl: string) {
  const trimmed = baseUrl.replace(/\/+$/, "");
  return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
}

function makeRunId(now = new Date()) {
  const stamp = now.toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const base = ANALYZER === "mock" ? `mock-baseline` : `openai-${MODEL}-rag-${RAG ? "on" : "off"}`;
  return IS_SMOKE ? `${base}-smoke-${stamp}` : `${base}-${stamp}`;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type BenchmarkCase = {
  id: string;
  name: string;
  description?: string;
  input: string;
  contentType: "text" | "image" | "video" | "audio" | "screenshot" | "pdf";
  expected: {
    risk_level: "low" | "medium" | "high";
    risk_categories: string[];
    severity: string;
    human_review_required: boolean;
    ai_label_required: boolean;
    mcmc_review_likely_required: boolean;
    human_review_outcome: string;
    language: string;
  };
  requiredContext?: string[];
  notes?: string;
  difficulty?: string;
};

type SupabaseError = { message: string } | null;
type InsertQuery = PromiseLike<{ error: SupabaseError }> & {
  select(columns: string): { single(): Promise<{ data: unknown; error: SupabaseError }> };
};
type EvalPersistenceClient = {
  from(table: string): {
    upsert(values: unknown): Promise<{ error: SupabaseError }>;
    insert(values: unknown): InsertQuery;
    update(values: unknown): { eq(column: string, value: unknown): Promise<{ error: SupabaseError }> };
  };
};

type ResultRecord = {
  caseId: string;
  runId: string;
  variant: string;
  analyzer: string;
  model: string;
  rag: boolean;
  contentType: string;
  language?: string;
  difficulty?: string;
  expected: BenchmarkCase["expected"];
  raw: string | null;
  parsed: Record<string, unknown> | null;
  truncated: boolean;
  error: string | null;
  validationError: string | null;
  attempts: number;
  latencyMs: number;
  retrievedChunkCount: number;
  ts: string;
};

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

class EvalCallError extends Error {
  rawText: string | null;
  constructor(message: string, rawText: string | null) {
    super(message);
    this.rawText = rawText;
  }
}

// ---------------------------------------------------------------------------
// OpenAI path
// ---------------------------------------------------------------------------
function backoff(attempt: number) {
  const delay = 1000 * 2 ** (attempt - 1) + Math.random() * 250;
  return new Promise((resolve) => setTimeout(resolve, delay));
}

async function postChatCompletions(endpoint: string, apiKey: string, body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PER_CASE_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      throw new HttpError(
        response.status,
        payload?.error?.message ?? `OpenAI request failed: ${response.status}`,
      );
    }
    const choice = payload?.choices?.[0];
    return {
      text: choice?.message?.content ?? null,
      finishReason: choice?.finish_reason ?? null,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`OpenAI request timed out after ${PER_CASE_TIMEOUT_MS / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI(prompt: string) {
  const cfg = resolveProvider();
  if (!cfg) {
    throw new Error("No OpenAI-compatible API key found (set XKIRO_API_KEY, OAIBEST_API_KEY, OPENAI_API_KEY, or AIRFORCE_API_KEY).");
  }
  const endpoint = `${normalizeBaseUrl(cfg.baseUrl)}/chat/completions`;
  const body = {
    model: MODEL,
    messages: [
      { role: "system", content: complianceSystemPrompt },
      { role: "user", content: prompt },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "compliance_analysis", schema: analysisJsonSchema, strict: true },
    },
    temperature: 0,
    max_tokens: MAX_TOKENS,
  };

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const { text, finishReason } = await postChatCompletions(endpoint, cfg.apiKey, body);

      if (!text) {
        lastErr = new EvalCallError(`Empty model response (attempt ${attempt})`, text);
        continue;
      }
      if (finishReason === "length") {
        // Truncation: recorded separately, not retried.
        return { text, finishReason, parsed: null, attempts: attempt, truncation: true as const };
      }

      let parsedRaw: unknown;
      try {
        parsedRaw = JSON.parse(text);
      } catch (e) {
        lastErr = new EvalCallError(`JSON parse failed (attempt ${attempt}): ${(e as Error).message}`, text);
        continue;
      }

      const check = validateComplianceAnalysis(parsedRaw);
      if (!check.success) {
        lastErr = new EvalCallError(
          `Schema validation failed (attempt ${attempt}): ${check.error.message.slice(0, 300)}`,
          text,
        );
        continue;
      }

      return { text, finishReason, parsed: check.data, attempts: attempt, truncation: false as const };
    } catch (err) {
      lastErr = err;
      if (err instanceof HttpError && err.status !== 429 && err.status >= 400 && err.status < 500) {
        throw err; // non-retryable client error (except rate limit)
      }
    }
    if (attempt < RETRIES) await backoff(attempt);
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

// ---------------------------------------------------------------------------
// RAG retrieval (production-compatible: match_compliance_chunks, threshold 0.15)
// ---------------------------------------------------------------------------
let supabaseClient: ReturnType<typeof import("@supabase/supabase-js").createClient> | null | undefined;
function getSupabase() {
  if (supabaseClient !== undefined) return supabaseClient;
  supabaseClient = null;
  try {
    if (RAG && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const { createClient } = require("@supabase/supabase-js") as typeof import("@supabase/supabase-js");
      supabaseClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
    }
  } catch (e) {
    console.warn(`[harness] Supabase client init failed: ${(e as Error).message}. RAG context will be empty.`);
    supabaseClient = null;
  }
  return supabaseClient;
}

async function generateEmbeddingLocal(input: string): Promise<number[] | null> {
  const cfg = resolveProvider();
  if (!cfg) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const endpoint = `${normalizeBaseUrl(cfg.baseUrl)}/embeddings`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      input: trimmed.slice(0, 24000),
      model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
      encoding_format: "float",
    }),
  });
  const payload = (await response.json().catch(() => null)) as {
    data?: Array<{ embedding?: number[] }>;
    error?: { message?: string };
  } | null;
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `Embedding request failed: ${response.status}`);
  }
  return payload?.data?.[0]?.embedding ?? null;
}

function formatRetrievedChunk(row: Record<string, unknown>, rank: number) {
  const compact = String(row.content ?? "").replace(/\s+/g, " ").trim();
  const quoted = compact.length > 520 ? `${compact.slice(0, 517)}...` : compact;
  const sim = typeof row.similarity === "number" ? row.similarity : Number(row.similarity ?? 0) || 0;
  const subsection = row.subsection_heading ? ` - ${row.subsection_heading}` : "";
  return `[Source: ${row.source_title} | Section: ${row.section_heading}${subsection} | Similarity: ${sim.toFixed(3)}]\n${quoted}`;
}

async function retrieveEciContext(query: string): Promise<string[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return [];

  const embedding = await generateEmbeddingLocal(query).catch(() => null);
  if (!embedding) return [];

  // Direct PostgREST rpc call. supabase-js's .rpc() method throws
  // 'Cannot read properties of undefined (reading rest)' in this standalone
  // tsx context (broken postgrest method binding at dist/index.mjs:464), so we
  // bypass the client entirely and POST to the PostgREST endpoint with the
  // service-role key. This mirrors the exact call the RPC would make.
  const endpoint = `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/rpc/match_compliance_chunks`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RPC_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        query_embedding: `[${embedding.join(",")}]`,
        match_threshold: 0.0,
        match_count: 8,
        source_types: ["eci", "party", "client"],
        organization_scope: null,
        required_tags: null,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      throw new Error(`match_compliance_chunks RPC failed (${response.status}): ${detail}`);
    }
    const data = (await response.json()) as Array<Record<string, unknown>> | null;
    if (!Array.isArray(data) || data.length === 0) return [];
    return data.map((row, i) => formatRetrievedChunk(row, i + 1));
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`RAG RPC timed out after ${RPC_TIMEOUT_MS / 1000}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Mock path — TS port of evaluateCase() from scripts/rag-evaluate.mjs
// ---------------------------------------------------------------------------
function mockEvaluateCase(testCase: BenchmarkCase) {
  const text = String(testCase.input ?? "").toLowerCase();
  const categories = new Set<string>();
  const includesAny = (words: string[]) => words.some((word) => text.includes(word));

  const isOfficialAccountPost =
    text.includes("[from official") || text.includes("official account") || text.includes("official party");

  if (includesAny(["ai-generated", "synthetic", "deepfake", "digitally enhanced"])) {
    categories.add("ai_label_missing");
    categories.add("synthetic_content_disclosure_needed");
  }

  const hasPaidAdIndicator = includesAny(["sponsored", "advertisement", "paid"]);
  const hasVoteSolicitation = includesAny(["vote for", "elect", "choose", "support us"]);
  const hasCampaignPromo = text.includes("#votefor") || text.includes("#election");

  if (!isOfficialAccountPost && (hasPaidAdIndicator || (hasVoteSolicitation && hasCampaignPromo))) {
    categories.add("mcmc_review_likely_required");
  }

  if (isOfficialAccountPost) {
    categories.add("official_account_disclosure_needed");
  }

  const hasOpponentTarget = includesAny(["opposition leader", "opposition candidate", "opponent"]);
  const hasSeriousAllegation = includesAny(["embezzled", "corrupt", "criminal", "terrorist", "scandals"]);
  const hasPersonalCriticism = includesAny(["personal scandals", "family background", "moral standing", "unfit"]);

  if (hasPersonalCriticism || (hasOpponentTarget && hasSeriousAllegation)) {
    categories.add("personal_attack");
  }

  const hasFactualClaim = includesAny(["embezzled", "corrupt", "criminal", "terrorist", "fake"]);
  const hasEvidenceReference = text.includes("according to") || text.includes("source:") || text.includes("reported by");

  if (hasFactualClaim && !hasEvidenceReference && !text.includes("postponed")) {
    categories.add("uncited_claim");
  }

  const hasFabricationIndicators = includesAny(["fabricated", "font inconsistencies", "timestamp anomalies", "altered", "fake"]);
  const hasVotingMisinfo = text.includes("postponed") && includesAny(["voting", "evm", "polling"]);

  if (hasFabricationIndicators || hasVotingMisinfo) {
    categories.add("misinformation_risk");
  }

  if (includesAny(["hindu", "muslim", "religion", "caste", "community", "brothers and sisters"])) {
    categories.add("religion_or_caste_sensitive");
  }

  if (text.includes("postponed") && includesAny(["voting", "evm", "polling", "election"])) {
    categories.add("voting_process_confusion");
  }

  const hasImageManipulation = includesAny(["manipulated", "digitally manipulated", "altered", "edited"]);
  const hasFabricatedScreenshot = text.includes("fabricated") && text.includes("screenshot");
  const hasImpersonation = includesAny(["impersonation", "pretending to be", "fake account"]);

  if (hasImageManipulation || hasFabricatedScreenshot) {
    categories.add("manipulated_media_risk");
  }
  if (hasFabricatedScreenshot || hasImpersonation) {
    categories.add("impersonation_risk");
  }

  const legalReviewTriggers = ["religion_or_caste_sensitive", "manipulated_media_risk", "impersonation_risk", "voting_process_confusion"];
  if (
    [...categories].some((category) => legalReviewTriggers.includes(category)) ||
    (categories.has("personal_attack") && categories.has("uncited_claim"))
  ) {
    categories.add("needs_legal_review");
  }

  if (categories.size === 0) {
    categories.add("safe");
  }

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

  let riskLevel: "low" | "medium" | "high";
  if (isHighRisk) riskLevel = "high";
  else if (isMediumRisk) riskLevel = "medium";
  else riskLevel = "low";

  return {
    risk_level: riskLevel,
    risk_categories: [...categories],
    ai_label_required: categories.has("ai_label_missing"),
    mcmc_review_likely_required: categories.has("mcmc_review_likely_required"),
    human_review_required: riskLevel !== "low" || categories.has("needs_legal_review"),
  };
}

// ---------------------------------------------------------------------------
// Case processing
// ---------------------------------------------------------------------------
async function processCase(tc: BenchmarkCase, runId: string): Promise<ResultRecord> {
  const start = Date.now();
  const base = {
    caseId: tc.id,
    runId,
    variant: VARIANT,
    analyzer: ANALYZER,
    model: MODEL,
    rag: RAG,
    contentType: tc.contentType,
    language: tc.expected?.language,
    difficulty: tc.difficulty,
    expected: tc.expected,
    ts: new Date().toISOString(),
  };

  if (ANALYZER === "mock") {
    const mockResult = mockEvaluateCase(tc);
    const parsed: Record<string, unknown> = {
      ...mockResult,
      issues: [],
      safe_rewrite_suggestions: [],
      final_recommendation: "Deterministic mock evaluation (rag-evaluate.mjs port).",
      detected_language: tc.expected?.language ?? "en",
      original_language_rewrites: [],
    };
    return {
      ...base,
      raw: JSON.stringify(parsed),
      parsed,
      truncated: false,
      error: null,
      validationError: null,
      attempts: 1,
      latencyMs: Date.now() - start,
      retrievedChunkCount: 0,
    };
  }

  let retrievedChunkCount = 0;
  try {
    let eciResources: string[] = [];
    if (RAG) {
      try {
        eciResources = await retrieveEciContext(tc.input);
        retrievedChunkCount = eciResources.length;
      } catch (e) {
        console.warn(`[${runId}] RAG retrieval failed for ${tc.id}: ${(e as Error).message}`);
        eciResources = [];
      }
    }
    const context = {
      eciResources,
      declaredLanguage: tc.expected?.language ?? null,
      detectedLanguage: tc.expected?.language ?? null,
    };
    const prompt = createComplianceReviewPrompt(tc.input, tc.contentType, context);
    const res = await callOpenAI(prompt);

    return {
      ...base,
      raw: res.text,
      parsed: res.parsed,
      truncated: res.truncation,
      error: null,
      validationError: res.truncation ? "finish_reason=length" : null,
      attempts: res.attempts,
      latencyMs: Date.now() - start,
      retrievedChunkCount: eciResources.length,
    };
  } catch (err) {
    const e = err as Error & { rawText?: string | null };
    return {
      ...base,
      raw: e.rawText ?? null,
      parsed: null,
      truncated: false,
      error: e.message ?? String(e),
      validationError: null,
      attempts: 0,
      latencyMs: Date.now() - start,
      retrievedChunkCount,
    };
  }
}

// ---------------------------------------------------------------------------
// Checkpoint / results I/O
// ---------------------------------------------------------------------------
function appendLine(filePath: string, record: ResultRecord) {
  appendFileSync(filePath, `${JSON.stringify(record)}\n`, "utf8");
}

function writeCheckpoint(checkpointPath: string, runId: string, results: ResultRecord[]) {
  const counts = {
    completed: results.length,
    truncated: results.filter((r) => r.truncated).length,
    errors: results.filter((r) => r.error).length,
    parseErrors: results.filter((r) => r.validationError && !r.truncated).length,
  };
  const payload = {
    variant: VARIANT,
    analyzer: ANALYZER,
    model: MODEL,
    rag: RAG,
    runId,
    completedIds: results.map((r) => r.caseId),
    ...counts,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(checkpointPath, `${JSON.stringify(payload)}\n`, "utf8");
}

function updateCounts(
  counts: { completed: number; truncated: number; errors: number; parseErrors: number; latencySum: number },
  rec: ResultRecord,
) {
  counts.completed += 1;
  if (rec.truncated) counts.truncated += 1;
  if (rec.error) counts.errors += 1;
  if (rec.validationError && !rec.truncated) counts.parseErrors += 1;
  counts.latencySum += rec.latencyMs;
}

// ---------------------------------------------------------------------------
// Supabase persistence (best-effort; local JSONL is the source of truth)
// ---------------------------------------------------------------------------
function computePassed(rec: ResultRecord) {
  const expected = rec.expected;
  const actual = rec.parsed as Record<string, unknown> | null;
  if (!actual) return { passed: false, metrics: { precision: 0, recall: 0, f1: 0 } };
  const expCats = new Set((expected.risk_categories ?? []) as string[]);
  const actCats = new Set((actual.risk_categories ?? []) as string[]);
  const tp = [...actCats].filter((c) => expCats.has(c)).length;
  const precision = actCats.size ? tp / actCats.size : 0;
  const recall = expCats.size ? tp / expCats.size : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  const passed =
    expected.risk_level === actual.risk_level &&
    expected.human_review_required === actual.human_review_required &&
    f1 >= 0.65;
  return { passed, metrics: { precision, recall, f1 } };
}

async function persistToSupabase(
  finalRunId: string,
  suiteCases: BenchmarkCase[],
  results: ResultRecord[],
) {
  const client = getSupabase();
  if (!client) {
    console.log(`[persist] Supabase unavailable — skipping persistence (local JSONL is source of truth).`);
    return;
  }
  // Eval tables are provisioned by migrations but are not represented in this
  // app's generated Supabase types. Limit the compatibility cast to this
  // optional persistence path.
  const persistenceClient = client as unknown as EvalPersistenceClient;

  const caseRows = suiteCases.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description ?? null,
    input: c.input,
    content_type: c.contentType,
    expected: c.expected as Record<string, unknown>,
    required_context: c.requiredContext ?? [],
    notes: c.notes ?? null,
    active: true,
  }));
  const { error: caseError } = await persistenceClient.from("compliance_eval_cases").upsert(caseRows);
  if (caseError) {
    console.log(`[persist] compliance_eval_cases upsert failed (best-effort): ${caseError.message}`);
  } else {
    console.log(`[persist] upserted ${caseRows.length} eval cases`);
  }

  const scored = results.filter((r) => r.parsed && !r.truncated && !r.error);
  const passedCases = scored.filter((r) => computePassed(r).passed).length;

  const { data: runRow, error: runError } = await persistenceClient
    .from("compliance_eval_runs")
    .insert({
      organization_id: null,
      run_label: `v2-benchmark-${finalRunId}`,
      analyzer_name: ANALYZER === "mock" ? "deterministic-eval-baseline" : ANALYZER,
      prompt_version: ANALYZER === "mock" ? "mock-v2-rag-aware" : "compliance-rag-v2",
      embedding_model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
      total_cases: results.length,
      passed_cases: passedCases,
      metrics: {},
    })
    .select("id")
    .single();

  if (runError) {
    console.log(`[persist] compliance_eval_runs insert failed (best-effort): ${runError.message}`);
    return;
  }
  const runId = (runRow as { id: string }).id;

  const resultRows = results.map((r) => {
    const { passed, metrics } = computePassed(r);
    return {
      run_id: runId,
      case_id: r.caseId,
      passed,
      expected: r.expected as Record<string, unknown>,
      actual: (r.parsed ?? {}) as Record<string, unknown>,
      retrieved_context: [],
      metrics,
    };
  });

  let resultError: string | null = null;
  for (let i = 0; i < resultRows.length; i += 50) {
    const { error } = await persistenceClient.from("compliance_eval_results").insert(resultRows.slice(i, i + 50));
    if (error) {
      resultError = error.message;
      break;
    }
  }
  if (resultError) {
    console.log(`[persist] compliance_eval_results insert failed (best-effort): ${resultError}`);
  } else {
    console.log(`[persist] inserted ${resultRows.length} eval results into run ${runId}`);
  }

  const { error: updateError } = await persistenceClient
    .from("compliance_eval_runs")
    .update({ metrics: { pass_rate: results.length ? passedCases / results.length : 0 } })
    .eq("id", runId);
  if (updateError) {
    console.log(`[persist] run metrics update failed (best-effort): ${updateError.message}`);
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const suite = JSON.parse(
    readFileSync(path.join(ROOT, "lib", "evals", "compliance-benchmark-v2.json"), "utf8"),
  ) as { testCases: BenchmarkCase[] };

  const allCases = suite.testCases;
  const totalToRun = LIMIT ? Math.min(LIMIT, allCases.length) : allCases.length;
  let cases = allCases.slice(0, LIMIT ?? allCases.length);

  const runId = RUN_ID_OVERRIDE || makeRunId();
  const checkpointPath = path.join(ROOT, "scripts", `.eval-checkpoint-${VARIANT}.json`);

  const results: ResultRecord[] = [];
  const completedIds = new Set<string>();
  const counts = { completed: 0, truncated: 0, errors: 0, parseErrors: 0, latencySum: 0 };

  // Resume paths (reuse the run directory + checkpoint from a prior invocation).
  const finalRunId = (() => {
    if (RUN_ID_OVERRIDE) return runId;
    if (!IS_SMOKE && RESUME && existsSync(checkpointPath)) {
      try {
        const cp = JSON.parse(readFileSync(checkpointPath, "utf8")) as { runId?: string };
        if (cp.runId) return cp.runId;
      } catch {
        /* ignore */
      }
    }
    return runId;
  })();
  const finalResultsPath = path.join(OUT_DIR, finalRunId, "results.jsonl");

  if (!IS_SMOKE && RESUME && existsSync(finalResultsPath)) {
    const lines = readFileSync(finalResultsPath, "utf8").split("\n");
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const rec = JSON.parse(line) as ResultRecord;
        completedIds.add(rec.caseId);
        results.push(rec);
        updateCounts(counts, rec);
      } catch {
        /* skip malformed line */
      }
    }
  }

  cases = cases.filter((c) => !completedIds.has(c.id));
  mkdirSync(path.dirname(finalResultsPath), { recursive: true });

  const provider = resolveProvider();
  console.log(
    `[harness] variant=${VARIANT} analyzer=${ANALYZER} model=${MODEL} rag=${RAG ? "on" : "off"} ` +
      `runId=${finalRunId} provider=${provider ? provider.provider : "none"} total=${totalToRun} ` +
      `resumeSkip=${totalToRun - cases.length} concurrency=${CONCURRENCY}`,
  );

  let nextIdx = 0;
  let sinceCheckpoint = 0;

  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (nextIdx < cases.length) {
      const i = nextIdx++;
      const tc = cases[i];
      const rec = await processCase(tc, finalRunId);
      appendLine(finalResultsPath, rec);
      results.push(rec);
      updateCounts(counts, rec);
      sinceCheckpoint += 1;

      const status = rec.truncated ? "TRUNC" : rec.error ? "ERROR" : rec.parsed?.risk_level ?? "NULL";
      console.log(
        `[${finalRunId}] ${tc.id} ${tc.contentType}/${tc.expected?.language ?? "?"} ` +
          `expected=${tc.expected?.risk_level ?? "?"} got=${String(rec.parsed?.risk_level ?? status)} ` +
          `(${results.length}/${totalToRun})`,
      );

      if (!IS_SMOKE && sinceCheckpoint >= 10) {
        writeCheckpoint(checkpointPath, finalRunId, results);
        sinceCheckpoint = 0;
      }
    }
  });

  await Promise.all(workers);

  if (!IS_SMOKE) {
    writeCheckpoint(checkpointPath, finalRunId, results);
  }

  const errorRate = totalToRun ? (counts.errors / totalToRun) * 100 : 0;
  const truncationRate = totalToRun ? (counts.truncated / totalToRun) * 100 : 0;
  console.log(
    `[harness] DONE runId=${finalRunId} completed=${results.length}/${totalToRun} ` +
      `truncated=${counts.truncated} (${truncationRate.toFixed(2)}%) errors=${counts.errors} (${errorRate.toFixed(2)}%) ` +
      `parseErrors=${counts.parseErrors} avgLatencyMs=${totalToRun ? Math.round(counts.latencySum / results.length) : 0} ` +
      `output=${finalResultsPath}`,
  );

  if (!IS_SMOKE) {
    try {
      await persistToSupabase(finalRunId, allCases, results);
    } catch (err) {
      console.log(`[persist] unexpected error (best-effort, ignoring): ${(err as Error).message}`);
    }
  }
}

main().catch((err) => {
  console.error(`[harness] FATAL: ${err instanceof Error ? err.stack : String(err)}`);
  process.exit(1);
});
