-- Read-only verification for reliability, permissions, and retention controls.
select 'table' as kind, table_name as object,
       case when to_regclass('public.' || table_name) is not null then 'OK' else 'MISSING' end as status
from (values
  ('monitoring_ingestion_runs'),
  ('monitoring_retention_settings'),
  ('monitoring_retention_runs')
) as required(table_name)
union all
select 'rls', c.relname,
       case when c.relrowsecurity then 'OK' else 'MISSING' end
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('monitoring_ingestion_runs', 'monitoring_retention_settings', 'monitoring_retention_runs')
union all
select 'policy', tablename, count(*)::text
from pg_policies
where schemaname = 'public'
  and tablename in ('monitoring_ingestion_runs', 'monitoring_retention_settings', 'monitoring_retention_runs')
group by tablename
order by 1, 2;
