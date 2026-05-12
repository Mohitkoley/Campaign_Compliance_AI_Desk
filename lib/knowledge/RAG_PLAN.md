# Supabase RAG Plan

This is the durable implementation note for Campaign Compliance AI Desk RAG. Supabase is the source of truth for knowledge sources, chunks, embeddings, analysis context links, eval cases, eval runs, and eval results.

## Architecture

- Keep Next.js on Vercel and keep Supabase as the backend.
- Use Supabase Postgres with `pgvector` for semantic retrieval.
- Use OpenAI `text-embedding-3-small` by default; embeddings are 1536 dimensions.
- Store ECI resources as global authenticated knowledge.
- Store future party/client resources with `organization_id` and enforce RLS.
- Run ingestion and eval scripts only from server/local environments with `SUPABASE_SERVICE_ROLE_KEY`.
- Never expose `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, or model configuration through `NEXT_PUBLIC_*`.

## Schema

Migration `0003_supabase_rag.sql` adds:

- `knowledge_sources`: one row per source document.
- `knowledge_chunks`: markdown chunks with metadata, tags, priority, checksum, and vector embedding.
- `analysis_context_links`: traceability from each saved analysis report to retrieved chunks.
- `compliance_eval_cases`: imported from `lib/evals/compliance-test-cases.json`.
- `compliance_eval_runs`: one row per eval execution.
- `compliance_eval_results`: per-case expected vs actual output.
- `match_compliance_chunks`: RPC for vector similarity search with source/org/tag filters.

## Ingestion

Run:

```bash
npm run rag:ingest
```

Select the target environment explicitly when needed:

```bash
APP_ENV=development npm run rag:ingest
APP_ENV=production npm run rag:ingest
```

Required env:

```bash
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
```

The script reads `resources/eci/*.md`, chunks by markdown heading, tags each chunk, generates embeddings, and stores the source/chunk rows in Supabase. Re-running the script updates the source row and replaces its chunks.

## Runtime Retrieval

Creative submission calls `analyzeCreative()` in `src/lib/ai/analyzer.ts`.

Flow:

1. Build a query from creative title, raw text, source type, and file presence.
2. Generate a query embedding if `OPENAI_API_KEY` is configured.
3. Call `match_compliance_chunks` for ECI plus org-scoped party/client chunks.
4. Fall back to keyword retrieval if embeddings/RPC are unavailable.
5. Inject retrieved context into the compliance prompt.
6. Use OpenAI structured output if configured; otherwise use deterministic mock analysis.
7. Save the validated report to `analysis_results`.
8. Save citation links to `analysis_context_links`.

## Eval Workflow

Run:

```bash
npm run rag:evaluate
```

The eval script uses the same environment loader as ingestion, so it reads `.env.development.local` for development runs and `.env.production.local` for production runs when `APP_ENV` is set.

The script imports the JSON test cases, creates an eval run, stores per-case results, and records pass-rate metrics. It currently uses a deterministic baseline so eval storage works without paid model calls. Later it can call the full RAG analyzer.

## Safety Rules

- Reports are AI-assisted risk reviews only, never legal approval.
- Retrieved context must be shown as citation support, not final legal authority.
- Human legal/compliance review remains required before publishing or filing complaints.
- No voter targeting, persuasion scoring, fake news generation, deepfake creation, spam automation, or voter suppression features.

## Free-Tier Notes

The Supabase free tier is suitable for the initial ECI corpus and small eval history. Keep evidence files small, avoid heavy eval schedules, and upgrade before using this as a production legal evidence archive.
