# Migration checks

Read-only SQL run by hand in the Supabase SQL Editor, before and after applying
a migration. These are deliberately kept out of `supabase/migrations/` so the
Supabase CLI never tries to apply them.

## Applying migration 0006

Run these in order, on one project at a time, development before production.

| Step | File | What it does |
| --- | --- | --- |
| 1 | `supabase/checks/0006_preflight.sql` | Confirms the tables, functions, and storage bucket that 0006 depends on already exist. Read-only. |
| 2 | `supabase/migrations/0006_growth_features.sql` | The migration. Creates 10 tables, adds 7 columns to `creatives`, sets up 25 RLS policies. |
| 3 | `supabase/checks/0006_verify.sql` | Confirms everything landed. Read-only. |

Every row of step 1 must read `OK`. A `MISSING` row means that project has not
had migrations 0001-0005 applied, and 0006 will fail part-way through.

Step 3 should report 10 new tables `OK`, 7 `creatives` columns `OK`,
`rls_policies_created` of 25, and `rls_enabled_tables` of 10.

Migration 0006 is safe to re-run: every policy drops before it is created, and
tables, columns, indexes, and constraints are all created conditionally. If
step 2 fails part-way, fix the cause and run the whole file again.
