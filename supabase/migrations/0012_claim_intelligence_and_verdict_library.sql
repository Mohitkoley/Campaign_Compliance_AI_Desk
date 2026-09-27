-- Claim intelligence, reusable verdicts, and reviewer-confirmed narrative links.
-- All assessments remain evidence-led human decisions; automated matching only
-- creates suggestions.

alter table public.public_content_claims
  add column if not exists claim_subject text,
  add column if not exists claim_type text,
  add column if not exists checkworthiness_score numeric(5,4),
  add column if not exists claim_extraction jsonb not null default '{}'::jsonb,
  add column if not exists detected_language text;

alter table public.public_content_claims
  drop constraint if exists public_content_claims_checkworthiness_score_check;

alter table public.public_content_claims
  add constraint public_content_claims_checkworthiness_score_check
  check (checkworthiness_score is null or (checkworthiness_score >= 0 and checkworthiness_score <= 1));

alter table public.public_content_claims
  drop constraint if exists public_content_claims_claim_type_check;

alter table public.public_content_claims
  add constraint public_content_claims_claim_type_check
  check (claim_type is null or claim_type in (
    'statistical', 'policy_or_programme', 'event_or_process',
    'quote_or_attribution', 'media_authenticity', 'health_or_safety',
    'cause_and_effect', 'prediction', 'identity_or_impersonation', 'other'
  ));

create index if not exists public_content_claims_org_checkworthy_idx
on public.public_content_claims (organization_id, checkworthiness_score desc, created_at desc)
where review_status = 'pending_review';

create index if not exists public_content_claims_text_trgm_idx
on public.public_content_claims using gin (claim_text extensions.gin_trgm_ops);

create table if not exists public.monitoring_verdicts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  incident_id uuid references public.monitoring_incidents(id) on delete set null,
  canonical_claim text not null,
  claim_subject text,
  claim_type text,
  language text,
  verdict text not null default 'unverified'
    check (verdict in ('supported', 'misleading', 'false', 'outdated', 'unverified', 'insufficient_evidence')),
  verdict_summary text not null default '',
  safe_public_wording text not null default '',
  review_status text not null default 'draft'
    check (review_status in ('draft', 'in_review', 'approved', 'superseded', 'expired')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  effective_from timestamptz,
  expires_at timestamptz,
  recheck_after timestamptz,
  supersedes_verdict_id uuid references public.monitoring_verdicts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.monitoring_verdict_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  verdict_id uuid not null references public.monitoring_verdicts(id) on delete cascade,
  source_url text not null,
  source_title text,
  source_type text,
  evidence_note text,
  captured_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.monitoring_verdict_matches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  claim_id uuid not null references public.public_content_claims(id) on delete cascade,
  verdict_id uuid not null references public.monitoring_verdicts(id) on delete cascade,
  match_method text not null check (match_method in ('exact', 'trigram', 'semantic')),
  score numeric(5,4) not null check (score >= 0 and score <= 1),
  rationale text,
  match_status text not null default 'suggested'
    check (match_status in ('suggested', 'confirmed', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (claim_id, verdict_id)
);

create table if not exists public.monitoring_response_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  verdict_id uuid not null references public.monitoring_verdicts(id) on delete restrict,
  claim_id uuid not null references public.public_content_claims(id) on delete restrict,
  body text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'exported')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger monitoring_verdicts_set_updated_at before update on public.monitoring_verdicts
for each row execute function public.set_updated_at();

create trigger monitoring_response_drafts_set_updated_at before update on public.monitoring_response_drafts
for each row execute function public.set_updated_at();

create index if not exists monitoring_verdicts_org_status_idx
on public.monitoring_verdicts (organization_id, review_status, updated_at desc);

create index if not exists monitoring_verdicts_claim_trgm_idx
on public.monitoring_verdicts using gin (canonical_claim extensions.gin_trgm_ops);

create index if not exists monitoring_verdict_evidence_verdict_idx
on public.monitoring_verdict_evidence (verdict_id, created_at asc);

create index if not exists monitoring_verdict_matches_org_status_idx
on public.monitoring_verdict_matches (organization_id, match_status, score desc, created_at desc);

alter table public.monitoring_verdicts enable row level security;
alter table public.monitoring_verdict_evidence enable row level security;
alter table public.monitoring_verdict_matches enable row level security;
alter table public.monitoring_response_drafts enable row level security;

revoke all on public.monitoring_verdicts, public.monitoring_verdict_evidence,
  public.monitoring_verdict_matches, public.monitoring_response_drafts from anon;
grant select, insert, update on public.monitoring_verdicts, public.monitoring_verdict_evidence,
  public.monitoring_verdict_matches, public.monitoring_response_drafts to authenticated;

create policy "members can read monitoring verdicts" on public.monitoring_verdicts for select to authenticated
using (organization_id = private.current_organization_id());
create policy "editors can insert monitoring verdicts" on public.monitoring_verdicts for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());
create policy "editors can update monitoring verdicts" on public.monitoring_verdicts for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read monitoring verdict evidence" on public.monitoring_verdict_evidence for select to authenticated
using (organization_id = private.current_organization_id());
create policy "editors can insert monitoring verdict evidence" on public.monitoring_verdict_evidence for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read monitoring verdict matches" on public.monitoring_verdict_matches for select to authenticated
using (organization_id = private.current_organization_id());
create policy "editors can update monitoring verdict matches" on public.monitoring_verdict_matches for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create policy "members can read monitoring response drafts" on public.monitoring_response_drafts for select to authenticated
using (organization_id = private.current_organization_id());
create policy "editors can insert monitoring response drafts" on public.monitoring_response_drafts for insert to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());
create policy "editors can update monitoring response drafts" on public.monitoring_response_drafts for update to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

create or replace function public.find_monitoring_verdict_candidates(
  p_organization_id uuid,
  p_claim_text text,
  p_claim_type text default null,
  p_limit integer default 8
)
returns table (verdict_id uuid, match_method text, score numeric, rationale text)
language sql stable security invoker set search_path = public, extensions as $$
  select id,
    case when lower(canonical_claim) = lower(p_claim_text) then 'exact' else 'trigram' end,
    case when lower(canonical_claim) = lower(p_claim_text) then 1::numeric
         else extensions.similarity(canonical_claim, p_claim_text)::numeric end,
    'Lexical similarity to an approved, active verdict. Human confirmation is required.'
  from public.monitoring_verdicts
  where organization_id = p_organization_id
    and review_status = 'approved'
    and (expires_at is null or expires_at > now())
    and (p_claim_type is null or claim_type is null or claim_type = p_claim_type)
    and (lower(canonical_claim) = lower(p_claim_text)
      or extensions.similarity(canonical_claim, p_claim_text) >= 0.80)
  order by 3 desc
  limit least(greatest(p_limit, 1), 20);
$$;
