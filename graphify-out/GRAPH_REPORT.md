# Graph Report - campaign_compliance_ai_desk  (2026-06-04)

## Corpus Check
- 81 files · ~55,193 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 233 nodes · 311 edges · 12 communities detected
- Extraction: 82% EXTRACTED · 18% INFERRED · 0% AMBIGUOUS · INFERRED: 55 edges (avg confidence: 0.8)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 18|Community 18]]

## God Nodes (most connected - your core abstractions)
1. `getString()` - 14 edges
2. `requirePlatformAdmin()` - 14 edges
3. `writeAudit()` - 13 edges
4. `run_graphify()` - 12 edges
5. `requireUser()` - 10 edges
6. `analyzeCreative()` - 9 edges
7. `install_graphify()` - 8 edges
8. `globalSetup()` - 8 edges
9. `getEffectiveAiProviderConfig()` - 7 edges
10. `analyzeWithOpenAI()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `main()` --calls--> `analyzeCreative()`  [INFERRED]
  scripts/test-gemini-full-pipeline.ts → src/lib/ai/analyzer.ts
- `globalSetup()` --calls--> `ensureE2eDefaults()`  [INFERRED]
  e2e/global-setup.ts → e2e/helpers/env.ts
- `globalSetup()` --calls--> `forceDeterministicAiForE2e()`  [INFERRED]
  e2e/global-setup.ts → e2e/helpers/env.ts
- `globalSetup()` --calls--> `hasUsableServiceRoleKey()`  [INFERRED]
  e2e/global-setup.ts → e2e/helpers/env.ts
- `SettingsPage()` --calls--> `requireUser()`  [INFERRED]
  src/app/settings/page.tsx → src/lib/auth.ts

## Communities

### Community 0 - "Community 0"
Cohesion: 0.11
Nodes (13): analyzeCreative(), analyzeGeminiVideo(), analyzeWithOpenAI(), creativeText(), generateEmbedding(), vectorLiteral(), analyzeCreativeMock(), includesAny() (+5 more)

### Community 1 - "Community 1"
Cohesion: 0.13
Nodes (13): getCurrentUserContext(), isAllowlistedPlatformAdmin(), requireUser(), LoginPage(), createMcmcItem(), getString(), updateMcmcStatus(), NewCreativePage() (+5 more)

### Community 2 - "Community 2"
Cohesion: 0.14
Nodes (10): loadProjectEnv(), parseEnvFile(), projectEnvFiles(), evaluateCase(), includesAny(), assert(), main(), requireEnv() (+2 more)

### Community 3 - "Community 3"
Cohesion: 0.27
Nodes (17): build_wiki(), ensure_output_dir(), ensure_venv(), graphify_command(), has_graphify(), has_provider_key(), install_graphify(), load_project_env() (+9 more)

### Community 4 - "Community 4"
Cohesion: 0.39
Nodes (17): requirePlatformAdmin(), createInteraction(), createPackage(), createPayment(), deletePackage(), getNumber(), getString(), maskApiKey() (+9 more)

### Community 5 - "Community 5"
Cohesion: 0.15
Nodes (9): signOut(), getSupabaseConfig(), getString(), signIn(), signUp(), proxy(), createSupabaseBrowserClient(), updateSession() (+1 more)

### Community 6 - "Community 6"
Cohesion: 0.24
Nodes (11): currentProcessEnvironment(), defaultBaseUrl(), envFallbackConfig(), getActiveAiRuntimeEnvironment(), getEffectiveAiProviderConfig(), normalizeOpenAiBaseUrl(), openAiCompatibleEndpoint(), getPlatformAdminState() (+3 more)

### Community 7 - "Community 7"
Cohesion: 0.28
Nodes (11): createConfirmedUser(), globalSetup(), profileForUser(), assertSafeE2eSupabaseTarget(), ensureE2eDefaults(), forceDeterministicAiForE2e(), getSupabaseProjectRef(), hasUsableServiceRoleKey() (+3 more)

### Community 8 - "Community 8"
Cohesion: 0.2
Nodes (5): createEvidenceItem(), getString(), safeFileName(), createCreative(), getString()

### Community 9 - "Community 9"
Cohesion: 0.25
Nodes (2): embed(), getEmbeddingConfig()

### Community 10 - "Community 10"
Cohesion: 0.6
Nodes (4): deleteFrom(), loadEnvFile(), parseEnvValue(), run()

### Community 18 - "Community 18"
Cohesion: 1.0
Nodes (1): BrowserWindow

## Knowledge Gaps
- **1 isolated node(s):** `BrowserWindow`
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Community 9`** (9 nodes): `checksum()`, `chunkMarkdown()`, `embed()`, `getEmbeddingConfig()`, `rag-ingest.mjs`, `priorityForText()`, `requiredEnv()`, `tagsForText()`, `titleFromFile()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 18`** (2 nodes): `electrobun-bun.d.ts`, `BrowserWindow`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `analyzeCreative()` connect `Community 0` to `Community 8`?**
  _High betweenness centrality (0.163) - this node is a cross-community bridge._
- **Why does `requireUser()` connect `Community 1` to `Community 8`?**
  _High betweenness centrality (0.130) - this node is a cross-community bridge._
- **Are the 12 inferred relationships involving `requirePlatformAdmin()` (e.g. with `writeAudit()` and `upsertClientAccount()`) actually correct?**
  _`requirePlatformAdmin()` has 12 INFERRED edges - model-reasoned connections that need verification._
- **Are the 8 inferred relationships involving `requireUser()` (e.g. with `updateProfile()` and `SettingsPage()`) actually correct?**
  _`requireUser()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `BrowserWindow` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.11 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.13 - nodes in this community are weakly interconnected._