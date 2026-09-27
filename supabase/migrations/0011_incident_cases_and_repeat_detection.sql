-- Incident cases, deterministic repeat detection, and monitoring triage.

create extension if not exists pg_trgm with schema extensions;

alter table public.observed_public_content
  add column if not exists caption_normalized text,
  add column if not exists caption_hash text;

create index if not exists observed_public_content_caption_hash_idx
on public.observed_public_content (organization_id, caption_hash)
where caption_hash is not null;

create index if not exists observed_public_content_caption_trgm_idx
on public.observed_public_content
using gin (caption_normalized extensions.gin_trgm_ops)
where caption_normalized is not null;

create table if not exists public.monitoring_incidents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  opened_by uuid references auth.users(id) on delete set null,
  title text not null,
  summary text,
  status text not null default 'open'
    check (status in ('open', 'investigating', 'awaiting_evidence', 'legal_review', 'closed')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'urgent')),
  assigned_to uuid references auth.users(id) on delete set null,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.monitoring_incident_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null references public.monitoring_incidents(id) on delete cascade,
  entity_type text not null
    check (entity_type in ('observed_public_content', 'public_content_claim', 'evidence_item', 'media_forensics_check', 'video_comparison', 'complaint_packet', 'monitoring_match')),
  entity_id uuid not null,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (incident_id, entity_type, entity_id)
);

create table if not exists public.monitoring_case_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid not null references public.monitoring_incidents(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_name text,
  author_role text,
  note text not null,
  evidence_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.monitoring_matches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  content_one_id uuid not null references public.observed_public_content(id) on delete cascade,
  content_two_id uuid not null references public.observed_public_content(id) on delete cascade,
  match_method text not null
    check (match_method in ('exact_url', 'exact_caption', 'trigram_caption', 'exact_media_url', 'image_hash', 'video_fingerprint', 'semantic_caption')),
  score numeric(5,4) not null check (score >= 0 and score <= 1),
  match_status text not null default 'suggested'
    check (match_status in ('suggested', 'confirmed', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (content_one_id <> content_two_id),
  unique (content_one_id, content_two_id, match_method)
);

drop trigger if exists monitoring_incidents_set_updated_at on public.monitoring_incidents;
create trigger monitoring_incidents_set_updated_at
before update on public.monitoring_incidents
for each row execute function public.set_updated_at();

create index if not exists monitoring_incidents_org_status_idx
on public.monitoring_incidents (organization_id, status, priority, updated_at desc);

create index if not exists monitoring_incident_items_incident_idx
on public.monitoring_incident_items (incident_id, created_at asc);

create index if not exists monitoring_case_notes_incident_idx
on public.monitoring_case_notes (incident_id, created_at asc);

create index if not exists monitoring_matches_org_status_idx
on public.monitoring_matches (organization_id, match_status, created_at desc);

alter table public.monitoring_incidents enable row level security;
alter table public.monitoring_incident_items enable row level security;
alter table public.monitoring_case_notes enable row level security;
alter table public.monitoring_matches enable row level security;

create policy "members can read monitoring incidents"
on public.monitoring_incidents for select to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert monitoring incidents"
on public.monitoring_incidents for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "editors can update monitoring incidents"
on public.monitoring_incidents for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read monitoring incident items"
on public.monitoring_incident_items for select to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert monitoring incident items"
on public.monitoring_incident_items for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read monitoring case notes"
on public.monitoring_case_notes for select to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert monitoring case notes"
on public.monitoring_case_notes for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read monitoring matches"
on public.monitoring_matches for select to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can update monitoring matches"
on public.monitoring_matches for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create or replace function public.find_public_content_candidates(
  p_organization_id uuid,
  p_content_id uuid,
  p_caption_normalized text,
  p_caption_hash text,
  p_source_url text,
  p_limit integer default 20
)
returns table (candidate_id uuid, match_method text, score numeric)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with candidates as (
    select
      content.id,
      case
        when p_source_url is not null and content.source_url = p_source_url then 'exact_url'
        when p_caption_hash is not null and content.caption_hash = p_caption_hash then 'exact_caption'
        else 'trigram_caption'
      end as method,
      case
        when p_source_url is not null and content.source_url = p_source_url then 1::numeric
        when p_caption_hash is not null and content.caption_hash = p_caption_hash then 1::numeric
        else extensions.similarity(content.caption_normalized, p_caption_normalized)::numeric
      end as candidate_score
    from public.observed_public_content content
    where content.organization_id = p_organization_id
      and content.id <> p_content_id
      and (
        (p_source_url is not null and content.source_url = p_source_url)
        or (p_caption_hash is not null and content.caption_hash = p_caption_hash)
        or (
          p_caption_normalized is not null
          and content.caption_normalized is not null
          and extensions.similarity(content.caption_normalized, p_caption_normalized) >= 0.68
        )
      )
  )
  select id, method, least(candidate_score, 1::numeric)
  from candidates
  order by candidate_score desc
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.monitoring_triage_counts(p_organization_id uuid)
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
    (select count(*) from public.observed_public_content where organization_id = p_organization_id and observed_at >= now() - interval '24 hours'),
    (select count(*) from public.public_content_claims where organization_id = p_organization_id and review_status = 'pending_review'),
    (select count(*) from public.monitoring_matches where organization_id = p_organization_id and match_status = 'suggested'),
    (select count(*) from public.monitoring_incidents where organization_id = p_organization_id and status <> 'closed');
$$;

alter table public.notification_rules
  drop constraint if exists notification_rules_event_type_check;

alter table public.notification_rules
  add constraint notification_rules_event_type_check
  check (event_type in (
    'analysis_completed', 'forensics_completed', 'weekly_digest',
    'monitoring_match_detected', 'monitoring_incident_opened', 'monitoring_incident_escalated'
  ));
