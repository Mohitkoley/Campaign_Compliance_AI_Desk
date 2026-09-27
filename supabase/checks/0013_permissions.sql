-- Read-only permission audit. Run with the Supabase SQL Editor after 0013.
-- Row isolation still needs an authenticated-user test with two test users;
-- this check catches missing RLS, grants, and policies before that test.

select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       has_table_privilege('anon', 'public.' || c.relname, 'select') as anon_select,
       has_table_privilege('authenticated', 'public.' || c.relname, 'select') as authenticated_select,
       count(p.policyname)::integer as policy_count
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
where n.nspname = 'public'
  and c.relname in ('monitoring_sources', 'observed_public_content', 'public_content_claims',
    'monitoring_incidents', 'monitoring_verdicts', 'monitoring_verdict_matches',
    'monitoring_ingestion_runs', 'monitoring_retention_settings')
group by c.relname, c.relrowsecurity
order by c.relname;

select routine_schema, routine_name,
       has_function_privilege('anon', routine_schema || '.' || routine_name || '(uuid)', 'execute') as anon_execute,
       has_function_privilege('authenticated', routine_schema || '.' || routine_name || '(uuid)', 'execute') as authenticated_execute
from information_schema.routines
where routine_schema = 'public'
  and routine_name = 'run_monitoring_retention';
