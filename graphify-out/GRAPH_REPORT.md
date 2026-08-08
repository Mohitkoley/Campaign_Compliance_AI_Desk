# Graph Report - .  (2026-08-08)

## Corpus Check
- 101 files · ~55,363 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 251 nodes · 329 edges · 13 communities detected
- Extraction: 83% EXTRACTED · 17% INFERRED · 0% AMBIGUOUS · INFERRED: 56 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_AI RAG Analysis|AI RAG Analysis]]
- [[_COMMUNITY_User Workflows|User Workflows]]
- [[_COMMUNITY_Environment Testing|Environment Testing]]
- [[_COMMUNITY_Graphify Tooling|Graphify Tooling]]
- [[_COMMUNITY_Platform Admin|Platform Admin]]
- [[_COMMUNITY_Auth Supabase|Auth Supabase]]
- [[_COMMUNITY_Product Compliance|Product Compliance]]
- [[_COMMUNITY_AI Provider Config|AI Provider Config]]
- [[_COMMUNITY_E2E Setup|E2E Setup]]
- [[_COMMUNITY_Creative Evidence Actions|Creative Evidence Actions]]
- [[_COMMUNITY_RAG Ingestion|RAG Ingestion]]
- [[_COMMUNITY_E2E Cleanup|E2E Cleanup]]
- [[_COMMUNITY_Electrobun Types|Electrobun Types]]

## God Nodes (most connected - your core abstractions)
1. `getString()` - 14 edges
2. `requirePlatformAdmin()` - 14 edges
3. `writeAudit()` - 13 edges
4. `run_graphify()` - 12 edges
5. `requireUser()` - 10 edges
6. `analyzeCreative()` - 9 edges
7. `install_graphify()` - 8 edges
8. `globalSetup()` - 8 edges
9. `Campaign Compliance AI Desk` - 8 edges
10. `getEffectiveAiProviderConfig()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `main()` --calls--> `analyzeCreative()`  [INFERRED]
  scripts/test-gemini-full-pipeline.ts → src/lib/ai/analyzer.ts
- `Safe Product Boundary` --rationale_for--> `Campaign Compliance AI Desk`  [EXTRACTED]
  campaign_compliance_ai_project_brief.md → README.md
- `Supabase RAG Plan` --semantically_similar_to--> `Supabase RAG`  [EXTRACTED] [semantically similar]
  lib/knowledge/RAG_PLAN.md → README.md
- `RAG Evaluation Improvement` --conceptually_related_to--> `Supabase RAG Plan`  [INFERRED]
  EVALUATION_IMPROVEMENT_SUMMARY.md → lib/knowledge/RAG_PLAN.md
- `globalSetup()` --calls--> `ensureE2eDefaults()`  [INFERRED]
  e2e/global-setup.ts → e2e/helpers/env.ts

## Hyperedges (group relationships)
- **Campaign Compliance Core Modules** — readme_creative_compliance_checker, readme_mcmc_checklist_helper, readme_fake_content_evidence_desk, readme_evidence_vault, readme_human_review_workflow [EXTRACTED 1.00]
- **ECI Compliance Corpus** — model_code_of_conduct_summary_model_code_of_conduct, ai_synthetic_content_labelling_summary_ai_synthetic_content_labelling, mcmc_pre_certification_summary_mcmc_pre_certification, responsible_social_media_summary_responsible_social_media_use [EXTRACTED 1.00]

## Communities

### Community 0 - "AI RAG Analysis"
Cohesion: 0.11
Nodes (13): analyzeCreative(), analyzeGeminiVideo(), analyzeWithOpenAI(), creativeText(), generateEmbedding(), vectorLiteral(), analyzeCreativeMock(), includesAny() (+5 more)

### Community 1 - "User Workflows"
Cohesion: 0.13
Nodes (13): getCurrentUserContext(), isAllowlistedPlatformAdmin(), requireUser(), LoginPage(), createMcmcItem(), getString(), updateMcmcStatus(), NewCreativePage() (+5 more)

### Community 2 - "Environment Testing"
Cohesion: 0.14
Nodes (10): loadProjectEnv(), parseEnvFile(), projectEnvFiles(), evaluateCase(), includesAny(), assert(), main(), requireEnv() (+2 more)

### Community 3 - "Graphify Tooling"
Cohesion: 0.27
Nodes (17): build_wiki(), ensure_output_dir(), ensure_venv(), graphify_command(), has_graphify(), has_provider_key(), install_graphify(), load_project_env() (+9 more)

### Community 4 - "Platform Admin"
Cohesion: 0.39
Nodes (17): requirePlatformAdmin(), createInteraction(), createPackage(), createPayment(), deletePackage(), getNumber(), getString(), maskApiKey() (+9 more)

### Community 5 - "Auth Supabase"
Cohesion: 0.15
Nodes (9): signOut(), getSupabaseConfig(), getString(), signIn(), signUp(), proxy(), createSupabaseBrowserClient(), updateSession() (+1 more)

### Community 6 - "Product Compliance"
Cohesion: 0.12
Nodes (16): AI/Synthetic Content Labelling, Safe Product Boundary, E2E Test Report, RAG Evaluation Improvement, MCMC Pre-Certification, Model Code of Conduct, Supabase RAG Plan, Campaign Compliance AI Desk (+8 more)

### Community 7 - "AI Provider Config"
Cohesion: 0.24
Nodes (11): currentProcessEnvironment(), defaultBaseUrl(), envFallbackConfig(), getActiveAiRuntimeEnvironment(), getEffectiveAiProviderConfig(), normalizeOpenAiBaseUrl(), openAiCompatibleEndpoint(), getPlatformAdminState() (+3 more)

### Community 8 - "E2E Setup"
Cohesion: 0.28
Nodes (11): createConfirmedUser(), globalSetup(), profileForUser(), assertSafeE2eSupabaseTarget(), ensureE2eDefaults(), forceDeterministicAiForE2e(), getSupabaseProjectRef(), hasUsableServiceRoleKey() (+3 more)

### Community 9 - "Creative Evidence Actions"
Cohesion: 0.19
Nodes (6): createEvidenceItem(), getString(), safeFileName(), createCreative(), getString(), sourceTypeFromFile()

### Community 10 - "RAG Ingestion"
Cohesion: 0.25
Nodes (2): embed(), getEmbeddingConfig()

### Community 11 - "E2E Cleanup"
Cohesion: 0.6
Nodes (4): deleteFrom(), loadEnvFile(), parseEnvValue(), run()

### Community 19 - "Electrobun Types"
Cohesion: 1.0
Nodes (1): BrowserWindow

## Knowledge Gaps
- **11 isolated node(s):** `BrowserWindow`, `Evidence Vault`, `Human Review Workflow`, `Super Admin`, `Safe Product Boundary` (+6 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `RAG Ingestion`** (9 nodes): `checksum()`, `chunkMarkdown()`, `embed()`, `getEmbeddingConfig()`, `rag-ingest.mjs`, `priorityForText()`, `requiredEnv()`, `tagsForText()`, `titleFromFile()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Electrobun Types`** (2 nodes): `electrobun-bun.d.ts`, `BrowserWindow`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `analyzeCreative()` connect `AI RAG Analysis` to `Creative Evidence Actions`?**
  _High betweenness centrality (0.143) - this node is a cross-community bridge._
- **Why does `requireUser()` connect `User Workflows` to `Creative Evidence Actions`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Are the 12 inferred relationships involving `requirePlatformAdmin()` (e.g. with `writeAudit()` and `upsertClientAccount()`) actually correct?**
  _`requirePlatformAdmin()` has 12 INFERRED edges - model-reasoned connections that need verification._
- **Are the 8 inferred relationships involving `requireUser()` (e.g. with `updateProfile()` and `SettingsPage()`) actually correct?**
  _`requireUser()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `BrowserWindow`, `Evidence Vault`, `Human Review Workflow` to the rest of the system?**
  _11 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `AI RAG Analysis` be split into smaller, more focused modules?**
  _Cohesion score 0.11 - nodes in this community are weakly interconnected._
- **Should `User Workflows` be split into smaller, more focused modules?**
  _Cohesion score 0.13 - nodes in this community are weakly interconnected._