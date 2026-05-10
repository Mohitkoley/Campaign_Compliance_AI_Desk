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

Copy env values:

```bash
cp .env.example .env.local
```

Create a Supabase project, then set:

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
```

Apply the database migrations in `supabase/migrations/` using the Supabase SQL editor, connector, or Supabase CLI.

Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Supabase Notes

- The migration creates organization-scoped tables, RLS policies, a private `campaign-assets` Storage bucket, and an Auth signup trigger.
- New users get their own organization and an `admin` profile by default.
- RLS limits reads and writes to the user's organization.
- Roles are stored in `profiles`, not user-editable metadata.
- Storage files are private and stored under the organization ID prefix.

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

Set these variables for Production, Preview, and Development:

```bash
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

Future server-only variables, such as `SUPABASE_SERVICE_ROLE_KEY` or `OPENAI_API_KEY`, must not use the `NEXT_PUBLIC_` prefix.

## Safety Boundary

Every report must be treated as AI-assisted risk detection only:

> Human legal/compliance review is required before publishing, filing complaints, or taking legal action.

Do not position this app as political persuasion, voter targeting, automated campaigning, deepfake generation, or legal approval.

## Useful Scripts

```bash
npm run lint
npm run typecheck
npm run build
npm run rag:ingest
npm run rag:evaluate
```
