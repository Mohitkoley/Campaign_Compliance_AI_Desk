-- ===========================================================================
-- VERIFICATION — run this AFTER 0006, on each project.
-- Read-only. Expect: 10 new tables OK, 7 new creatives columns OK,
-- policy count 25, rls_enabled 10.
-- ===========================================================================

select 'new table' as kind, t.name as object,
       case when to_regclass('public.' || t.name) is not null
            then 'OK' else 'MISSING' end as status
from (values
  ('creative_batches'), ('whatsapp_intake_links'), ('whatsapp_messages'),
  ('mcmc_packets'), ('notification_rules'), ('notification_deliveries'),
  ('official_handles'), ('media_forensics_checks'), ('label_fix_assets'),
  ('weekly_digests')
) as t(name)

union all

select 'creatives column', c.name,
       case when exists (
         select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'creatives'
           and column_name = c.name
       ) then 'OK' else 'MISSING' end
from (values
  ('detected_language'), ('language_confidence'), ('extracted_text'),
  ('transcript'), ('english_gloss'), ('intake_channel'), ('batch_id')
) as c(name)

union all

select 'summary', 'rls_policies_created (expect 25)', count(*)::text
from pg_policies
where schemaname = 'public'
  and tablename in (
    'creative_batches', 'whatsapp_intake_links', 'whatsapp_messages',
    'mcmc_packets', 'notification_rules', 'notification_deliveries',
    'official_handles', 'media_forensics_checks', 'label_fix_assets',
    'weekly_digests'
  )

union all

select 'summary', 'rls_enabled_tables (expect 10)', count(*)::text
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relrowsecurity
  and c.relname in (
    'creative_batches', 'whatsapp_intake_links', 'whatsapp_messages',
    'mcmc_packets', 'notification_rules', 'notification_deliveries',
    'official_handles', 'media_forensics_checks', 'label_fix_assets',
    'weekly_digests'
  )

order by 1, 2;
