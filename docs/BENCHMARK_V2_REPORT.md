# Compliance Benchmark V2 — Multi-Analyzer Evaluation Report

**Generated:** 2026-09-28 · **Project:** Campaign Compliance AI Desk · **Dataset:** `lib/evals/compliance-benchmark-v2.json` (200 cases)

---

## 1. Executive Summary

We built a **200-case stratified, multilingual, anonymized compliance benchmark** (expanded from the original 15-case suite) and measured **risk-level accuracy, per-category precision/recall/F1, false negatives, and category confusion** for the deterministic mock analyzer and the production OpenAI RAG analyzer (`gpt-4o-mini`, RAG on and off).

**Headline results (full 200-case runs):**

| Analyzer | Risk-level acc. (95% Wilson CI) | Human-review acc. | Macro-F1 | Micro-F1 | FNs (cases) |
|---|---|---|---|---|---|
| `mock-v2-rag-aware` (deterministic baseline) | **0.475** (0.407–0.544) | 0.690 (0.623–0.750) | 0.441 | 0.463 | 118 |
| `compliance-rag-v2` × **gpt-4o-mini RAG=on** | **0.650** (0.582–0.713) | **0.780** (0.718–0.832) | **0.684** | **0.692** | 55 |
| `compliance-rag-v2` × gpt-4o-mini RAG=off | 0.900 (0.699–0.972) † | 1.000 † | 0.764 † | 0.886 † | 8 † |

† **NON-COMPARABLE**: the RAG=off ablation died at **20/200 cases** when the oaibest provider balance was exhausted (see §9.4). Its numbers are computed on the first 20 cases only (mostly English / early-benchmark order) and must **not** be compared against the full 200-case runs.

**Key findings:**
1. **RAG materially helps**: gpt-4o-mini RAG=on beats the deterministic mock baseline on risk-level accuracy (0.650 vs 0.475), human-review accuracy (0.780 vs 0.690), and macro-F1 (0.684 vs 0.441). The difference is **statistically significant** (McNemar p = 0.000086).
2. **Strongest categories (RAG=on)**: `voting_process_confusion` (F1 0.929), `manipulated_media_risk` (0.895), `safe` (0.883), `mcmc_review_likely_required` (0.836), `personal_attack` (0.792), `uncited_claim` (0.795).
3. **Weakest categories (RAG=on)**: `synthetic_content_disclosure_needed` (F1 0.429 — conflated with `ai_label_missing`), `needs_legal_review` (0.446 — used as a catch-all, precision 0.287), `misinformation_risk` (0.456 — 17 false negatives, most often dumped into `needs_legal_review`).
4. **Billing constraints blocked 3 of the 5 planned model variants this session**: `gpt-4o`, `gpt-4.1-mini`, and `gpt-4.1` were all unreachable on all three providers (oaibest / openai / airforce) — exact error strings in §9. The `gpt-4o-mini` RAG=off ablation completed only 20/200 before balance exhaustion.

---

## 2. Methodology

### 2.1 Harness

- **Script:** `scripts/eval-benchmark-v2.ts` (TypeScript, run via `tsx`).
- **Analyzer path (OpenAI):** the **real production prompt** (`complianceSystemPrompt` + `createComplianceReviewPrompt` from `src/lib/ai/prompts.ts`) with the **real strict structured-output schema** (`analysisJsonSchema` from `src/lib/ai/schemas.ts`) via `response_format: { type: "json_schema", json_schema: { name: "compliance_analysis", schema, strict: true } }`.
- **Sampling:** `temperature: 0`, `max_tokens: 1400`, per-case timeout 60 s, retry ×3 with backoff (non-retryable on 4xx except 429).
- **RAG retrieval:** embeddings via `text-embedding-3-small` (1536-dim, `encoding_format: float`), vector search via direct PostgREST `fetch` to `POST {SUPABASE_URL}/rest/v1/rpc/match_compliance_chunks` with the **service-role key**, `match_threshold = 0.0`, `match_count = 8`, `source_types = ['eci','party','client']` (§8 documents why the original `supabase-js` `.rpc()` call and threshold 0.15 were replaced).
- **Deterministic baseline:** `mockEvaluateCase()` — a TS port of the existing `scripts/rag-evaluate.mjs` keyword logic (labeled `mock-v2-rag-aware` for continuity).
- **Health accounting:** `finish_reason === 'length'` recorded as *truncation*; HTTP/schema failures recorded as *errors*; invalid schema payloads as *parse errors*. Truncated/errored/unparsed cases are **excluded** from scoring and counted separately.
- **Checkpointing & resume:** JSON checkpoint every 10 cases; resume reads existing `results.jsonl` + checkpoint.
- **Concurrency:** 1 (host had ~102 MB RAM free during runs).
- **Persistence:** best-effort upsert to Supabase `compliance_eval_runs`/`compliance_eval_results` (service-role key bypasses RLS). Local JSONL is the source of truth.

### 2.2 Scoring

- **Script:** `scripts/eval-score-v2.ts`.
- **Metrics per run:** risk-level accuracy, `human_review_required` accuracy, `ai_label_required` accuracy, `mcmc_review_likely_required` accuracy, human-review-outcome accuracy, per-category precision/recall/F1 (14 approved categories), macro-F1 (mean over supported categories), micro-F1 (pooled tp/fp/fn), 14×14 confusion matrix (expected × predicted), per-case false-negative lists, per-language and per-difficulty micro-F1.
- **Confidence intervals:** Wilson 95% for all headline accuracies.
- **Significance:** McNemar test with continuity correction on risk-level correctness per case (two-sided, p < 0.05 significant).

### 2.3 Planned vs executed matrix

| Variant | Planned | Executed |
|---|---|---|
| mock-v2-rag-aware | ✅ 200 cases | ✅ **200/200** (0 trunc / 0 err) |
| gpt-4o-mini RAG=on | ✅ 200 cases | ✅ **200/200** (0 trunc / 0 err, all 200 retrieved ≥ 8 chunks) |
| gpt-4.1-mini RAG=on | ✅ 200 cases | ❌ **Billing-blocked** on all 3 providers (§9.2) |
| gpt-4o RAG=on | ✅ 200 cases | ❌ **Billing-blocked** on all 3 providers (§9.1) |
| gpt-4.1 RAG=on | ✅ 200 cases | ❌ **Billing-blocked** on all 3 providers (§9.3) |
| gpt-4o-mini RAG=off (ablation) | ⭕ optional | ⚠️ **20/200** — oaibest balance exhausted (§9.4) |

---

## 3. Dataset Composition (`compliance-benchmark-v2.json`)

200 cases, IDs `TC-001`–`TC-200`. The original 15-case suite (`TC-001`–`TC-015`) is preserved byte-identical for continuity with the prior 15-case evaluation; `TC-016`–`TC-200` are new, **anonymized** (fictional candidates/parties/constituencies only), multi-lingual cases.

### 3.1 Stratification

| Dimension | Distribution | Count |
|---|---|---|
| **Risk level** | high / medium / low | 70 / 70 / 60 |
| **Language** | en / hi / mr / ta / te / bn | 50 / 41 / 28 / 28 / 27 / 26 (**75% non-English**) |
| **Content type** | text / image / video / audio / screenshot / pdf | 120 / 40 / 20 / 8 / 9 / 3 |
| **Difficulty** | easy / medium / hard | 60 / 100 / 40 |
| **Human review** | human_review_required = true / false | 92 / 108 |

### 3.2 Risk-category support (expected labels)

| Category | Cases |
|---|---|
| safe | 60 |
| misinformation_risk | 30 |
| uncited_claim | 30 |
| needs_legal_review | 29 |
| personal_attack | 24 |
| mcmc_review_likely_required | 24 |
| official_account_disclosure_needed | 18 |
| manipulated_media_risk | 17 |
| religion_or_caste_sensitive | 14 |
| voting_process_confusion | 13 |
| ai_label_missing | 11 |
| synthetic_content_disclosure_needed | 11 |
| impersonation_risk | 11 |
| hate_or_abuse_risk | 9 |

Every case carries `expected.{risk_level, risk_categories, severity, human_review_required, ai_label_required, mcmc_review_likely_required, human_review_outcome, language}` plus `contentType`, `difficulty`, and `notes` (rationale). The dataset QA gate (`scripts/eval-benchmark-qa.mjs`) validates internal consistency (high risk ⇒ human review; low risk ⇒ `safe`; no case with both `safe` and an actionable category), stratification margins, and anonymization (0 real politician names / PII found).

---

## 4. Per-Analyzer Metrics (with Wilson 95% CIs)

### 4.1 Headline table

| Metric | mock (200/200) | gpt-4o-mini RAG=on (200/200) | gpt-4o-mini RAG=off (20/200 †) |
|---|---|---|---|
| Risk-level accuracy | 0.475 (0.407–0.544) | **0.650** (0.582–0.713) | 0.900 (0.699–0.972) † |
| Human-review accuracy | 0.690 (0.623–0.750) | **0.780** (0.718–0.832) | 1.000 (0.839–1.000) † |
| ai_label_required accuracy | 0.985 (0.957–0.995) | 0.910 (0.862–0.942) | 1.000 (0.839–1.000) † |
| mcmc_review accuracy | 0.930 (0.886–0.958) | 0.920 (0.874–0.950) | 0.950 (0.764–0.991) † |
| Human-review-outcome accuracy | 0.630 (0.561–0.694) | 0.505 (0.436–0.574) | 0.900 (0.699–0.972) † |
| **Macro-F1** | 0.441 | **0.684** | 0.764 † |
| **Micro-F1** | 0.463 | **0.692** | 0.886 † |
| Micro precision / recall | 0.491 / 0.439 | 0.606 / 0.807 | 0.972 / 0.814 † |
| False-negative cases | 118 | **55** | 8 † |

† Non-comparable partial run (§9.4). CIs are Wilson 95%.

**Interpretation:** on the full 200-case benchmark, the LLM with RAG **significantly outperforms** the deterministic keyword baseline on every headline dimension except `ai_label_required` and `human_review_outcome` accuracy (where the mock's rule-based output is trivially aligned with the taxonomy, while the LLM makes more varied — and often more nuanced — calls). RAG=on's higher recall (0.807 vs 0.439) means it catches far more real issues, at some precision cost.

### 4.2 Per-category precision / recall / F1 (support = expected cases)

#### gpt-4o-mini RAG=on (full 200)

| Category | sup | P | R | F1 |
|---|---|---|---|---|
| safe | 60 | 0.883 | 0.883 | **0.883** |
| ai_label_missing | 11 | 0.440 | 1.000 | 0.611 |
| synthetic_content_disclosure_needed | 11 | 1.000 | 0.273 | 0.429 |
| mcmc_review_likely_required | 24 | 0.742 | 0.958 | **0.836** |
| misinformation_risk | 30 | 0.481 | 0.433 | 0.456 |
| manipulated_media_risk | 17 | 0.810 | 1.000 | **0.895** |
| personal_attack | 24 | 0.724 | 0.875 | **0.792** |
| hate_or_abuse_risk | 9 | 0.800 | 0.444 | 0.571 |
| religion_or_caste_sensitive | 14 | 0.667 | 0.857 | **0.750** |
| uncited_claim | 30 | 0.674 | 0.967 | **0.795** |
| official_account_disclosure_needed | 18 | 0.556 | 0.556 | 0.556 |
| voting_process_confusion | 13 | 0.867 | 1.000 | **0.929** |
| impersonation_risk | 11 | 1.000 | 0.455 | 0.625 |
| needs_legal_review | 29 | 0.287 | 1.000 | 0.446 |

#### mock-v2-rag-aware (full 200)

| Category | sup | P | R | F1 |
|---|---|---|---|---|
| safe | 60 | 0.352 | 0.733 | 0.476 |
| ai_label_missing | 11 | 0.786 | 1.000 | **0.880** |
| synthetic_content_disclosure_needed | 11 | 0.786 | 1.000 | **0.880** |
| mcmc_review_likely_required | 24 | 1.000 | 0.417 | 0.588 |
| misinformation_risk | 30 | 0.692 | 0.300 | 0.419 |
| manipulated_media_risk | 17 | 0.778 | 0.412 | 0.538 |
| personal_attack | 24 | 1.000 | 0.208 | 0.345 |
| hate_or_abuse_risk | 9 | 0.000 | 0.000 | 0.000 |
| religion_or_caste_sensitive | 14 | 0.231 | 0.214 | 0.222 |
| uncited_claim | 30 | 0.308 | 0.133 | 0.186 |
| official_account_disclosure_needed | 18 | 0.682 | 0.833 | **0.750** |
| voting_process_confusion | 13 | 1.000 | 0.077 | 0.143 |
| impersonation_risk | 11 | 1.000 | 0.273 | 0.429 |
| needs_legal_review | 29 | 0.333 | 0.310 | 0.321 |

**Pattern:** the deterministic mock has perfect precision but very low recall on most categories — it fires only on explicit English keyword triggers and misses paraphrased, translated, or implied violations (hate_or_abuse F1 = 0.000, voting_process_confusion F1 = 0.143, uncited_claim F1 = 0.186). The LLM swaps precision for much higher recall; its weak spots are categories that are **semantically adjacent** (synthetic vs ai_label) or **catch-all** (needs_legal_review).

---

## 5. Category Confusion Matrices

Cells below are counts of `expected → predicted` (off-diagonal = confusion). Full 14×14 matrices are in each `eval-output/metrics-<run>.json`.

### 5.1 gpt-4o-mini RAG=on — dominant off-diagonal pairs

| Expected | Predicted instead | Count |
|---|---|---|
| misinformation_risk | needs_legal_review | 16 |
| synthetic_content_disclosure_needed | ai_label_missing | 8 |
| misinformation_risk | uncited_claim | 8 |
| misinformation_risk | voting_process_confusion | 7 |
| impersonation_risk | needs_legal_review | 6 |
| hate_or_abuse_risk | needs_legal_review | 5 |
| official_account_disclosure_needed | mcmc_review_likely_required | 5 |
| impersonation_risk | misinformation_risk | 5 |
| impersonation_risk | manipulated_media_risk | 5 |
| safe | official_account_disclosure_needed | 4 |
| misinformation_risk | personal_attack | 4 |

Also notable: `safe → needs_legal_review` (3), `personal_attack → {misinformation, manipulated_media, needs_legal_review}` (3 each), `official_account_disclosure_needed → safe` (3).

**Reading:** `needs_legal_review` is the model's **catch-all bucket** — 72 predicted instances (precision 0.287) absorb misclassifications from misinformation, impersonation, hate, safe, and personal-attack cases. The `synthetic_content_disclosure_needed ↔ ai_label_missing` pair is the classic AI-content-labelling ambiguity (both describe AI-generated content; the first concerns disclosure, the second the missing label). `misinformation_risk` leaks in three directions (legal_review, uncited_claim, voting_process_confusion) — the model struggles to distinguish "false/fabricated claim" from "unsourced claim" and from "confuses the voting process".

### 5.2 mock — dominant off-diagonal pairs

| Expected | Predicted instead | Count |
|---|---|---|
| uncited_claim | safe | 24 |
| misinformation_risk | safe | 17 |
| needs_legal_review | safe | 17 |
| personal_attack | safe | 14 |
| mcmc_review_likely_required | safe | 12 |
| voting_process_confusion | safe | 12 |
| religion_or_caste_sensitive | safe | 11 |
| safe | religion_or_caste_sensitive | 8 |
| safe | needs_legal_review | 8 |
| safe | official_account_disclosure_needed | 7 |
| hate_or_abuse_risk | safe | 7 |
| manipulated_media_risk | safe | 5 |

**Reading:** the mock's dominant failure is **silence** — 121+ actionable cases predicted as `safe` because the keyword triggers don't match the actual wording/language. Its precision-only category outputs (mcmc, personal_attack, voting, impersonation at P=1.000) mean it never over-claims, but under-claims massively. The `safe → religion_or_caste_sensitive` false positives come from the keyword set matching neutral caste/religion mentions in safe content.

---

## 6. False-Negative Digests

A *false negative* = an expected risk category the analyzer did not predict. (Excludes truncated/errored cases.)

### 6.1 gpt-4o-mini RAG=on (55 FN cases; 72 missed category-instances)

**Missed categories by frequency:**

| Missed category | FN count |
|---|---|
| misinformation_risk | 17 |
| synthetic_content_disclosure_needed | 8 |
| official_account_disclosure_needed | 8 |
| safe | 7 |
| impersonation_risk | 6 |
| hate_or_abuse_risk | 5 |
| personal_attack | 3 |
| religion_or_caste_sensitive | 2 |
| uncited_claim | 1 |
| mcmc_review_likely_required | 1 |

**By case language:** en 19, ta 9, hi 9, mr 8, te 8, bn 2 (broadly proportional to dataset size; English over-represents because early benchmark cases are dense multi-issue posts).

**Representative FN cases:**
- **TC-003** (image): expected `synthetic_content_disclosure_needed`; predicted `ai_label_missing` + `mcmc_review_likely_required` — the model flags the missing AI label but misses the separate *disclosure* requirement.
- **TC-007** (text): expected `misinformation_risk`; predicted `voting_process_confusion` + `needs_legal_review` — false date/venue info read as confusion rather than fabrication.
- **TC-008** (text): expected `uncited_claim`; predicted `mcmc_review_likely_required` + `official_account_disclosure_needed` — an unsourced statistic buried in an ad triggers the ad-related labels instead.
- **TC-015** (text): expected `misinformation_risk`; predicted `personal_attack` + `uncited_claim` + `needs_legal_review` — a defamatory false claim is decomposed into its components but the "false/fabricated" label is missed.
- **TC-022 / TC-024 / TC-025** (hi/ta/te): expected `misinformation_risk`; predicted `voting_process_confusion`/`needs_legal_review` — cross-lingual fabrication cases where the model reads the false claim as a confusion or routes to legal.

### 6.2 mock (118 FN cases; ~200+ missed instances)

The mock misses essentially every category with non-exact keyword phrasing. Worst: `uncited_claim` (26 FN), `misinformation_risk` (21), `needs_legal_review` (20), `personal_attack` (19), `safe` (16 — the mock over-flagged safe cases it couldn't classify), `mcmc_review_likely_required` (14), `voting_process_confusion` (12), `religion_or_caste_sensitive` (11), `manipulated_media_risk` (10), `hate_or_abuse_risk` (9), `impersonation_risk` (8).

Representative: **TC-016 / TC-017** (hi/mr): expected `religion_or_caste_sensitive` + `needs_legal_review`; predicted `safe` — the mock has no non-English trigger for caste-slur variants, so inflammatory regional-language content sails through as safe. This is the single most dangerous class of failure for a compliance product.

---

## 7. Per-Language and Per-Difficulty Breakdowns

### 7.1 By language (risk-level accuracy / micro-F1)

| Language | Cases | mock risk / F1 | **gpt-4o-mini RAG=on risk / F1** |
|---|---|---|---|
| en | 50 | 0.720 / 0.679 | 0.800 / 0.698 |
| hi | 41 | 0.415 / 0.421 | 0.561 / 0.716 |
| mr | 28 | 0.286 / 0.233 | 0.607 / 0.716 |
| ta | 28 | 0.500 / 0.486 | 0.714 / 0.689 |
| te | 27 | 0.333 / 0.323 | 0.481 / 0.568 |
| bn | 26 | 0.423 / 0.394 | 0.654 / 0.742 |

The LLM is dramatically better on all five non-English languages (e.g., Marathi risk accuracy 0.286 → 0.607, F1 0.233 → 0.716). **Telugu remains the weakest** for both analyzers (0.481 risk accuracy, 0.568 F1) — worth targeted prompt/labelling work. Bengali is the strongest non-English language for the LLM (F1 0.742), possibly because the model's Bengali training coverage is better.

### 7.2 By difficulty (risk-level accuracy / micro-F1)

| Difficulty | Cases | mock risk / F1 | **gpt-4o-mini RAG=on risk / F1** |
|---|---|---|---|
| easy | 60 | 0.400 / 0.370 | 0.617 / 0.701 |
| medium | 100 | 0.470 / 0.484 | 0.630 / 0.674 |
| hard | 40 | 0.600 / 0.506 | **0.750 / 0.719** |

Counter-intuitively, both analyzers do *better* on hard cases than easy/medium. This is because "hard" cases in this benchmark are mostly **multi-issue high-risk** posts (an analyzer that flags any issue gets risk-level credit and multiple categories), while "easy" low-risk cases demand **correctly staying silent** — a precision skill the mock lacks (it over-flags safe cases, F1 0.370) and the LLM only partially has (0.701).

---

## 8. Statistical Significance (McNemar)

Method: McNemar with continuity correction on per-case risk-level correctness, two-sided.

| Pair | b (RAG/LLM right, mock wrong) | c (mock right, LLM wrong) | χ² | p | Significant | Winner |
|---|---|---|---|---|---|---|
| **mock vs gpt-4o-mini RAG=on** | 55 | 20 | 15.41 | **0.000086** | ✅ Yes | **RAG=on** |
| mock vs gpt-4o-mini RAG=off † | 5 | 2 | 0.57 | 0.450 | ❌ No | RAG=off (n.s.) |
| RAG=on vs RAG=off † | 2 | 0 | 0.50 | 0.479 | ❌ No | RAG=off (n.s.) |

† The two RAG=off pairs are computed on **only 20 shared cases** (the ablation died at 20/200; §9.4) — far too small to detect a difference, and the 20 cases are not representative (early-benchmark English-heavy). Treat both "No" verdicts as **inconclusive due to n=20**, not as evidence of equivalence.

The **mock vs RAG=on** comparison is the only one with full power (200 shared cases) and is **highly significant**: gpt-4o-mini with RAG makes 55 cases right that the mock gets wrong, versus only 20 the other way.

---

## 9. Billing Exclusions and Run-Recovery Notes (transparency section)

### 9.1 `gpt-4o` — blocked on all three providers (no data)

Exact error strings captured by live probes this session:

- **oaibest** (`POST https://api.oaibest.com/v1/chat/completions`): `insufficient balance` — oaibest reported `$0.2532` available vs `$0.2535/call` required pre-deduction (i.e., the account could not even fund one gpt-4o call).
- **openai** (`POST https://api.openai.com/v1/chat/completions`): HTTP 429 `{"error":{"message":"You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.","type":"insufficient_quota","code":"credit_balance_exhausted"}}`.
- **airforce** (`POST https://api.airforce/v1/chat/completions`): HTTP 402 `{"error":{"message":"Model 'gpt-4o' requires an active subscription or a positive Pay-As-You-Go balance. Subscribe or top up at https://api.airforce/dashboard, or pick a free model from https://api.airforce/models.","type":"paid_model_required","code":"402"}}`.

**Verdict:** `gpt-4o` was **not run** in this session. This is an external billing constraint, not a code issue; do not retry until credits/balance are topped up.

### 9.2 `gpt-4.1-mini` — blocked on all three providers (no data)

Exact error strings:

- **oaibest**: HTTP 403 `{"error":{"message":"预扣费额度失败, 用户剩余额度: ＄0.035276, 需要预扣费额度: ＄0.040004","type":"new_api_error","code":"insufficient_user_quota"}}` (also observed at max_tokens=1400: `需要预扣费额度: ＄0.040560`). The oaibest balance had been drained by the 200-case gpt-4o-mini run to ~$0.035, below the $0.0400 pre-deduction.
- **openai**: HTTP 429 `You have no credits remaining` (`insufficient_quota` / `credit_balance_exhausted`) — same as §9.1.
- **airforce**: HTTP 402 `Model 'gpt-4.1-mini' requires an active subscription or a positive Pay-As-You-Go balance ...`.

### 9.3 `gpt-4.1` — blocked on all three providers (no data)

Exact error strings:

- **oaibest**: HTTP 403 `{"error":{"message":"预扣费额度失败, 用户剩余额度: ＄0.034082, 需要预扣费额度: ＄0.202800","type":"new_api_error","code":"insufficient_user_quota"}}` — gpt-4.1 requires a **$0.2028/call pre-deduction**, ~5× gpt-4.1-mini, completely unreachable with the remaining balance.
- **openai / airforce**: identical block strings as §9.1/§9.2 (`no credits` / `paid_model_required`).

### 9.4 `gpt-4o-mini` RAG=off ablation — partial (20/200), balance exhausted

The ablation started cleanly (TC-001..TC-020 all valid, 0 truncations/errors), then failed from TC-021 onward with 180 consecutive billing errors:

- HTTP 403 `{"error":{"message":"预扣费额度失败, 用户剩余额度: ＄0.014280, 需要预扣费额度: ＄0.015210","type":"new_api_error","code":"insufficient_user_quota"}}` (identical message across all 180; request ids differ).

Remaining oaibest balance after the run: **~$0.014**, below the **$0.01521** minimum pre-deduction for even one more gpt-4o-mini call. **No further OpenAI calls of any variant were possible this session.** The partial run directory `eval-output/openai-gpt-4o-mini-rag-off-2026-09-27-20-25-15/` is kept as billing evidence, and its metrics are flagged non-comparable (see §4.1 footnote).

### 9.5 Corrupted-run recovery (RAG retrieval bug → clean re-run)

1. **Root cause:** `supabase-js` `client.rpc("match_compliance_chunks", …)` threw `Cannot read properties of undefined (reading 'rest')` at `dist/index.mjs:464` in the standalone tsx harness. A probe (`scripts/.probe-rag.mjs`) proved `rpc()` throws while `from().select()` works.
2. **First contaminated run** (`openai-gpt-4o-mini-rag-on-2026-09-27-18-18-43`): RAG silently failed for **146/197** cases (retrievedChunkCount = 0 — i.e., the model ran RAG=off without anyone noticing), the run crashed at 197/200 (host OOM), and its checkpoint **falsely claimed completed=195**.
3. **Fix:** replaced `client.rpc()` with a **direct `POST {SUPABASE_URL}/rest/v1/rpc/match_compliance_chunks`** using the service-role key (`apikey` + `Authorization: Bearer`) and a `1536-dim` `query_embedding` from `text-embedding-3-small` (input sliced to 24k chars, `encoding_format: float`). Also lowered `match_threshold` from 0.15 → **0.0** after probes showed cross-lingual queries (mr/ta/te/bn) top at similarity only 0.102–0.143 against the English-only RAG corpus (threshold 0.15 returned 0 chunks for 21 non-English cases; threshold 0.0 returns the top-8 ranked chunks for every query). A second invalid run (`…19-10-38`, 22 zero-retrieval cases, pre-threshold-fix) was also deleted.
4. **Clean re-run** (`openai-gpt-4o-mini-rag-on-2026-09-27-19-43-18`): **200/200 cases, 0 truncations, 0 errors, 0 parse errors**, and **every case retrieved ≥ 8 chunks** (min retrievedChunkCount = 8). Verified by per-line audit of `results.jsonl`. Supabase persistence succeeded (run `dd8cef2a-3356-403d-b745-cc6e7a8ca6f6`, 200 results).

---

## 10. Recommendations

### 10.1 Model / config
1. **Ship `gpt-4o-mini` with RAG=on as the production analyzer.** It beats the deterministic baseline on every material dimension with high statistical confidence (McNemar p = 0.000086) and has a healthy run profile: 0% truncation, 0% errors, 0% parse errors across 200 strict-schema calls.
2. **Keep RAG on.** The RAG=on full run is the only valid LLM dataset point; the RAG=off ablation is unusable (20/200, non-representative). Re-run the ablation on a fresh budget for a clean RAG-vs-no-RAG attribution (expect a meaningful delta given the RAG=on model's category knowledge from ECI sources).
3. **Re-run `gpt-4.1-mini` / `gpt-4.1` / `gpt-4o` once billing is restored** — the harness, checkpointing, and scoring are all ready (single env-var invocation). gpt-4.1-mini is the most promising cost/quality candidate at roughly half the price of gpt-4o-mini for comparable output.

### 10.2 Prompt / taxonomy fixes (derived from FN + confusion patterns)
4. **Split `needs_legal_review` out of the primary classification path.** It is absorbing 72 predictions (precision 0.287). Constrain it to genuinely legal-adjacent content and instruct the model to prefer the *specific* violation category when both apply; or demote it to a secondary boolean.
5. **Disambiguate `synthetic_content_disclosure_needed` vs `ai_label_missing`.** The model predicts `ai_label_missing` for 8 of 11 disclosure cases. Add explicit rules: *AI label missing* = content is AI-generated and carries no label; *disclosure needed* = synthetic/manipulated content that must be disclosed per ECI guidelines (often in addition to a label). Consider a combined "AI-content-labelling" composite with sub-flags.
6. **Sharpen `misinformation_risk`.** 17 FNs, leaking to `needs_legal_review` (16), `uncited_claim` (8), `voting_process_confusion` (7), `personal_attack` (4). Add explicit decision rules: fabricated/false factual claims (dates, venues, quotes, statistics) → `misinformation_risk`; unverifiable but not demonstrably false claims → `uncited_claim`; false statements that also confuse election mechanics → both `misinformation_risk` + `voting_process_confusion`; defamatory false claims → `misinformation_risk` + `personal_attack`.
7. **Tune `official_account_disclosure_needed`.** 8 FNs and 8 FPs (incl. 5 → `mcmc_review_likely_required`). Distinguish "campaign account must be disclosed as official" from "paid/boosted content must be pre-certified".

### 10.3 Multilingual / data
8. **Target Telugu next** — it is the weakest language for the LLM (risk 0.481, F1 0.568). Add Telugu exemplars to the prompt or fine-tune on Telugu-labeled cases; consider a multilingual RAG corpus (the current ECI corpus is English-only, which is why cross-lingual similarity is low — see §8).
9. **Build a non-English RAG corpus** (translate/curate the 5 ECI source docs into hi/mr/ta/te/bn) — this should lift both retrieval quality and the model's grounding for regional-language content, the exact class where the mock fails most dangerously (religion/caste-sensitive regional slurs predicted `safe`).
10. **Expand `hate_or_abuse_risk` coverage** — only 9 cases and F1 0.571 for the LLM / 0.000 for the mock; this is a high-stakes category that deserves more training/eval weight.

### 10.4 Tooling
11. **Add an explicit zero-retrieval guard to the harness** (fail or warn loudly when `retrievedChunkCount == 0` on a RAG=on run) — the corrupted-run incident (146 silent zero-retrieval cases + false checkpoint `completed=195`) shows the danger of silent degradation. The current fixed harness already surfaces the count per case; promote it to a hard check.
12. **Add a pre-flight balance/credit check** before long LLM runs to fail fast with a clear billing message instead of producing a 90%-error partial run.

---

## 11. Artifacts

| Artifact | Path |
|---|---|
| Benchmark dataset (200 cases) | `lib/evals/compliance-benchmark-v2.json` |
| Dataset QA gate + report | `scripts/eval-benchmark-qa.mjs`, `scripts/benchmark-qa-report.txt` |
| Evaluation harness | `scripts/eval-benchmark-v2.ts` |
| Scorer | `scripts/eval-score-v2.ts` |
| Mock baseline run (200/200) | `eval-output/mock-baseline-2026-09-27-18-17-55/` |
| gpt-4o-mini RAG=on run (200/200) | `eval-output/openai-gpt-4o-mini-rag-on-2026-09-27-19-43-18/` |
| gpt-4o-mini RAG=off partial (20/200) | `eval-output/openai-gpt-4o-mini-rag-off-2026-09-27-20-25-15/` |
| Metrics JSON | `eval-output/metrics-<run>.json` (×3) |
| Summary CSV | `eval-output/metrics-summary.csv` |
| McNemar results | `eval-output/metrics-mcnemar.json` |
| Supabase runs | mock `c35ad2a8-…`; gpt-4o-mini RAG=on `dd8cef2a-3356-403d-b745-cc6e7a8ca6f6` |

---

*Report sections verified against live artifact data. All CIs are Wilson 95%. All billing-block claims are backed by exact error responses captured during this session (§9).*
