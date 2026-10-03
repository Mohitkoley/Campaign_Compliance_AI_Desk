# Graph Report - .graphify-corpus  (2026-10-01)

## Corpus Check
- 154 files · ~100,804 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: .ico 1, .css 1)

## Summary
- 1377 nodes · 2607 edges · 88 communities (75 shown, 13 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 13 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dcc64688`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ext_src_lib_types_ts
- super-admin/page.tsx
- team/actions.ts
- packets/page.tsx
- weekly.ts
- eval-benchmark-qa.mjs
- login/page.tsx
- bulk/[id]/page.tsx
- complaints/packet.ts
- team/page.tsx
- compare/page.tsx
- video-match.ts
- eval-benchmark-v2.ts
- label-spec.ts
- ref_lucide_react
- graphify_workflow.py
- whatsapp/client.ts
- video-comparison-service.ts
- verdicts/page.tsx
- eval-score-v2.ts
- ext_src_lib_auth_ts
- chain.ts
- apify/webhook/route.ts
- apify.ts
- users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_auth_requireuser
- monitoring/page.tsx
- check-env.mjs
- ingest.ts
- provider-config.ts
- compare/actions.ts
- forensics.ts
- intake/page.tsx
- analyzer.ts
- ref_supabase_supabase_js
- schemas.ts
- ref_sentry_nextjs
- team.ts
- callOpenAI
- fingerprint.ts
- build-benchmark-v2.mjs
- check-video-match.ts
- rag-ingest.mjs
- types.ts
- multimodal.ts
- e2e-cleanup.mjs
- whatsapp/webhook/route.ts
- test-gemini-video.mjs
- rag-evaluate.mjs
- forensics/actions.ts
- languages.ts
- electrobun-bun.d.ts
- env-loader.mjs
- ref_next
- check-complaint-guardrails.ts
- webmcp.d.ts
- instrumentation.ts
- report/page.tsx
- electrobun.d.ts
- complaints/actions.ts
- pre-push-graphify.sh
- platform-admin.ts
- ext_src_components_setup_notice_tsx
- weekly-digest/route.ts
- mcmc/page.tsx
- video-comparison.ts
- ext_src_lib_evidence_integrity_ts
- overrides.ts
- ref_server_only
- monitoring-retention/route.ts
- supabase/proxy.ts
- onboarding/actions.ts
- timing.ts
- embeddings.ts
- handle-match.ts
- compliancePrompt.ts
- src/proxy.ts
- electrobun.config.ts
- index.ts
- layout.tsx
- env.ts
- src_lib_ai_forensics_matchofficialhandle
- src_lib_ai_forensics_officialhandle
- src_lib_evidence_integrity_hashalgorithm
- src_lib_evidence_integrity_verifychain
- ApplicationMenu

## God Nodes (most connected - your core abstractions)
1. `getString()` - 14 edges
2. `run_graphify()` - 12 edges
3. `writeAudit()` - 12 edges
4. `compareMedia()` - 11 edges
5. `value()` - 10 edges
6. `loadProjectEnv()` - 9 edges
7. `install_graphify()` - 9 edges
8. `value()` - 9 edges
9. `text()` - 9 edges
10. `main()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `IntakeSettingsPage()` --indirect_call--> `titleCase()`  [INFERRED]
  src/app/settings/intake/page.tsx → src/lib/utils.ts
- `InviteForm()` --indirect_call--> `createInvitation()`  [INFERRED]
  src/app/settings/team/invite-forms.tsx → src/app/settings/team/actions.ts
- `ResendButton()` --indirect_call--> `resendInvitation()`  [INFERRED]
  src/app/settings/team/invite-forms.tsx → src/app/settings/team/actions.ts
- `formatRiskCard()` --indirect_call--> `titleCase()`  [INFERRED]
  src/lib/creatives/risk-card.ts → src/lib/utils.ts
- `LabelEditorPanel()` --calls--> `saveLabelledCreative()`  [EXTRACTED]
  src/app/creatives/[id]/label/panel.tsx → src/app/creatives/[id]/label/actions.ts

## Import Cycles
- None detected.

## Communities (88 total, 13 thin omitted)

### Community 0 - "ext_src_lib_types_ts"
Cohesion: 0.05
Nodes (47): ext_src_actions_auth_ts, ext_src_components_webmcp_tools_tsx, ext_src_lib_mcmc_packet_ts, ext_src_lib_types_ts, createMcmcPacket(), getNumber(), getString(), updatePacketStatus() (+39 more)

### Community 1 - "super-admin/page.tsx"
Cohesion: 0.08
Nodes (40): ext_src_lib_platform_admin_ts, createInteraction(), createPackage(), createPayment(), deletePackage(), getNumber(), getString(), maskApiKey() (+32 more)

### Community 2 - "team/actions.ts"
Cohesion: 0.15
Nodes (21): audit(), changeMemberRole(), Context, createInvitation(), fail(), getString(), InviteState, organizationName() (+13 more)

### Community 3 - "packets/page.tsx"
Cohesion: 0.13
Nodes (10): ext_src_components_form_controls_tsx, ext_src_lib_ai_languages_ts, BatchRow, dynamic, dynamic, CreativeOption, dynamic, McmcItemOption (+2 more)

### Community 4 - "weekly.ts"
Cohesion: 0.07
Nodes (25): ext_src_lib_telemetry_timing_ts, dynamic, riskStyles, AnalysisRow, buildHighlights(), buildSummary(), buildWeeklyDigest(), CreativeRow (+17 more)

### Community 5 - "eval-benchmark-qa.mjs"
Cohesion: 0.05
Nodes (40): ACTIONABLE, addHard(), addSoft(), ANON_PATTERNS, anonHits, APPROVED, args, benchPath (+32 more)

### Community 6 - "login/page.tsx"
Cohesion: 0.05
Nodes (32): ext_src_lib_media_label_spec_ts, ext_src_lib_supabase_server_ts, ext_src_lib_team_ts, ref_react, ref_react_dom, signOut(), BulkFileField(), saveLabelledCreative() (+24 more)

### Community 7 - "bulk/[id]/page.tsx"
Cohesion: 0.14
Nodes (8): BatchCreativeRow, BatchRow, dynamic, AnalysisRow, dynamic, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_components_badge_riskbadge, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_types_creative, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_types_risklevel

### Community 8 - "complaints/packet.ts"
Cohesion: 0.21
Nodes (17): assessmentSection(), buildComplaintPacket(), ComplaintPacket, ComplaintPacketInput, ComplaintType, complaintTypeLabels, eciDocument(), evidenceSection() (+9 more)

### Community 9 - "team/page.tsx"
Cohesion: 0.12
Nodes (15): closedMessages, dynamic, Preview, dynamic, PendingInvitation, dynamic, hasExpired(), Invitation (+7 more)

### Community 10 - "compare/page.tsx"
Cohesion: 0.12
Nodes (20): ext_src_lib_ai_video_comparison_ts, ext_src_lib_media_video_match_ts, ComparisonTimeline(), findingLabels, percent(), relationshipLabels, relationshipTone, severityTone (+12 more)

### Community 11 - "video-match.ts"
Cohesion: 0.06
Nodes (49): algorithmVersion, align(), audioProfile, audioSampleRate, bandEdges, buildFingerprint(), candidateMatches(), cellDifferences() (+41 more)

### Community 12 - "eval-benchmark-v2.ts"
Cohesion: 0.15
Nodes (17): ext_src_lib_ai_prompts_ts, ANALYZER, appendLine(), BenchmarkCase, computePassed(), EvalPersistenceClient, getSupabase(), InsertQuery (+9 more)

### Community 13 - "label-spec.ts"
Cohesion: 0.25
Nodes (5): LabelPlan, LabelPosition, LabelText, labelTextOptions, minimumCoverageRatio

### Community 14 - "ref_lucide_react"
Cohesion: 0.07
Nodes (16): ext_src_components_print_button_tsx, ref_lucide_react, CertificateRow, dynamic, dynamic, PacketRow, statusOptions, dynamic (+8 more)

### Community 15 - "graphify_workflow.py"
Cohesion: 0.18
Nodes (23): os, Path, pathlib, build_wiki(), ensure_output_dir(), ensure_venv(), graphify_command(), has_graphify() (+15 more)

### Community 16 - "whatsapp/client.ts"
Cohesion: 0.14
Nodes (7): downloadWhatsAppMedia(), extensionFor(), SendTextResult, WhatsAppConfig, WhatsAppInboundMessage, WhatsAppMedia, WhatsAppWebhookPayload

### Community 17 - "video-comparison-service.ts"
Cohesion: 0.15
Nodes (17): backfillFingerprints(), ComparableVideo, Context, downloadFile(), findOverlappingVideos(), FingerprintRow, loadStoredVideo(), runComparison() (+9 more)

### Community 18 - "verdicts/page.tsx"
Cohesion: 0.16
Nodes (17): ext_src_components_badge_tsx, ext_src_lib_monitoring_response_template_ts, dynamic, ResponseDraft, approveResponseDraft(), approveVerdict(), archiveResponseDraft(), archiveVerdict() (+9 more)

### Community 19 - "eval-score-v2.ts"
Cohesion: 0.14
Nodes (19): ref_node_fs, APPROVED_CATEGORIES, CategoryStats, deriveHumanReviewOutcome(), erf(), EvalRecord, Expected, fmtPct() (+11 more)

### Community 20 - "ext_src_lib_auth_ts"
Cohesion: 0.16
Nodes (13): ext_src_lib_auth_ts, ext_src_lib_env_ts, ext_src_lib_utils_ts, dynamic, LabelAssetRow, createEvidenceItem(), getString(), dynamic (+5 more)

### Community 21 - "chain.ts"
Cohesion: 0.29
Nodes (7): AuditChainEntry, ChainVerification, computeEntryHash(), genesisHash, hashAlgorithm, StoredAuditRow, verifyChain()

### Community 22 - "apify/webhook/route.ts"
Cohesion: 0.12
Nodes (15): ext_src_lib_monitoring_apify_ts, ext_src_lib_monitoring_claim_intelligence_ts, ext_src_lib_monitoring_repeat_detection_ts, dynamic, MonitoringSource, runtime, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_monitoring_apify_apifywebhookpayload, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_monitoring_apify_fetchapifydataset (+7 more)

### Community 23 - "apify.ts"
Cohesion: 0.36
Nodes (7): ApifyWebhookPayload, contentType(), firstString(), nestedString(), normalizeApifyItem(), NormalizedPublicContent, urlList()

### Community 24 - "users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_auth_requireuser"
Cohesion: 0.12
Nodes (13): ext_src_components_app_shell_tsx, actionableIndications, CheckOption, dynamic, PacketRow, dynamic, modules, resourceLinks (+5 more)

### Community 25 - "monitoring/page.tsx"
Cohesion: 0.11
Nodes (30): ext_src_components_confirm_submit_tsx, addMonitoringSource(), archiveMonitoringSource(), archivePublicContentClaim(), requireSourceManager(), reviewPublicContentClaim(), toggleMonitoringSource(), updateMonitoringRetention() (+22 more)

### Community 26 - "check-env.mjs"
Cohesion: 0.18
Nodes (9): appEnvArg, errors, hasValue(), { loadedFiles }, optionalAi, requiredPublic, requiredServer, warnings (+1 more)

### Community 27 - "ingest.ts"
Cohesion: 0.17
Nodes (12): ext_src_lib_usage_meter_ts, ingestCreative(), IngestCreativeInput, IngestCreativeResult, IngestFile, sourceTypeFromMimeType(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_creatives_risk_card_formatriskcard, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_creatives_risk_card_reporturlfor (+4 more)

### Community 28 - "provider-config.ts"
Cohesion: 0.24
Nodes (12): AiProvider, AiRuntimeEnvironment, currentProcessEnvironment(), defaultBaseUrl(), EffectiveAiProviderConfig, envFallbackConfig(), getActiveAiRuntimeEnvironment(), getEffectiveAiProviderConfig() (+4 more)

### Community 29 - "compare/actions.ts"
Cohesion: 0.15
Nodes (14): ext_src_lib_media_video_comparison_service_ts, compareVideos(), Context, getString(), preserveVideo(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_media_fingerprint_novideostreamerror, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_media_video_comparison_service_backfillfingerprints, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_media_video_comparison_service_comparablevideo (+6 more)

### Community 30 - "forensics.ts"
Cohesion: 0.16
Nodes (14): ext_src_lib_ai_handle_match_ts, allowedImpersonation, allowedManipulation, analyzeMediaForensics(), coerceSignals(), coerceStringArray(), ForensicSignal, ForensicsReport (+6 more)

### Community 31 - "intake/page.tsx"
Cohesion: 0.08
Nodes (28): ext_src_lib_ai_schemas_ts, ext_src_lib_reviews_overrides_ts, ref_clsx, ref_tailwind_merge, AnalysisRow, getOptionalBoolean(), getString(), saveHumanReview() (+20 more)

### Community 32 - "analyzer.ts"
Cohesion: 0.12
Nodes (21): ext_src_lib_ai_mock_ts, ext_src_lib_ai_retrieval_ts, ref_openai, analyzeCreative(), AnalyzeInput, analyzeWithOpenAI(), creativeText(), normalizeOpenRouterAnalysis() (+13 more)

### Community 33 - "ref_supabase_supabase_js"
Cohesion: 0.05
Nodes (38): ext_src_lib_ai_embeddings_ts, ext_src_lib_evidence_chain_ts, ref_supabase_supabase_js, formatRetrievedContext(), KeywordChunkRow, keywordScore(), MatchComplianceChunkRow, RawKeywordChunkRow (+30 more)

### Community 34 - "schemas.ts"
Cohesion: 0.21
Nodes (12): ref_zod, analysisIssueSchema, analysisJsonSchema, analysisReportSchema, approvedRiskCategories, approvedRiskCategorySet, categoryNormalizationMap, ComplianceAnalysis (+4 more)

### Community 35 - "ref_sentry_nextjs"
Cohesion: 0.18
Nodes (6): nextConfig, ref_sentry_nextjs, GET(), SentryExampleAPIError, onRouterTransitionStart, CronStatus

### Community 36 - "team.ts"
Cohesion: 0.16
Nodes (9): ext_src_lib_notifications_dispatch_ts, invitationLifetimeDays, invitationLink(), origin(), roleLabel(), roleOptions, sendInvitationEmail(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_creatives_risk_card_appbaseurl (+1 more)

### Community 37 - "callOpenAI"
Cohesion: 0.16
Nodes (12): backoff(), callOpenAI(), EvalCallError, formatRetrievedChunk(), generateEmbeddingLocal(), HttpError, mockEvaluateCase(), normalizeBaseUrl() (+4 more)

### Community 38 - "fingerprint.ts"
Cohesion: 0.16
Nodes (12): ref_node_child_process, ref_node_module, result, extractMedia(), ffmpegBinary(), NoVideoStreamError, run(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_media_video_match_audiosamplerate (+4 more)

### Community 39 - "build-benchmark-v2.mjs"
Cohesion: 0.21
Nodes (13): buildLegacyCase(), buildNewCase(), deriveHumanReviewOutcome(), HIGH_CATEGORIES, LEGACY_DIFFICULTY, main(), NEW_CASES, OUT (+5 more)

### Community 40 - "check-video-match.ts"
Cohesion: 0.18
Nodes (14): ext_src_lib_media_fingerprint_ts, build(), cases, contentKinds, describe(), dir, encode, Expectation (+6 more)

### Community 41 - "rag-ingest.mjs"
Cohesion: 0.17
Nodes (6): eciDir, embed(), files, getEmbeddingConfig(), rootDir, supabase

### Community 42 - "types.ts"
Cohesion: 0.11
Nodes (17): AnalysisIssue, AnalysisReport, ClientAccount, ClientLifecycleStatus, ClientSubscriptionStatus, Creative, CreativeStatus, IntakeChannel (+9 more)

### Community 43 - "multimodal.ts"
Cohesion: 0.20
Nodes (15): ref_google_generative_ai, analyzeVideoScenes(), extractMultimodalContent(), GeminiFileManager, mimeTypeFor(), MultimodalExtraction, parseJsonResponse(), runGeminiOnFile() (+7 more)

### Community 44 - "e2e-cleanup.mjs"
Cohesion: 0.22
Nodes (10): ref_node_path, deleteFrom(), loadEnvFile(), organizationIds, parseEnvValue(), run(), state, statePath (+2 more)

### Community 45 - "whatsapp/webhook/route.ts"
Cohesion: 0.06
Nodes (40): ext_src_lib_creatives_ingest_ts, ext_src_lib_whatsapp_client_ts, buildTitle(), claimMessage(), dynamic, firstOrganizationAdmin(), handleMessage(), IntakeLink (+32 more)

### Community 46 - "test-gemini-video.mjs"
Cohesion: 0.22
Nodes (6): ref_node_os, addr, ENV_FILES, server, tempPath, videoBuffer

### Community 47 - "rag-evaluate.mjs"
Cohesion: 0.29
Nodes (5): evaluateCase(), includesAny(), rootDir, suite, supabase

### Community 48 - "forensics/actions.ts"
Cohesion: 0.14
Nodes (16): ext_src_lib_ai_forensics_ts, addOfficialHandle(), getString(), removeOfficialHandle(), runForensicsCheck(), CheckRow, dynamic, HandleRow (+8 more)

### Community 49 - "languages.ts"
Cohesion: 0.23
Nodes (10): isIndicLanguage(), languageByCode, languageByName, languageName(), languageNativeName(), resolveLanguage(), scriptRanges, SupportedLanguage (+2 more)

### Community 50 - "electrobun-bun.d.ts"
Cohesion: 0.29
Nodes (4): ApplicationMenuItemConfig, BrowserWindow, BrowserWindowOptions, electrobun/bun

### Community 51 - "env-loader.mjs"
Cohesion: 0.20
Nodes (13): ext_src_lib_ai_analyzer_ts, ref_node_http, loadProjectEnv(), parseEnvFile(), projectEnvFiles(), supportedEnvironments, assert(), expectedHighRiskCategories (+5 more)

### Community 52 - "ref_next"
Cohesion: 0.15
Nodes (6): ref_next, Content, dynamic, Match, NarrativeClaim, VerdictMatch

### Community 53 - "check-complaint-guardrails.ts"
Cohesion: 0.15
Nodes (11): allTypes, offending, populated, populatedPacket, populatedText, sparse, sparsePacket, sparseText (+3 more)

### Community 54 - "webmcp.d.ts"
Cohesion: 0.33
Nodes (4): Document, WebMcpInputSchema, WebMcpRegistrationOptions, WebMcpTool

### Community 55 - "instrumentation.ts"
Cohesion: 0.60
Nodes (4): ../sentry.edge.config, ../sentry.server.config, onRequestError, register()

### Community 56 - "report/page.tsx"
Cohesion: 0.19
Nodes (10): AnalysisRow, ContextLink, CreativeReportPage(), dynamic, HumanReview, issueRuleSource(), issueRuleTitle(), isVideoCreative() (+2 more)

### Community 58 - "complaints/actions.ts"
Cohesion: 0.21
Nodes (11): ext_src_lib_complaints_packet_ts, allowedComplaintTypes, createComplaintPacket(), firstOf(), ForensicsRow, getString(), updateComplaintStatus(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_complaints_packet_buildcomplaintpacket (+3 more)

### Community 60 - "platform-admin.ts"
Cohesion: 0.23
Nodes (9): ext_src_lib_supabase_admin_ts, dynamic, runtime, getPlatformAdminState(), getSuperAdminEmails(), isPlatformAdminEmail(), requirePlatformAdmin(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_auth_getcurrentusercontext (+1 more)

### Community 61 - "ext_src_components_setup_notice_tsx"
Cohesion: 0.20
Nodes (7): ext_src_components_setup_notice_tsx, dynamic, Incident, AuditLog, dynamic, VaultItem, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_components_badge_statusbadge

### Community 62 - "weekly-digest/route.ts"
Cohesion: 0.20
Nodes (10): ext_src_lib_creatives_risk_card_ts, ext_src_lib_reports_weekly_ts, dynamic, GET(), isAuthorized(), maxDuration, runtime, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_notifications_dispatch_dispatchnotifications (+2 more)

### Community 63 - "mcmc/page.tsx"
Cohesion: 0.25
Nodes (7): createMcmcItem(), getString(), updateMcmcStatus(), dynamic, McmcItem, statusOptions, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_types_mcmcstatus

### Community 64 - "video-comparison.ts"
Cohesion: 0.22
Nodes (9): ext_src_lib_ai_multimodal_ts, buildPrompt(), ComparisonDescription, describeVideoDifferences(), DifferenceNote, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_ai_multimodal_geminimodelname, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_ai_multimodal_runmultimediajsonprompt, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_media_video_match_comparisonresult (+1 more)

### Community 65 - "ext_src_lib_evidence_integrity_ts"
Cohesion: 0.22
Nodes (9): ext_src_lib_evidence_integrity_ts, CheckRow, getString(), issueCertificate(), users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_evidence_integrity_appendauditentry, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_evidence_integrity_generatecertificatecode, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_evidence_integrity_hashalgorithm, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_evidence_integrity_signaturealgorithm (+1 more)

### Community 66 - "overrides.ts"
Cohesion: 0.22
Nodes (8): extractOverrides(), HumanCorrection, ModelAssessment, Override, OverrideField, OverrideStats, riskRank, sameCategories()

### Community 67 - "ref_server_only"
Cohesion: 0.22
Nodes (3): ref_node_crypto, ref_server_only, CandidateMatch

### Community 68 - "monitoring-retention/route.ts"
Cohesion: 0.29
Nodes (7): ext_src_lib_monitoring_cron_check_in_ts, authorized(), dynamic, GET(), maxDuration, runtime, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_monitoring_cron_check_in_startcroncheckin

### Community 70 - "onboarding/actions.ts"
Cohesion: 0.64
Nodes (7): acceptInvitation(), audit(), createWorkspace(), declineInvitation(), fail(), getString(), requireAccount()

### Community 71 - "timing.ts"
Cohesion: 0.29
Nodes (5): AssessmentOutcome, AssessmentTiming, percentile(), summariseTimings(), TimingSummary

### Community 72 - "embeddings.ts"
Cohesion: 0.29
Nodes (4): ext_src_lib_ai_provider_config_ts, EmbeddingResponse, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_ai_provider_config_geteffectiveaiproviderconfig, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_ai_provider_config_openaicompatibleendpoint

### Community 73 - "handle-match.ts"
Cohesion: 0.43
Nodes (6): candidateTokens(), HandleMatch, matchOfficialHandle(), normalizeHandle(), OfficialHandle, withinOneEdit()

### Community 74 - "compliancePrompt.ts"
Cohesion: 0.60
Nodes (4): complianceExplanationPrompt, CompliancePromptContext, complianceSystemPrompt, createComplianceReviewPrompt()

### Community 75 - "src/proxy.ts"
Cohesion: 0.40
Nodes (3): ext_src_lib_supabase_proxy_ts, config, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_lib_supabase_proxy_updatesession

### Community 76 - "electrobun.config.ts"
Cohesion: 0.50
Nodes (3): ext_src_types_electrobun_d_ts, ref_package_json, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_types_electrobun_d_electrobunconfig

### Community 77 - "index.ts"
Cohesion: 0.50
Nodes (3): ext_src_types_electrobun_bun_d_ts, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_types_electrobun_bun_d_applicationmenu, users_mohitkoley_freeln_compilance_campaign_compliance_ai_desk_src_types_electrobun_bun_d_browserwindow

## Knowledge Gaps
- **397 isolated node(s):** `nextConfig`, `rootDir`, `SRC`, `OUT`, `source` (+392 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 703 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `getSupabase()` connect `eval-benchmark-v2.ts` to `ref_supabase_supabase_js`?**
  _High betweenness centrality (0.007) - this node is a cross-community bridge._
- **Why does `loadProjectEnv()` connect `env-loader.mjs` to `rag-ingest.mjs`, `check-env.mjs`, `eval-benchmark-v2.ts`, `rag-evaluate.mjs`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._
- **What connects `nextConfig`, `rootDir`, `SRC` to the rest of the system?**
  _397 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ext_src_lib_types_ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050505050505050504 - nodes in this community are weakly interconnected._
- **Should `super-admin/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07547169811320754 - nodes in this community are weakly interconnected._
- **Should `team/actions.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14666666666666667 - nodes in this community are weakly interconnected._
- **Should `packets/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1286549707602339 - nodes in this community are weakly interconnected._