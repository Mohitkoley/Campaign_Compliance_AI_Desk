# Campaign Compliance AI Desk - Project Report

Generated: 2026-08-08

## Executive Summary

Campaign Compliance AI Desk is a Next.js 16 and Supabase application for AI-assisted political campaign compliance review. The product helps campaign teams submit creatives, receive structured risk reports, track MCMC workflow status, record suspicious-content evidence, preserve audit-ready vault records, and route decisions through human review.

The system is intentionally bounded as a compliance and record-keeping tool. It does not implement voter manipulation, persuasion scoring, caste/religion targeting, spam automation, deepfake generation, or legal approval claims. The visible product copy and AI prompts reinforce that outputs are risk detection only and require human legal/compliance review before publishing or action.

## Technology Stack

- Frontend and backend: Next.js App Router, React 19, TypeScript, Server Actions
- Styling and UI: Tailwind CSS 4, lucide-react icons, shared app shell/components
- Data platform: Supabase Auth, Postgres, RLS, private Storage, pgvector
- AI integrations: OpenAI-compatible chat/completions, embeddings, Gemini video analysis path, deterministic mock fallback
- Testing and validation: Playwright E2E, TypeScript build, env validation scripts
- Desktop wrapper: Electrobun shell that loads the web app URL
- Knowledge tooling: Graphify code and document graph in `graphify-out/`

## Core Product Modules

- Creative Compliance Checker: upload or paste campaign content, run AI-assisted analysis, store reports, link retrieved compliance context, and write vault/audit records.
- MCMC Checklist Helper: track pre-certification items, platforms, publish dates, candidate/party metadata, expenditure notes, and workflow status.
- Fake Content Evidence Desk: store URLs, screenshots, media, documents, notes, and cautious risk classifications for suspected manipulated content.
- Evidence Vault: preserve report and evidence records for later audit.
- Human Review Workflow: approve, reject, request revision, or route a creative to legal review.
- Super Admin: platform-level client, package, subscription, payment, CRM, renewal, health, and AI provider configuration management.
- Help and Settings: compliance guidance and runtime AI/provider configuration surfaces.

## Architecture

The app uses server-rendered routes and Server Actions for mutations. Auth and organization context are centralized through `requireUser`, while platform-level administration uses `requirePlatformAdmin` and a Supabase service-role admin client. Normal product routes remain scoped by Supabase RLS and organization membership.

The main AI flow starts in `src/app/creatives/new/actions.ts`. A submitted creative is inserted into `creatives`, analyzed by `analyzeCreative`, persisted into `analysis_results`, linked to any retrieved RAG context through `analysis_context_links`, and then recorded in `audit_logs` and `vault_items`.

For video creatives, the action creates a short-lived signed Storage URL and passes it into the analyzer. `src/lib/ai/analyzer.ts` can use Gemini multimodal analysis first, then feed the extracted video context into the existing compliance prompt and RAG-backed analysis flow. If configured AI analysis is unavailable or fails, the app falls back to the deterministic mock analyzer.

## Data Model

Base migration `0001_campaign_compliance_ai_desk.sql` creates organization-scoped tables for:

- `organizations`, `profiles`
- `creatives`, `analysis_results`, `human_reviews`
- `mcmc_items`, `evidence_items`, `vault_items`, `audit_logs`

Later migrations add platform admin/client management, Supabase RAG with pgvector, AI provider settings, and video upload support. Private Storage uses the `campaign-assets` bucket, with paths scoped under organization and user identifiers.

## Compliance Knowledge

The repository includes ECI summary resources under `resources/eci/` for:

- Model Code of Conduct
- AI/synthetic-content labelling
- MCMC pre-certification
- Responsible social media use

`lib/knowledge/RAG_PLAN.md` and the RAG scripts define ingestion, retrieval, citation, and evaluation workflows. The semantic graph links the product modules to these compliance resources and to the RAG evaluation improvement notes.

## Graphify Results

Graphify scanned 101 supported files, about 55,363 words. One sensitive file was skipped. The generated graph contains 251 nodes, 329 graph edges, and 51 communities.

Main communities:

- AI RAG Analysis
- User Workflows
- Environment Testing
- Graphify Tooling
- Platform Admin
- Auth Supabase
- Product Compliance
- AI Provider Config
- E2E Setup
- Creative Evidence Actions

Graphify benchmark:

- Naive corpus context: about 73,817 tokens
- Average graph query cost: about 1,036 tokens
- Estimated reduction: 71.3x fewer tokens per query

Outputs:

- `graphify-out/GRAPH_REPORT.md`
- `graphify-out/graph.json`
- `graphify-out/graph.html`

## Verification

Completed:

- `npm run build` passed.
- Production server started on `http://127.0.0.1:3300`.
- `curl -I http://127.0.0.1:3300/login` returned `200 OK`.
- Login page screenshot captured at `test-results/project-report-login.png`.
- Graphify AST plus semantic graph generated successfully.

Observed issue:

- An existing dev server on `http://localhost:3200` was already running under PID 14532, but `/` and `/login` did not return within 10 seconds. Its `.next/dev/logs/next-development.log` showed an uncaught `write EPIPE`. I did not kill or restart that user-owned process; I used a separate production server on port 3300 for verification.

## Current Status

The project builds successfully and the production login route renders correctly. The core architecture is coherent: product workflows are organized around compliance review, Supabase RLS, auditable records, RAG-backed AI context, and human-review boundaries. The main operational item to follow up is the stuck existing dev server on port 3200.
