-- Reliability, retention, and operational controls for public monitoring.

create table if not exists public.monitoring_ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  monitoring_source_id uuid not null references public.monitoring_sources(id) on delete cascade,
  actor_task_id text not null,
  dataset_id text not null,
  status text not null default 'started' check (status in ('started', 'completed', 'failed', 'duplicate')),
  items_received integer not null default 0,
  items_stored integer not null default 0,
  claims_extracted integer not null default 0,
  repeat_matches_found integer not null default 0,
  verdict_suggestions integer not null default 0,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (organization_id, dataset_id)
);

create table if not exists public.monitoring_retention_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  observed_content_days integer not null default 30 check (observed_content_days between 7 and 365),
  captured_media_days integer not null default 30 check (captured_media_days between 7 and 365),
  transcript_days integer not null default 90 check (transcript_days between 7 and 730),
  legal_hold boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.monitoring_retention_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  content_deleted integer not null default 0,
  media_deleted integer not null default 0,
  transcripts_deleted integer not null default 0,
  verdicts_expired integer not null default 0,
  skipped_for_legal_hold boolean not null default false,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists monitoring_ingestion_runs_source_started_idx
on public.monitoring_ingestion_runs (monitoring_source_id, started_at desc);

create index if not exists monitoring_retention_runs_org_started_idx
on public.monitoring_retention_runs (organization_id, started_at desc);

create trigger monitoring_retention_settings_set_updated_at
before update on public.monitoring_retention_settings
for each row execute function public.set_updated_at();

alter table public.monitoring_ingestion_runs enable row level security;
alter table public.monitoring_retention_settings enable row level security;
alter table public.monitoring_retention_runs enable row level security;

revoke all on public.monitoring_ingestion_runs, public.monitoring_retention_settings, public.monitoring_retention_runs from anon;
grant select on public.monitoring_ingestion_runs, public.monitoring_retention_settings, public.monitoring_retention_runs to authenticated;
grant insert, update on public.monitoring_retention_settings to authenticated;

create policy "members can read monitoring ingestion runs" on public.monitoring_ingestion_runs for select to authenticated
using (organization_id = private.current_organization_id());

create policy "managers can read retention settings" on public.monitoring_retention_settings for select to authenticated
using (organization_id = private.current_organization_id());
create policy "managers can update retention settings" on public.monitoring_retention_settings for update to authenticated
using (organization_id = private.current_organization_id() and private.current_role() in ('admin', 'manager'))
with check (organization_id = private.current_organization_id() and private.current_role() in ('admin', 'manager'));
create policy "managers can insert retention settings" on public.monitoring_retention_settings for insert to authenticated
with check (organization_id = private.current_organization_id() and private.current_role() in ('admin', 'manager'));

create policy "members can read retention runs" on public.monitoring_retention_runs for select to authenticated
using (organization_id = private.current_organization_id());

-- This is SECURITY INVOKER. The cron route calls it with service_role; browser
-- users cannot execute it because EXECUTE is revoked below.
create or replace function public.run_monitoring_retention(p_organization_id uuid)
returns table (content_deleted integer, media_deleted integer, transcripts_deleted integer, verdicts_expired integer, skipped_for_legal_hold boolean)
language plpgsql volatile security invoker set search_path = public, extensions as $$
declare
  settings public.monitoring_retention_settings%rowtype;
  content_count integer := 0;
  media_count integer := 0;
  transcript_count integer := 0;
  verdict_count integer := 0;
begin
  select * into settings from public.monitoring_retention_settings where organization_id = p_organization_id;
  if settings.legal_hold then
    return query select 0, 0, 0, 0, true;
    return;
  end if;

  delete from public.observed_public_content content
  where content.organization_id = p_organization_id
    and content.observed_at < now() - make_interval(days => coalesce(settings.observed_content_days, 30))
    and not exists (
      select 1 from public.monitoring_incident_items item
      where item.organization_id = p_organization_id
        and item.entity_type = 'observed_public_content'
        and item.entity_id = content.id
    )
    and not exists (
      select 1 from public.public_content_claims claim
      join public.monitoring_incident_items item on item.entity_type = 'public_content_claim' and item.entity_id = claim.id
      where claim.observed_content_id = content.id and item.organization_id = p_organization_id
    );
  get diagnostics content_count = row_count;

  update public.monitoring_verdicts
  set review_status = 'expired', updated_at = now()
  where organization_id = p_organization_id
    and review_status = 'approved'
    and expires_at is not null and expires_at <= now();
  get diagnostics verdict_count = row_count;

  return query select content_count, media_count, transcript_count, verdict_count, false;
end;
$$;

revoke execute on function public.run_monitoring_retention(uuid) from public, anon, authenticated;
