# E2E Test Report

## Automation Stack

- Runner: Playwright Test
- App target: Next.js dev server at `http://127.0.0.1:3100`
- Data target: Supabase development project only
- Reports:
  - `playwright-report/index.html`
  - `test-results/e2e-results.json`
  - `test-results/e2e-junit.xml`
- Last local verification: `npm run test:e2e` passed 12/12 on the development Supabase target.

## Safety Model

The runner loads `.env`, `.env.development`, `.env.development.local`, `.env.e2e`, and `.env.e2e.local`, with later files overriding earlier files. It refuses to run when `APP_ENV=production` or when `NEXT_PUBLIC_SUPABASE_URL` points at the known production Supabase project.

By default, E2E also clears live AI provider keys in the Playwright process so creative analysis uses the deterministic mock analyzer. Set `E2E_USE_REAL_AI=1` only when intentionally testing provider-backed analysis.

## Commands

```bash
PATH=/opt/homebrew/bin:/usr/local/bin:$PATH npm run e2e:install
PATH=/opt/homebrew/bin:/usr/local/bin:$PATH npm run test:e2e
PATH=/opt/homebrew/bin:/usr/local/bin:$PATH npm run test:e2e:report
PATH=/opt/homebrew/bin:/usr/local/bin:$PATH npm run e2e:cleanup
```

Use `.env.e2e.local` for local overrides. `SUPABASE_SERVICE_ROLE_KEY` is recommended because it lets the setup create confirmed disposable users and lets cleanup remove test users and organizations.

If another Next dev server is already running for this repo, stop it before running E2E. Next keeps a per-repo dev-server lock, so Playwright must be allowed to start the server with the E2E environment.

## Current Coverage

- Auth route protection, sign-in state, and sign-out.
- Authenticated app shell navigation across dashboard, creative checker, MCMC, help, evidence, vault, and settings.
- Creative submission, report rendering, RAG citation/fallback rendering, human review, vault records, and audit logs.
- MCMC checklist creation, status update, vault records, and audit logs.
- Evidence packet creation, vault records, and audit logs.
- Profile update persistence.
- Help guide and official resource links.
- Platform super-admin package, client, subscription, payment, and CRM-note workflow when service-role seeding is available.

## Known Limits

- The suite targets the browser workflow and key persisted side effects; it is not a replacement for low-level unit tests around AI prompt schemas or Supabase RLS policies.
- File upload paths are covered by the forms and helper components, but the default deterministic suite uses text/URL workflows to avoid storing binary fixtures.
- Platform super-admin tests are skipped when a development service-role key is unavailable.
- Generated reports and traces are ignored by git; keep them as local or CI artifacts.
