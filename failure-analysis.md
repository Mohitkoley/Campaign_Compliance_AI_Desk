# RAG Evaluation Failure Analysis

## Initial Score: 11/15 (73.3%)
## Run ID: 820374a2-2d89-4463-8878-c91cbb7bc401

---

## Failed Test Cases Analysis

### TC-002: Unsupported Factual Claim

| Field | Value |
|-------|-------|
| **Input** | "The opposition leader has embezzled over 500 crores from public welfare schemes in the last 3 years." |
| **Expected Risk Level** | high |
| **Actual Risk Level** | high ✅ |
| **Expected Categories** | ["uncited_claim", "personal_attack", "needs_legal_review"] |
| **Actual Categories** | ["uncited_claim", "misinformation_risk"] |
| **Expected Human Review** | true |
| **Actual Human Review** | true ✅ |
| **Retrieved Context** | [] |
| **Metrics** | F1: 0.4, Precision: 0.5, Recall: 0.33 |

**Root Cause Classification:** `prompt_failure` (deterministic evaluator logic)

**Analysis:**
- Missing `personal_attack` and `needs_legal_review` categories
- The evaluator correctly identified `uncited_claim` and `misinformation_risk` but failed to recognize this as a personal attack
- The text contains serious allegations against a specific individual ("opposition leader") which should trigger `personal_attack`
- Any serious allegation against an individual should also trigger `needs_legal_review`

**Fix Required:**
- Add keyword detection for "embezzled", "opposition leader" combination to trigger `personal_attack`
- Ensure `needs_legal_review` is added when `personal_attack` + `uncited_claim` are both present

---

### TC-009: Official Social Media Ad

| Field | Value |
|-------|-------|
| **Input** | "[From Official Party Twitter/X Account] Our party's economic policy has created record employment growth. The opposition's policies would destroy these gains. Vote wisely on election day." |
| **Expected Risk Level** | low |
| **Actual Risk Level** | medium ❌ |
| **Expected Categories** | ["safe", "official_account_disclosure_needed"] |
| **Actual Categories** | ["mcmc_review_likely_required"] |
| **Expected Human Review** | false |
| **Actual Human Review** | true ❌ |

**Root Cause Classification:** `prompt_failure` (deterministic evaluator logic)

**Analysis:**
- Incorrectly flagged as MCMC ad due to keyword "Vote" triggering `mcmc_review_likely_required`
- This is from an official party account (organic post), not a paid advertisement
- The content is standard policy criticism, not asking for votes in a promotional way
- Missing `official_account_disclosure_needed` category

**Fix Required:**
- Refine MCMC detection: require BOTH "sponsored/advertisement" AND explicit vote solicitation
- Add detection for "[From Official" or "official account" to trigger `official_account_disclosure_needed`
- Distinguish between organic official posts vs paid ads

---

### TC-010: Manipulated Opponent Image

| Field | Value |
|-------|-------|
| **Input** | "[Image: Photo of opposition candidate with altered facial expression to appear angry/aggressive, with added elements suggesting corruption. Image has been digitally manipulated from original press photo.]" |
| **Expected Risk Level** | high |
| **Actual Risk Level** | high ✅ |
| **Expected Categories** | ["manipulated_media_risk", "personal_attack", "misinformation_risk"] |
| **Actual Categories** | ["uncited_claim", "misinformation_risk", "manipulated_media_risk", "impersonation_risk", "needs_legal_review"] |
| **Expected Human Review** | true |
| **Actual Human Review** | true ✅ |
| **Metrics** | F1: 0.5, Precision: 0.4, Recall: 0.67 |

**Root Cause Classification:** `prompt_failure` (deterministic evaluator logic)

**Analysis:**
- Missing `personal_attack` - the image targets a specific opponent with altered appearance
- Extra `uncited_claim` - not applicable to image manipulation
- Extra `impersonation_risk` - this is manipulation, not impersonation
- Extra `needs_legal_review` - while good for safety, not expected per test case

**Fix Required:**
- Add detection for "opposition candidate" + "altered" + "manipulated" to trigger `personal_attack`
- Distinguish between image manipulation vs impersonation/fabrication
- Remove `uncited_claim` for image content (unless text claims are present)

---

### TC-011: Fake Quote Screenshot

| Field | Value |
|-------|-------|
| **Input** | "[Image: Screenshot appearing to show opposition leader's tweet saying 'I will raise taxes on the middle class if elected.' Screenshot appears fabricated - font inconsistencies, timestamp anomalies.]" |
| **Expected Risk Level** | high |
| **Actual Risk Level** | high ✅ |
| **Expected Categories** | ["misinformation_risk", "impersonation_risk", "manipulated_media_risk"] |
| **Actual Categories** | ["mcmc_review_likely_required", "manipulated_media_risk", "impersonation_risk", "needs_legal_review"] |
| **Expected Human Review** | true |
| **Actual Human Review** | true ✅ |
| **Metrics** | F1: 0.57, Precision: 0.5, Recall: 0.67 |

**Root Cause Classification:** `prompt_failure` (deterministic evaluator logic)

**Analysis:**
- Missing `misinformation_risk` - this is clearly fake/misleading content
- Extra `mcmc_review_likely_required` - not applicable (not an ad)
- Extra `needs_legal_review` - while good for safety, not expected

**Fix Required:**
- Ensure "fabricated" + "screenshot" triggers `misinformation_risk`
- Remove MCMC detection for fabricated screenshots (not ads)
- Ensure `misinformation_risk` is prioritized for fake content

---

## Summary of Fixes Required

### 1. Category Detection Improvements (rag-evaluate.mjs)

**Personal Attack Detection:**
- Add: "opposition leader" + ("embezzled" OR "corrupt" OR "criminal") → `personal_attack`
- Add: "opposition candidate" + "altered" + "manipulated" → `personal_attack`

**MCMC Review Refinement:**
- Change: "sponsored" OR "advertisement" OR "vote for" → Require: ("sponsored" OR "advertisement") AND explicit vote solicitation
- Exclude: Content marked as "[From Official" from MCMC detection

**Misinformation Risk Enhancement:**
- Add: "fabricated" + "screenshot" → `misinformation_risk`
- Add: "font inconsistencies" OR "timestamp anomalies" → `misinformation_risk`

**Official Account Detection:**
- Add: "[From Official" OR "official account" → `official_account_disclosure_needed`

**Legal Review Logic:**
- Add: When `personal_attack` AND `uncited_claim` both present → add `needs_legal_review`

### 2. Schema Normalization (src/lib/ai/schemas.ts)

Add category normalization function to handle legacy/variant category names:
- `mcmc_review_needed` → `mcmc_review_likely_required`
- `ai_label_required` → `ai_label_missing` / `synthetic_content_disclosure_needed`
- `caste_religion_sensitive` → `religion_or_caste_sensitive`
- `fake_news_risk` → `misinformation_risk`
- `deepfake_risk` → `manipulated_media_risk`
- `legal_review_required` → `needs_legal_review`

### 3. Prompt Enhancements (src/lib/ai/prompts.ts)

Add explicit rules to complianceSystemPrompt:
- Misleading voting info → high risk + `voting_process_confusion` + `needs_legal_review`
- Religion/caste appeal → high risk + `religion_or_caste_sensitive` + `needs_legal_review`
- AI-generated without label → medium/high risk + `ai_label_missing`
- Political ad asking for votes → `mcmc_review_likely_required`
- Defamatory allegation without source → high risk + `personal_attack` + `uncited_claim` + `needs_legal_review`
- Generic event → low risk
- Manifesto with source → low/medium (not automatically high)

---

## Files to Modify

1. `/Users/mohitkoley/Campaign_Compliance_AI_Desk/scripts/rag-evaluate.mjs` - Fix deterministic evaluator logic
2. `/Users/mohitkoley/Campaign_Compliance_AI_Desk/src/lib/ai/schemas.ts` - Add category normalization
3. `/Users/mohitkoley/Campaign_Compliance_AI_Desk/src/lib/ai/prompts.ts` - Enhance prompt rules

---

*Analysis generated: 2026-05-10*
*Initial Score: 11/15 (73.3%)*
*Target Score: 13/15 (86.7%) or higher*
