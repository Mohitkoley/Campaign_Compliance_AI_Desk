# Compliance Benchmark Expansion & Multi-Analyzer Evaluation

## Goal
Expand the compliance benchmark from 15 cases to a **stratified, multilingual, anonymized test set of 200 cases** (risk-balanced, 60% non-English), label each case with expected risk categories, severity, and human-review outcome, then **measure precision/recall/F1, false negatives, and category confusion** for each analyzer/prompt/model version (mock, gpt-4o-mini, gpt-4.1-mini, gpt-4o, gpt-4.1) and produce a scored comparison report.

## Research Summary
- **Verified live**: `OPENAI_API_KEY` works against `https://api.openai.com/v1` (HTTP 200). Model IDs confirmed present: `gpt-4o-mini` (current default `OPENAI_ANALYSIS_MODEL`), `gpt-4o`, `gpt-4.1-mini`, `gpt-4.1` (+ dated slugs). Structured outputs via `response_format: {type:"json_schema", json_schema:{...}, strict:true}` is already the analyzer's native call path.
- **Credential availability (values never printed)**: `OPENAI_API_KEY` (env.development.local / .env.production.local), `OAIBEST_API_KEY`, `AIRFORCE_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `GEMINI_API_KEY` all set. `tsx` v4.21.0 available. Node v24. Git working tree clean.
- **Analyzers in code**: `src/lib/ai/analyzer.ts` (RAG-aware OpenAI path, prompt version `compliance-rag-v2`, fallback `mock-v2-rag-aware`), `src/lib/ai/mock.ts` (deterministic keyword analyzer). Prompts: `complianceSystemPrompt` + `createComplianceReviewPrompt` in `src/lib/ai/prompts.ts`.
- **Taxonomy** (14 categories in `approvedRiskCategories`): safe, ai_label_missing, synthetic_content_disclosure_needed, mcmc_review_likely_required, misinformation_risk, manipulated_media_risk, personal_attack, hate_or_abuse_risk, religion_or_caste_sensitive, uncited_claim, official_account_disclosure_needed, voting_process_confusion, impersonation_risk, needs_legal_review. Risk levels: low/medium/high. `human_review_required` + `ai_label_required` + `mcmc_review_likely_required` booleans.
- **Eval tables exist**: `compliance_eval_cases` (id text PK, name, description, input, content_type check in text/image/pdf/audio/video/screenshot, expected jsonb, required_context text[], notes, active), `compliance_eval_runs` (analyzer_name, prompt_version, embedding_model, total_cases, passed_cases, metrics jsonb), `compliance_eval_results` (run_id, case_id, passed, expected, actual, retrieved_context, metrics jsonb, unique(run_id, case_id)).
- **Existing 15-case suite** (`lib/evals/compliance-test-cases.json`) covers: safe promise, unsupported claim, AI label missing (image/video), personal attack, religion/caste, misleading voting date, MCMC ad, official account, manipulated image, fake quote screenshot, manifesto w/ source, slogan, event announcement, defamatory claim. Prior eval reached 15/15 via `scripts/rag-evaluate.mjs` (deterministic keyword evaluator — NOT an LLM analyzer; that script evaluated the deterministic baseline only).
- **Languages**: `supportedLanguages` includes en, hi, mr, ta, te, bn, kn, ml, gu, pa, or, as, ur. Prompts already instruct original-language review + original_language_rewrites.

## Approach
1. **Build a 200-case stratified benchmark** (`lib/evals/compliance-benchmark-v2.json`) with joint-quota selection across: risk level (~35% high / ~35% medium / ~30% low), risk category (≥8 cases per actionable category, ≤30 per category cap), language (≥60% non-English across hi/mr/ta/te/bn, ~35% English), content type (text 60%, image 20%, video 10%, audio/screenshot/pdf 10%), difficulty (easy/medium/hard ~30/50/20), human-review outcome (~45% human_review_required). Cases are **anonymized** (fictional candidates/parties/constituencies — never real politician names) and multilingual (Hindi, Marathi, Tamil, Telugu, Bengali, plus English), each with `expected.risk_level`, `expected.risk_categories[]`, `expected.human_review_required`, `expected.ai_label_required`, `expected.mcmc_review_likely_required`, `expected.severity` per issue, `expected.language`, `expected.human_review_outcome` (approve / reject / legal_review / revision), `difficulty`, `notes` (rationale). Preserve existing TC-001..TC-015 as the first 15 cases (IDs `TC-016`+ for new ones) so prior continuity is kept.
2. **Deterministic sanity oracle**: small script that asserts every case's labels are internally consistent (e.g., risk_level=high ⇒ human_review_required=true; risk_level=low ⇒ categories contain safe; no case has both safe and an actionable category; language matches a supported code; content_type valid; no PII/real-name tokens). This is the dataset QA gate.
3. **Harness** (`scripts/eval-benchmark-v2.ts`, tsx): loads the benchmark, invokes each analyzer variant per case with retry+backoff, logs raw + parsed output, records truncation/failure rates separately. Checkpointing to `scripts/.eval-checkpoint.json` every N cases. Outputs per-case JSON lines under `eval-output/` keyed by run.
4. **Scoring** (`scripts/eval-score-v2.ts` or scoring functions in the same harness): per-run (analyzer/model) compute **risk-level accuracy**, **human-review accuracy**, **precision/recall/F1 per category** (macro + micro), **overall F1**, **false-negative list** (which expected categories each case missed), **category confusion matrix** (14×14: expected vs predicted — dominant off-diagonal pairs), per-language breakdown, per-difficulty breakdown, CIs (Wilson) per metric, McNemar test between top-2 variants.
5. **Run matrix** (each = one `compliance_eval_runs` row; results persisted to Supabase when reachable, and always to local JSON):
   - `mock-v2-rag-aware` (deterministic baseline, existing `rag-evaluate.mjs` logic reused via tsx port)
   - `compliance-rag-v2` × `gpt-4o-mini` (current default)
   - `compliance-rag-v2` × `gpt-4.1-mini`
   - `compliance-rag-v2` × `gpt-4o`
   - `compliance-rag-v2` × `gpt-4.1`
   - Optional: no-RAG ablation (same prompt, empty retrieved context) × `gpt-4o-mini` to quantify RAG contribution — only if budget allows.
   Each LLM run: temperature 0, max_tokens ~1400, `response_format` strict json_schema, retry ×3 with backoff, per-case timeout 60s.
6. **Reports**: `docs/BENCHMARK_V2_REPORT.md` — methodology, dataset composition table, per-analyzer metrics table, category confusion matrices, false-negative case digests (top patterns), per-language/difficulty breakdowns, statistical significance, recommendations (best analyzer/config, prompt fixes, category taxonomy improvements). Also generate CSV artifact `eval-output/metrics-summary.csv`.

## Subtasks
1. **Dataset authoring** — create `lib/evals/compliance-benchmark-v2.json` (200 cases, stratified, multilingual, anonymized, TC-001..TC-015 preserved + TC-016..TC-200 new). Expected output: JSON file with `testSuite` metadata + `testCases[]` incl. expected labels, severity, human_review_outcome, difficulty, language, notes. (verify: JSON parses; `jq` counts = 200; schema-conformant fields present on every case)
2. **Dataset QA gate** — `scripts/eval-benchmark-qa.mjs` (plain node) validating internal consistency + stratification + anonymization (no real political names/PII). Expected output: `scripts/benchmark-qa-report.txt` + exit 0. (verify: script runs clean; report shows stratum counts vs targets ±small tolerance; failure aborts before harness)
3. **Harness** — `scripts/eval-benchmark-v2.ts` (tsx) that: loads benchmark, runs one analyzer/model per invocation (env: ANALYZER=mock|openai, MODEL=gpt-4o-mini|gpt-4.1-mini|gpt-4o|gpt-4.1, RAG=on|off), strict json_schema output, retry/backoff, per-case timeout, checkpoint resume, writes per-case JSONL + raw outputs. Expected output: `eval-output/<run-id>/*.jsonl`. (verify: smoke test on 3 cases per variant runs end-to-end and writes files)
4. **Scoring module** — `scripts/eval-score-v2.ts` computing precision/recall/F1 per category (and macro/micro), risk-level accuracy, human-review accuracy, FN list, 14×14 confusion matrix, per-language & per-difficulty breakdowns, Wilson CIs, McNemar between variants. Expected output: `eval-output/metrics-<run>.json` + `metrics-summary.csv`. (verify: unit check on a hand-built 3-case fixture gives known numbers)
5. **Full runs** — execute the run matrix (mock + 4 OpenAI models; +RAG for OpenAI; RAG off for mock). Expected output: per-run metrics JSON + CSV + Supabase `compliance_eval_runs`/`compliance_eval_results` rows when reachable. (verify: all runs complete; truncation/error rates <5%; checkpoint resumes if interrupted)
6. **Report + recommendations** — `docs/BENCHMARK_V2_REPORT.md` + summary CSV. Expected output: report with dataset composition, per-analyzer metrics, confusion matrices, FN digests, language/difficulty breakdowns, CIs, significance, recommendations. (verify: every metric in report has a value + CI; no empty sections)

## Deliverables
| File Path | Description |
|-----------|-------------|
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/lib/evals/compliance-benchmark-v2.json | 200-case stratified multilingual benchmark (v2) |
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/scripts/eval-benchmark-qa.mjs | Dataset QA gate (consistency + stratification + anonymization) |
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/scripts/eval-benchmark-v2.ts | Evaluation harness (runs any analyzer/model variant) |
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/scripts/eval-score-v2.ts | Scoring: P/R/F1, FN, confusion matrix, CIs, McNemar |
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/eval-output/metrics-summary.csv | All per-analyzer metric summaries |
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/eval-output/<run-id>/*.jsonl | Raw per-case predictions + raw LLM outputs (checkpointed) |
| /Users/mohitkoley/freeln/compilance/Campaign_Compliance_AI_Desk/docs/BENCHMARK_V2_REPORT.md | Full evaluation report + recommendations |

## Evaluation Criteria
- Benchmark: 200 cases total; ≥60% non-English; per-category quotas ≥8/≤30 (actionable categories); risk mix ≈ high 70 / medium 70 / low 60 (±5); 0 cases with real political names/PII (QA gate passes).
- Harness: all 5 run-matrix variants complete; checkpoint resume works; truncation/error rate <5% per run; strict schema parse success ≥95%.
- Metrics: per-run risk-level accuracy, human-review accuracy, macro-F1, per-category P/R/F1, FN counts by category, confusion matrix, per-language & per-difficulty F1, Wilson CIs, McNemar between top-2 — all present in report.
- Report: recommendations for best analyzer/model config + concrete prompt/taxonomy fixes derived from FN/confusion patterns.

## Notes
- **Never print or log API keys.** Scripts load env via `scripts/env-loader.mjs` (existing) or dotenv-style; use `tsx` for TS, plain `node` for .mjs scripts.
- Credentials exist for OpenAI (primary), OAIBEST, AIRFORCE, Supabase, Gemini. OpenAI is the verified-live path for this benchmark; other providers only if needed.
- Supabase persistence is best-effort: RLS may block anonymous inserts — harness must not fail if Supabase write fails (log and continue; local JSONL is source of truth).
- Budget guardrails: 200 cases × 5 variants ≈ 1000 LLM calls; each ~1.2k in / ~0.3k out tokens → ~1.5M tokens worst case, well within limits; gpt-4o/gpt-4.1 runs cost more — cap gpt-4o/gpt-4.1 to the same 200 but monitor; can fall back to 150-case subset for the two expensive models if cost is a concern.
- Mock analyzer must be ported from `rag-evaluate.mjs` keyword logic (it is the deterministic baseline) — do NOT call it "mock-v2-rag-aware" falsely; that's its existing prompt_version label in code, keep the same label for continuity.
- Include human_review_outcome (approve/reject/legal_review/revision) in expected labels and evaluate it (accuracy) — it's a requested dimension.
- Existing 15 cases must remain byte-identical in the v2 file (they anchor prior eval continuity).
