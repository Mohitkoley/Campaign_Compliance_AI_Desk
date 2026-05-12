# Campaign Compliance AI Desk

Next.js + Supabase MVP for AI-assisted campaign creative compliance workflows:

- Creative Compliance Checker with mock structured risk reports
- MCMC Checklist Helper
- Fake Content Evidence Desk
- Evidence Vault and immutable audit logs
- Human review workflow for approval, rejection, revision, and legal review

The product is intentionally limited to compliance review and record keeping. It does not implement voter manipulation, persuasion scoring, caste/religion targeting, spam automation, deepfake generation, or claims of legal approval.

## Stack

- Next.js App Router with TypeScript
- Tailwind CSS
- Supabase Auth, Postgres, RLS, private Storage, and Vector (`pgvector`)
- Server Actions for workflow mutations
- Vercel-ready environment configuration

## Local Setup

Install dependencies:

```bash
npm install
```

Copy development env values:

```bash
cp .env.development.example .env.development.local
```

Create or choose a Supabase development project or branch, then set:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

Apply the database migrations in `supabase/migrations/` using the Supabase SQL editor, connector, or Supabase CLI.

Validate the environment before starting the app:

```bash
npm run env:check:development
```

Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Desktop Wrapper

This repo also includes an Electrobun desktop wrapper. It opens the live Next.js app in a native desktop window so server actions, Supabase SSR, cookies, redirects, and dynamic pages continue to run through the web app.

Install dependencies, start the Next.js app, then launch the desktop shell from a second terminal:

```bash
npm install
npm run dev
npm run desktop:dev
```

By default the desktop wrapper loads `http://localhost:3000`. For canary or stable desktop builds, set `ELECTROBUN_APP_URL` to the deployed HTTPS app URL before building:

```bash
ELECTROBUN_APP_URL=https://your-deployed-app.example npm run desktop:build:stable
```

Useful desktop scripts:

```bash
npm run desktop:build:dev
npm run desktop:dev
npm run desktop:build:canary
npm run desktop:build:stable
```

## Graphify Workflow

This repo also includes a Graphify developer workflow for building a knowledge graph across the app code, scripts, planning docs, and compliance corpus. It is a local analysis tool only and does not change the Next.js runtime or Supabase schema.

Graphify currently requires Python 3.10+. The wrapper auto-detects a compatible local interpreter and installs into `.graphify-venv/`.
For markdown-heavy runs, Graphify also needs a provider key such as `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `MOONSHOT_API_KEY`, `GOOGLE_API_KEY`, or `GEMINI_API_KEY`. The wrapper loads non-empty values from `.env.local` and `.env` automatically.
If no provider key is available, the workflow falls back to a code-only graph so the AST-based architecture map still works.

Bootstrap Graphify and run the default repo analysis:

```bash
npm run graphify:install
npm run graphify
```

The wrapper stages a clean corpus from the repo into a hidden working area, then writes Graphify outputs to `graphify-out/`. The main outputs are:

```text
graphify-out/graph.json
graphify-out/graph.html
graphify-out/GRAPH_REPORT.md
```

Useful Graphify scripts:

```bash
npm run graphify
npm run graphify:code-only
npm run graphify:update
npm run graphify:wiki
npm run graphify:no-viz
npm run graphify:install-hook
```

Use `graphify:code-only` to force the local AST-only workflow even when provider keys are present. Use `graphify:update` after code changes to refresh the incremental graph without rerunning the full semantic extraction. If the compliance corpus or markdown docs change and you have a provider key configured, rerun `npm run graphify` for a fresh full extract. `graphify:wiki` adds agent-readable wiki pages under `graphify-out/wiki`. All Graphify artifacts are developer outputs and are ignored by git.

Run `npm run graphify:install-hook` to install a local `pre-push` hook. That hook refreshes the code-only graph, stages the tracked Graphify artifacts, creates a `chore: update graphify knowledge` commit when those artifacts changed, and stops the current push once so the next `git push` includes the fresh graph commit.

## Supabase Notes

- The migration creates organization-scoped tables, RLS policies, a private `campaign-assets` Storage bucket, and an Auth signup trigger.
- New users get their own organization and an `admin` profile by default.
- RLS limits reads and writes to the user's organization.
- Roles are stored in `profiles`, not user-editable metadata.
- Storage files are private and stored under the organization ID prefix.

## Environment Model

This project uses separate runtime files for development and production:

```text
.env.development.local  local development secrets, ignored by git
.env.production.local   local production smoke-test secrets, ignored by git
.env.development.example tracked development template
.env.production.example  tracked production template
```

Next.js automatically loads the matching `.env.*` files. The RAG scripts use the same order through `scripts/env-loader.mjs`, so `APP_ENV=production npm run rag:ingest` targets the production Supabase variables and `APP_ENV=development npm run rag:ingest` targets the development variables.

Development should point at a separate Supabase development project or Supabase branch. Production should point at the production Supabase project. Do not use the same `SUPABASE_SERVICE_ROLE_KEY` in both environments unless you intentionally want local scripts to mutate production data.

Current Supabase targets:

```text
Development: campaign-compliance-dev / lijlorazufnrezzgkrig
Production:  brainovatech / qyrhwrvllknglrxabcbk
```

The development project has the schema migrations applied, but the development `SUPABASE_SERVICE_ROLE_KEY` must be copied from the `campaign-compliance-dev` Supabase dashboard before super-admin writes or RAG ingestion can run against development. Until then, development uses the dev project URL and publishable key only.

## Supabase RAG

Migration `0003_supabase_rag.sql` enables Supabase `pgvector` and adds knowledge, citation, and eval tables. ECI knowledge is global to authenticated users; future party/client knowledge remains organization-scoped through RLS.

Required server-only env vars for ingestion and AI-backed retrieval:

```bash
SUPABASE_SERVICE_ROLE_KEY=...
OPENAI_API_KEY=...
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
OPENAI_ANALYSIS_MODEL=gpt-4o-mini
```

Ingest ECI markdown resources:

```bash
npm run rag:ingest
```

Run the compliance eval baseline and store results:

```bash
npm run rag:evaluate
```

The app falls back to deterministic mock analysis if OpenAI is not configured. Source citations appear on reports after ingestion and retrieval succeed.

## Super Admin

The `/super-admin` area is for platform-level client management across organizations. It tracks client accounts, subscription packages, subscriptions, payments, CRM notes, renewals, and account health.

Required server-only env vars:

```bash
SUPABASE_SERVICE_ROLE_KEY=...
SUPER_ADMIN_EMAILS=mohitkoley+campaigndesk@gmail.com
```

The service-role key must never be exposed with `NEXT_PUBLIC_`. Normal client routes still use the RLS-scoped Supabase SSR client.

## Vercel Deployment

Set these variables separately in Vercel for Development and Production:

```bash
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
SUPER_ADMIN_EMAILS
OPENAI_API_KEY
AIRFORCE_API_KEY
OAIBEST_API_KEY
OAIBEST_BASE_URL
OPENAI_EMBEDDING_MODEL
OPENAI_ANALYSIS_MODEL
```

Use Vercel environment scoping:

```bash
vercel env add NEXT_PUBLIC_SUPABASE_URL development
vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY development
vercel env add SUPABASE_SERVICE_ROLE_KEY development

vercel env add NEXT_PUBLIC_SUPABASE_URL production
vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY production
vercel env add SUPABASE_SERVICE_ROLE_KEY production
```

Local pulls use separate files:

```bash
npm run vercel:env:pull:development
npm run env:check:production
```

For local production smoke tests, create `.env.production.local` from `.env.production.example` using the same secure values configured in Vercel Production. In this linked Vercel project, production `vercel env pull` returns empty placeholders for secret values, so do not rely on it as the production secret source.

`NEXT_PUBLIC_*` variables are browser-visible. Server-only variables such as `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` must never use the `NEXT_PUBLIC_` prefix.

## Safety Boundary

Every report must be treated as AI-assisted risk detection only:

> Human legal/compliance review is required before publishing, filing complaints, or taking legal action.

Do not position this app as political persuasion, voter targeting, automated campaigning, deepfake generation, or legal approval.

## Useful Scripts

```bash
npm run lint
npm run typecheck
npm run build
npm run graphify
npm run graphify:update
npm run rag:ingest
npm run rag:evaluate
```
