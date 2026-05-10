create extension if not exists vector with schema extensions;

create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  source_type text not null
    check (source_type in ('eci', 'party', 'client')),
  title text not null,
  source_path text not null,
  version text not null default 'v1',
  checksum text not null,
  metadata jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (source_type = 'eci' and organization_id is null)
    or (source_type in ('party', 'client') and organization_id is not null)
  )
);

create unique index if not exists knowledge_sources_global_unique_idx
on public.knowledge_sources (source_type, source_path, version)
where organization_id is null;

create unique index if not exists knowledge_sources_org_unique_idx
on public.knowledge_sources (organization_id, source_type, source_path, version)
where organization_id is not null;

create table if not exists public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  chunk_index integer not null,
  section_heading text not null,
  subsection_heading text,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}'::text[],
  priority text not null default 'medium'
    check (priority in ('critical', 'high', 'medium', 'low')),
  token_count integer not null default 0,
  checksum text not null,
  embedding extensions.vector(1536),
  embedding_model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, chunk_index)
);

create table if not exists public.analysis_context_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  analysis_result_id uuid not null references public.analysis_results(id) on delete cascade,
  creative_id uuid not null references public.creatives(id) on delete cascade,
  knowledge_chunk_id uuid not null references public.knowledge_chunks(id) on delete cascade,
  rank integer not null,
  similarity numeric(8, 6) not null,
  quoted_context text not null,
  created_at timestamptz not null default now(),
  unique (analysis_result_id, knowledge_chunk_id)
);

create table if not exists public.compliance_eval_cases (
  id text primary key,
  name text not null,
  description text,
  input text not null,
  content_type text not null
    check (content_type in ('text', 'image', 'pdf', 'audio', 'video', 'screenshot')),
  expected jsonb not null,
  required_context text[] not null default '{}'::text[],
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.compliance_eval_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  run_label text not null,
  analyzer_name text not null,
  prompt_version text,
  embedding_model text,
  total_cases integer not null default 0,
  passed_cases integer not null default 0,
  metrics jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.compliance_eval_results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.compliance_eval_runs(id) on delete cascade,
  case_id text not null references public.compliance_eval_cases(id) on delete cascade,
  passed boolean not null default false,
  expected jsonb not null,
  actual jsonb not null,
  retrieved_context jsonb not null default '[]'::jsonb,
  metrics jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (run_id, case_id)
);

create trigger knowledge_sources_set_updated_at
before update on public.knowledge_sources
for each row execute function public.set_updated_at();

create trigger knowledge_chunks_set_updated_at
before update on public.knowledge_chunks
for each row execute function public.set_updated_at();

create trigger compliance_eval_cases_set_updated_at
before update on public.compliance_eval_cases
for each row execute function public.set_updated_at();

alter table public.knowledge_sources enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.analysis_context_links enable row level security;
alter table public.compliance_eval_cases enable row level security;
alter table public.compliance_eval_runs enable row level security;
alter table public.compliance_eval_results enable row level security;

create policy "authenticated users can read global eci sources"
on public.knowledge_sources for select
to authenticated
using (source_type = 'eci' and organization_id is null);

create policy "members can read organization knowledge sources"
on public.knowledge_sources for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "authenticated users can read global eci chunks"
on public.knowledge_chunks for select
to authenticated
using (
  exists (
    select 1
    from public.knowledge_sources source
    where source.id = knowledge_chunks.source_id
      and source.source_type = 'eci'
      and source.organization_id is null
      and source.active
  )
);

create policy "members can read organization knowledge chunks"
on public.knowledge_chunks for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "members can read linked analysis context"
on public.analysis_context_links for select
to authenticated
using (organization_id = private.current_organization_id());

create policy "editors can insert linked analysis context"
on public.analysis_context_links for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "authenticated users can read eval cases"
on public.compliance_eval_cases for select
to authenticated
using (active);

create policy "members can read organization eval runs"
on public.compliance_eval_runs for select
to authenticated
using (organization_id is null or organization_id = private.current_organization_id());

create policy "members can read organization eval results"
on public.compliance_eval_results for select
to authenticated
using (
  exists (
    select 1
    from public.compliance_eval_runs run
    where run.id = compliance_eval_results.run_id
      and (run.organization_id is null or run.organization_id = private.current_organization_id())
  )
);

create index if not exists knowledge_sources_type_active_idx
on public.knowledge_sources (source_type, active);

create index if not exists knowledge_chunks_source_idx
on public.knowledge_chunks (source_id, chunk_index);

create index if not exists knowledge_chunks_org_idx
on public.knowledge_chunks (organization_id);

create index if not exists knowledge_chunks_tags_idx
on public.knowledge_chunks using gin (tags);

create index if not exists analysis_context_links_analysis_idx
on public.analysis_context_links (analysis_result_id, rank);

create index if not exists compliance_eval_results_run_idx
on public.compliance_eval_results (run_id);

create or replace function public.match_compliance_chunks(
  query_embedding extensions.vector(1536),
  match_threshold double precision default 0.2,
  match_count integer default 8,
  source_types text[] default array['eci']::text[],
  organization_scope uuid default null,
  required_tags text[] default null
)
returns table (
  id uuid,
  source_id uuid,
  source_type text,
  source_title text,
  source_path text,
  chunk_index integer,
  section_heading text,
  subsection_heading text,
  content text,
  metadata jsonb,
  tags text[],
  priority text,
  similarity double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    chunk.id,
    source.id as source_id,
    source.source_type,
    source.title as source_title,
    source.source_path,
    chunk.chunk_index,
    chunk.section_heading,
    chunk.subsection_heading,
    chunk.content,
    chunk.metadata,
    chunk.tags,
    chunk.priority,
    1 - (chunk.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks chunk
  join public.knowledge_sources source on source.id = chunk.source_id
  where source.active
    and chunk.embedding is not null
    and (source_types is null or source.source_type = any(source_types))
    and (required_tags is null or chunk.tags && required_tags)
    and (
      (source.source_type = 'eci' and source.organization_id is null)
      or (
        organization_scope is not null
        and source.organization_id = organization_scope
      )
    )
    and (1 - (chunk.embedding <=> query_embedding)) >= match_threshold
  order by chunk.embedding <=> query_embedding asc
  limit least(greatest(match_count, 1), 20);
$$;
