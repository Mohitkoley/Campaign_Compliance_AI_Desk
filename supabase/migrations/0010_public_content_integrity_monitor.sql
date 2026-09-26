-- Public Content Integrity Monitor
--
-- This is a defensive evidence workflow. It records publicly accessible
-- content and claims for human review; it does not label people, infer intent,
-- or automate reports, takedowns, or political outreach.

create table if not exists public.monitoring_sources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  name text not null,
  platform text not null,
  query_description text,
  apify_task_id text not null,
  active boolean not null default true,
  public_only boolean not null default true check (public_only = true),
  retention_days integer not null default 30 check (retention_days between 7 and 90),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, apify_task_id)
);

create table if not exists public.observed_public_content (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  monitoring_source_id uuid not null references public.monitoring_sources(id) on delete cascade,
  external_key text not null,
  platform text not null,
  source_url text,
  public_handle text,
  content_type text not null default 'post'
    check (content_type in ('post', 'image', 'video', 'meme', 'article', 'other')),
  caption text,
  media_urls jsonb not null default '[]'::jsonb,
  engagement_summary jsonb not null default '{}'::jsonb,
  source_metadata jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (monitoring_source_id, external_key)
);

create table if not exists public.public_content_claims (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  observed_content_id uuid not null references public.observed_public_content(id) on delete cascade,
  claim_text text not null,
  assessment text not null default 'unassessed'
    check (assessment in ('unassessed', 'supported', 'contradicted', 'insufficient_evidence', 'not_checkable')),
  review_status text not null default 'pending_review'
    check (review_status in ('pending_review', 'reviewed', 'escalated', 'closed')),
  human_review_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (observed_content_id, claim_text)
);

create table if not exists public.public_content_claim_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  claim_id uuid not null references public.public_content_claims(id) on delete cascade,
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewer_name text,
  reviewer_role text,
  assessment text not null
    check (assessment in ('supported', 'contradicted', 'insufficient_evidence', 'not_checkable')),
  review_status text not null
    check (review_status in ('reviewed', 'escalated', 'closed')),
  notes text not null,
  evidence_urls jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create trigger monitoring_sources_set_updated_at
before update on public.monitoring_sources
for each row execute function public.set_updated_at();

create trigger public_content_claims_set_updated_at
before update on public.public_content_claims
for each row execute function public.set_updated_at();

create index if not exists monitoring_sources_org_active_idx
on public.monitoring_sources (organization_id, active, created_at desc);

create index if not exists observed_public_content_org_observed_idx
on public.observed_public_content (organization_id, observed_at desc);

create index if not exists public_content_claims_org_status_idx
on public.public_content_claims (organization_id, review_status, created_at desc);

create index if not exists public_content_claim_reviews_claim_idx
on public.public_content_claim_reviews (claim_id, created_at desc);

alter table public.monitoring_sources enable row level security;
alter table public.observed_public_content enable row level security;
alter table public.public_content_claims enable row level security;
alter table public.public_content_claim_reviews enable row level security;

create policy "members can read monitoring sources"
on public.monitoring_sources for select to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert monitoring sources"
on public.monitoring_sources for insert to authenticated
with check (
  organization_id = private.current_organization_id()
  and created_by = auth.uid()
  and private.can_edit()
);

create policy "editors can update monitoring sources"
on public.monitoring_sources for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read observed public content"
on public.observed_public_content for select to authenticated
using (organization_id = private.current_organization_id());

create policy "members can read public content claims"
on public.public_content_claims for select to authenticated
using (organization_id = private.current_organization_id());

create policy "members can read public content claim reviews"
on public.public_content_claim_reviews for select to authenticated
using (organization_id = private.current_organization_id());

create policy "reviewers can insert public content claim reviews"
on public.public_content_claim_reviews for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "reviewers can update public content claims"
on public.public_content_claims for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());
