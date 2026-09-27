-- Soft deletion for monitoring records. Evidence and audit trails remain intact.

alter table public.monitoring_sources add column if not exists archived_at timestamptz;
alter table public.monitoring_sources add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.public_content_claims add column if not exists archived_at timestamptz;
alter table public.public_content_claims add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.monitoring_incidents add column if not exists archived_at timestamptz;
alter table public.monitoring_incidents add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.monitoring_verdicts add column if not exists archived_at timestamptz;
alter table public.monitoring_verdicts add column if not exists archived_by uuid references auth.users(id) on delete set null;
alter table public.monitoring_response_drafts add column if not exists archived_at timestamptz;
alter table public.monitoring_response_drafts add column if not exists archived_by uuid references auth.users(id) on delete set null;

create index if not exists monitoring_sources_active_unarchived_idx
on public.monitoring_sources (organization_id, active, created_at desc) where archived_at is null;
create index if not exists public_content_claims_unarchived_idx
on public.public_content_claims (organization_id, review_status, created_at desc) where archived_at is null;
create index if not exists monitoring_incidents_unarchived_idx
on public.monitoring_incidents (organization_id, status, updated_at desc) where archived_at is null;
create index if not exists monitoring_verdicts_unarchived_idx
on public.monitoring_verdicts (organization_id, review_status, updated_at desc) where archived_at is null;
create index if not exists monitoring_response_drafts_unarchived_idx
on public.monitoring_response_drafts (organization_id, status, updated_at desc) where archived_at is null;

drop function if exists public.monitoring_triage_counts(uuid);

create function public.monitoring_triage_counts(p_organization_id uuid)
returns table (
  new_public_posts bigint,
  pending_claims bigint,
  suggested_matches bigint,
  open_incidents bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    (select count(*) from public.observed_public_content
      where organization_id = p_organization_id
        and observed_at >= now() - interval '24 hours'),
    (select count(*) from public.public_content_claims
      where organization_id = p_organization_id
        and review_status = 'pending_review'
        and archived_at is null),
    (select count(*) from public.monitoring_matches
      where organization_id = p_organization_id
        and match_status = 'suggested'),
    (select count(*) from public.monitoring_incidents
      where organization_id = p_organization_id
        and status <> 'closed'
        and archived_at is null);
$$;
