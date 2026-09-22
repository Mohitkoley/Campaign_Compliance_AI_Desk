-- ===========================================================================
-- PRE-FLIGHT CHECK — run this FIRST, on each project, before 0006.
-- Read-only. Changes nothing.
--
-- Migration 0006 builds on objects created by migrations 0001-0005.
-- Every row below must say OK. If anything says MISSING, STOP and apply the
-- earlier migrations to that project first.
-- ===========================================================================

select 'table' as kind, t.name as object,
       case when to_regclass('public.' || t.name) is not null
            then 'OK' else 'MISSING' end as status
from (values
  ('organizations'), ('profiles'), ('creatives'), ('analysis_results'),
  ('human_reviews'), ('mcmc_items'), ('evidence_items'), ('vault_items'),
  ('audit_logs')
) as t(name)

union all

select 'function', f.name,
       case when exists (
         select 1 from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
         where n.nspname || '.' || p.proname = f.name
       ) then 'OK' else 'MISSING' end
from (values
  ('private.current_organization_id'),
  ('private.can_edit'),
  ('public.set_updated_at')
) as f(name)

union all

select 'storage bucket', 'campaign-assets',
       case when exists (select 1 from storage.buckets where id = 'campaign-assets')
            then 'OK' else 'MISSING' end

order by 1, 2;
