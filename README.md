# Campaign Compliance AI Desk

Next.js + Supabase MVP for AI-assisted campaign creative compliance workflows:

- Creative Compliance Checker with structured risk reports
- Vernacular analysis: on-screen text and speech read in the original language and script
- WhatsApp intake: forward a creative, get a risk card back
- Bulk upload for a week of creatives at once
- MCMC Checklist Helper and submission packet generator
- AI/synthetic label auto-fixer for images
- Fake Content Evidence Desk with manipulation and impersonation checks
- Video comparison: upload an original to find modified copies among preserved media, or compare an original with a copy directly, with timestamped cuts, insertions, reordering, speed changes, picture edits, and audio changes (`npm run check:video-match` verifies detection against synthetic edits)
- High-risk alerts over email, WhatsApp, or webhook
- Weekly manager summary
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

## WebMCP readiness

The authenticated workspace progressively exposes native [WebMCP](https://developer.chrome.com/docs/ai/webmcp/imperative-api) tools in supporting browsers. Browsers without WebMCP continue to work normally. The same command layer is also available in every signed-in screen through **Compliance Copilot** (`Cmd/Ctrl + K`). Copilot reads an RLS-scoped workspace snapshot and can respond with purpose-built metric, record, alert, or action interfaces. Selected workflows open in an embedded workspace beside the conversation, so users can submit forms, inspect records, and complete confirmations without leaving the chat. Conversation history is stored in Supabase and is private to the signed-in workspace member.

- `open_compliance_section` opens any allowed creative, MCMC, monitoring, evidence, reporting, settings, or administration workflow inside Copilot without modifying data.
- `ask_compliance_copilot` sends a task to the central assistant, which selects the appropriate dynamic interface and workflow.
- `get_compliance_workspace_capabilities` returns the routes and workflows available to the signed-in user.
- `get_dashboard_overview` is available only on the dashboard and returns the visible metrics and recent-creative statuses. Its output is marked as untrusted content because creative metadata can be user- or externally supplied.

WebMCP and Copilot can inspect, route, and prepare work. They do not silently create, change, delete, publish, or certify compliance records; consequential workflows remain authenticated and require human review and confirmation in the embedded UI. For a production rollout, enroll the deployed origin in Chrome's WebMCP origin trial while the API remains experimental.

## Remote MCP server

The app also exposes a stateless remote MCP endpoint at `/api/mcp`. It works
with MCP-compatible clients such as ChatGPT, Claude Desktop, Cursor, and
custom agents. A workspace admin creates a scoped, revocable token at
`/settings/mcp`; the plaintext token is shown once.

Remote MCP requires `SUPABASE_SERVICE_ROLE_KEY` on the server. The token table
is not exposed through the Supabase Data API. Every request is checked against
the token's workspace, owner, expiry, revocation state, and scopes.

Use the deployment's HTTPS URL in your client configuration:

```json
{
  "mcpServers": {
    "campaign-compliance": {
      "url": "https://your-deployment.example/api/mcp",
      "headers": {
        "Authorization": "Bearer ccai_mcp_your_token"
      }
    }
  }
}
```

Read tokens can retrieve the workspace overview, recent creatives, creative
reports, and MCMC items. Tokens with `mcp:write` can also create a text
creative and run an AI-assisted review. They cannot publish content, approve
MCMC work, change human-review decisions, delete records, or access another
workspace.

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

## Growth Features

### Public Content Integrity Monitor

The Public Content Integrity Monitor imports results from configured Apify tasks
that collect publicly accessible content. It stores a minimized record of the
post (URL, public handle, caption, media links, public engagement summary and
timestamps) and creates unassessed claim records for human review. It does not
profile people, infer coordination or intent, scrape private spaces, or send
automated reports/takedowns.

Apply migration `0010_public_content_integrity_monitor.sql`, then set:

```bash
APIFY_API_TOKEN=...
APIFY_WEBHOOK_SECRET=...
```

Create a source at `/monitoring` using its Apify task ID. Configure the task's
successful-run webhook to `POST /api/apify/webhook`, include `Authorization:
Bearer <APIFY_WEBHOOK_SECRET>`, and ensure its payload supplies `actorTaskId`
and `defaultDatasetId`. The app retrieves that dataset with its server-only
token and accepts only configured, active tasks.

For the first source, use the maintained
[`apify/facebook-posts-scraper`](https://apify.com/apify/facebook-posts-scraper)
Actor. Its task input and webhook setup are in
[`docs/APIFY_FACEBOOK_MONITOR.md`](docs/APIFY_FACEBOOK_MONITOR.md).

### Incident cases and triage

`/monitoring/triage` lists new content, unreviewed claims, suggested repeats,
and open incidents. A reviewer can confirm or reject each match, then open an
incident that links related posts, claims, existing evidence, media checks, and
case notes. The first repeat detector uses normalized caption hashes, matching
post URLs, and PostgreSQL trigram similarity, so it runs without another AI
API. Apply `0011_incident_cases_and_repeat_detection.sql` after `0010`.

Alert rules in Settings → Intake can now subscribe to repeated-content,
incident-opened, and incident-escalated events.

### Pilot operations and launch checks

Pitching and operational drafts are kept under [`docs/pitching`](docs/pitching):

- [`pricing-support-model.md`](docs/pitching/pricing-support-model.md)
- [`onboarding-checklist.md`](docs/pitching/onboarding-checklist.md)
- [`incident-response-sla.md`](docs/pitching/incident-response-sla.md)
- [`privacy-data-retention-policy-india.md`](docs/pitching/privacy-data-retention-policy-india.md)
- [`live-pilot-validation.md`](docs/pitching/live-pilot-validation.md)

The monitoring smoke suite is in [`e2e/monitoring.spec.ts`](e2e/monitoring.spec.ts).
Run it against a non-production Supabase project with:

```bash
E2E_BASE_URL=http://127.0.0.1:3100 npm run test:e2e -- e2e/monitoring.spec.ts
```

Set `E2E_APIFY_TASK_ID` and `E2E_APIFY_DATASET_ID` only when intentionally
running the live webhook smoke. Set `CRON_SECRET` to include the authorized
retention-cron check. The suite refuses production Supabase targets.

### Vernacular analysis

Images, PDFs, audio, and video are read before compliance reasoning: on-screen
text, speech, and an English gloss are extracted in the original script and
stored on the creative. Reports quote evidence in the original script and
return rewrite suggestions in both English and the creative's language. Set
`GEMINI_API_KEY` to enable extraction; without it the app falls back to the
submitted text.

### WhatsApp intake

Registered senders can forward a poster, reel, audio clip, PDF, or caption to
your WhatsApp Business number and receive a compliance risk card on the same
thread. Configure senders at `/settings/intake`, point the Meta Cloud API
webhook at `/api/whatsapp/webhook`, and set:

```bash
WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=...
WHATSAPP_APP_SECRET=...
NEXT_PUBLIC_APP_URL=https://your-deployment
```

Set `WHATSAPP_APP_SECRET` in production. Without it the webhook cannot verify
that a delivery came from Meta. Messages from unregistered numbers are logged
and refused.

### MCMC submission packets

`/mcmc/packets` assembles a pre-certification application from an analyzed
creative: applicant identification, the script in the publication language with
an English translation, the telecast plan, the expenditure statement under
Section 77(1), a checklist derived from the compliance report, and printable
declarations. Parties are routed to the State MCMC and contesting candidates to
the District MCMC.

The packet is prepared for human submission. It is not an ECI filing channel
and it certifies nothing.

### Alerts

Rules at `/settings/intake` send the risk card to email, WhatsApp, or a webhook
when a creative crosses a risk threshold, or whenever specific flags appear.
Every delivery is recorded. Email alerts need:

```bash
RESEND_API_KEY=...
ALERT_EMAIL_FROM=...
```

### Media forensics

`/evidence/forensics` assesses suspected manipulated media and impersonating
accounts, preserves the file with a SHA-256 hash, and records the result.
Outputs are deliberately indications, never verdicts: synthetic media detection
is unreliable, human review is always required, and the recommended actions are
verification and record-keeping steps rather than public accusations.

Register your real accounts under official handles so look-alike handles are
flagged. Only uploaded files are assessed; source URLs are recorded but never
fetched server-side.

### Bulk upload

`/creatives/bulk` analyzes up to 25 files in one submission through the same
ingest path as a single upload, reporting results highest risk first.

### AI label auto-fixer

`/creatives/[id]/label` renders a compliant AI/synthetic label onto an image
with a live preview and saves the publish-ready file to the vault beside the
original. Video and audio show the placement and timing requirements to apply
in an editing tool.

### Weekly manager summary

`/reports` shows the last seven days: creatives checked, risk split, how many
were stopped before publication, median turnaround, and breakdowns by channel,
language, and flag. `/api/cron/weekly-digest` emails it to organizations with
an active weekly digest rule and is scheduled by `vercel.json`. It requires:

```bash
CRON_SECRET=...
```

The route refuses to run when `CRON_SECRET` is unset.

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
