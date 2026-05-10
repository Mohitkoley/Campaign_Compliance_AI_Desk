create extension if not exists "pgcrypto";

create schema if not exists private;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text,
  role text not null default 'admin'
    check (role in ('admin', 'manager', 'reviewer', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.creatives (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text,
  description text,
  file_path text,
  file_type text,
  raw_text text,
  source_type text not null
    check (source_type in ('text', 'image', 'pdf', 'audio', 'video', 'screenshot')),
  language text,
  status text not null default 'draft'
    check (status in (
      'draft',
      'pending_ai_analysis',
      'ai_analysis_complete',
      'needs_human_review',
      'needs_legal_review',
      'approved',
      'rejected',
      'revision_required',
      'published',
      'archived'
    )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.analysis_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  creative_id uuid not null references public.creatives(id) on delete cascade,
  risk_level text not null check (risk_level in ('low', 'medium', 'high')),
  risk_categories jsonb not null default '[]'::jsonb,
  ai_label_required boolean not null default false,
  mcmc_review_likely_required boolean not null default false,
  issues jsonb not null default '[]'::jsonb,
  safe_rewrite_suggestions jsonb not null default '[]'::jsonb,
  human_review_required boolean not null default true,
  final_recommendation text not null,
  report jsonb not null,
  model_name text,
  prompt_version text,
  created_at timestamptz not null default now()
);

create table public.human_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  creative_id uuid not null references public.creatives(id) on delete cascade,
  reviewer_id uuid references auth.users(id) on delete set null,
  reviewer_name text,
  reviewer_role text,
  decision text not null
    check (decision in ('approved', 'rejected', 'needs_revision', 'legal_review')),
  notes text,
  created_at timestamptz not null default now()
);

create table public.mcmc_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  creative_id uuid references public.creatives(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  title text not null,
  platform text,
  publish_date timestamptz,
  candidate_party text,
  language text,
  target_geography text,
  approval_status text,
  rejection_reason text,
  expenditure_notes text,
  submitted_by text,
  approved_by text,
  status text not null default 'draft'
    check (status in (
      'draft',
      'needs_review',
      'mcmc_required',
      'submitted_to_mcmc',
      'approved',
      'published',
      'rejected',
      'needs_revision',
      'archived'
    )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.evidence_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  creative_id uuid references public.creatives(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  title text,
  source_url text,
  file_path text,
  evidence_type text not null
    check (evidence_type in ('screenshot', 'url', 'video', 'audio', 'document', 'report')),
  risk_classification text not null default 'Potentially manipulated / requires verification',
  notes text,
  created_at timestamptz not null default now()
);

create table public.vault_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  title text not null,
  record_type text not null,
  entity_type text,
  entity_id uuid,
  summary text,
  file_path text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function private.current_organization_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select organization_id
  from public.profiles
  where id = auth.uid()
$$;

create or replace function private.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role
  from public.profiles
  where id = auth.uid()
$$;

create or replace function private.can_edit()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_role() in ('admin', 'manager', 'reviewer'), false)
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger creatives_set_updated_at
before update on public.creatives
for each row execute function public.set_updated_at();

create trigger mcmc_items_set_updated_at
before update on public.mcmc_items
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid;
  full_name text;
begin
  org_id := gen_random_uuid();
  full_name := new.raw_user_meta_data ->> 'full_name';

  insert into public.organizations (id, name)
  values (org_id, coalesce(nullif(full_name, ''), split_part(new.email, '@', 1), 'Campaign team') || ' team');

  insert into public.profiles (id, organization_id, full_name, role)
  values (new.id, org_id, nullif(full_name, ''), 'admin');

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.creatives enable row level security;
alter table public.analysis_results enable row level security;
alter table public.human_reviews enable row level security;
alter table public.mcmc_items enable row level security;
alter table public.evidence_items enable row level security;
alter table public.vault_items enable row level security;
alter table public.audit_logs enable row level security;

create policy "members can read own organization"
on public.organizations for select
to authenticated
using (id = private.current_organization_id());

create policy "members can read profiles in organization"
on public.profiles for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "users can update own profile"
on public.profiles for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid() and organization_id = private.current_organization_id());

create policy "admins can update profiles in organization"
on public.profiles for update
to authenticated
using (
  organization_id = private.current_organization_id()
  and private.current_role() = 'admin'
)
with check (
  organization_id = private.current_organization_id()
  and private.current_role() = 'admin'
);

create policy "members can read creatives"
on public.creatives for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert creatives"
on public.creatives for insert
to authenticated
with check (
  organization_id = private.current_organization_id()
  and created_by = auth.uid()
  and private.can_edit()
);

create policy "editors can update creatives"
on public.creatives for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read analysis results"
on public.analysis_results for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert analysis results"
on public.analysis_results for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read human reviews"
on public.human_reviews for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "reviewers can insert human reviews"
on public.human_reviews for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read mcmc items"
on public.mcmc_items for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert mcmc items"
on public.mcmc_items for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "editors can update mcmc items"
on public.mcmc_items for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read evidence items"
on public.evidence_items for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert evidence items"
on public.evidence_items for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read vault items"
on public.vault_items for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert vault items"
on public.vault_items for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read audit logs"
on public.audit_logs for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert audit logs"
on public.audit_logs for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campaign-assets',
  'campaign-assets',
  false,
  52428800,
  array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'audio/mpeg',
    'audio/wav',
    'video/mp4',
    'application/octet-stream'
  ]
)
on conflict (id) do nothing;

create policy "members can read organization files"
on storage.objects for select
to authenticated
using (
  bucket_id = 'campaign-assets'
  and (storage.foldername(name))[1] = private.current_organization_id()::text
);

create policy "editors can upload organization files"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'campaign-assets'
  and (storage.foldername(name))[1] = private.current_organization_id()::text
  and private.can_edit()
);

create policy "editors can update organization files"
on storage.objects for update
to authenticated
using (
  bucket_id = 'campaign-assets'
  and (storage.foldername(name))[1] = private.current_organization_id()::text
  and private.can_edit()
)
with check (
  bucket_id = 'campaign-assets'
  and (storage.foldername(name))[1] = private.current_organization_id()::text
  and private.can_edit()
);

create index creatives_organization_created_idx
on public.creatives (organization_id, created_at desc);

create index analysis_results_creative_created_idx
on public.analysis_results (creative_id, created_at desc);

create index human_reviews_creative_created_idx
on public.human_reviews (creative_id, created_at desc);

create index audit_logs_organization_created_idx
on public.audit_logs (organization_id, created_at desc);
