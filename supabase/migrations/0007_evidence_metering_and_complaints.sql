-- Evidence integrity, complaint packets, reviewer overrides, metering, timing.
--
-- Adds schema for:
--   1. Assessment latency instrumentation
--   2. Evidence integrity: content hashes on creatives, hash-chained audit log,
--      observation time distinct from receipt time
--   3. Complaint / takedown packets
--   4. Reviewer override capture
--   5. Usage metering (recording only; quota enforcement is deliberately not
--      wired up yet — see docs/GO_TO_MARKET_PLAN.md)
--
-- Safe to re-run: every policy drops before it is created, and every table,
-- column, index and constraint is created conditionally.

-- ---------------------------------------------------------------------------
-- 1. Latency instrumentation
-- ---------------------------------------------------------------------------

-- Submission-to-assessment timing. Recorded even when an assessment fails, so
-- a timeout is a data point rather than a gap. No SLA can be promised to a
-- client until these columns have real numbers in them.
alter table public.analysis_results
  add column if not exists submitted_at timestamptz,
  add column if not exists assessment_started_at timestamptz,
  add column if not exists assessment_completed_at timestamptz,
  add column if not exists assessment_duration_ms integer,
  add column if not exists assessment_outcome text
    check (assessment_outcome in ('completed', 'fallback', 'failed'));

alter table public.media_forensics_checks
  add column if not exists submitted_at timestamptz,
  add column if not exists assessment_started_at timestamptz,
  add column if not exists assessment_completed_at timestamptz,
  add column if not exists assessment_duration_ms integer,
  add column if not exists assessment_outcome text
    check (assessment_outcome in ('completed', 'fallback', 'failed'));

create index if not exists analysis_results_duration_idx
on public.analysis_results (organization_id, created_at desc)
where assessment_duration_ms is not null;

create index if not exists media_forensics_duration_idx
on public.media_forensics_checks (organization_id, created_at desc)
where assessment_duration_ms is not null;

-- ---------------------------------------------------------------------------
-- 2. Evidence integrity
-- ---------------------------------------------------------------------------

-- Creatives were never hashed; only forensics media was. A creative that ends
-- up in an evidence packet needs the same chain of custody.
alter table public.creatives
  add column if not exists content_hash text,
  add column if not exists content_hash_algorithm text not null default 'sha256';

create index if not exists creatives_content_hash_idx
on public.creatives (organization_id, content_hash);

-- When the media was seen on the platform, as reported by a person. Distinct
-- from created_at, which is only when it reached this system. The gap between
-- them is the window in which the source post could have changed.
alter table public.evidence_items
  add column if not exists observed_at timestamptz,
  add column if not exists content_hash text;

alter table public.media_forensics_checks
  add column if not exists observed_at timestamptz;

-- Hash chain over the audit log. audit_logs already has insert and select
-- policies only, so it is append-only by policy; the chain makes a removed or
-- altered row detectable rather than merely disallowed.
alter table public.audit_logs
  add column if not exists entry_hash text,
  add column if not exists previous_hash text,
  add column if not exists chain_index bigint;

create index if not exists audit_logs_chain_idx
on public.audit_logs (organization_id, chain_index desc);

-- Signed evidence certificates. "Signed" here means an HMAC over the
-- certificate payload using a server-held key, which proves this system
-- issued it and that it has not been altered since. It is NOT a digital
-- signature under the IT Act — that needs a DSC from a licensed CA.
create table if not exists public.evidence_certificates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  reference_code text not null,
  entity_type text not null
    check (entity_type in ('creative', 'evidence_item', 'media_forensics_check')),
  entity_id uuid not null,
  content_hash text,
  hash_algorithm text not null default 'sha256',
  observed_at timestamptz,
  captured_at timestamptz not null,
  issued_at timestamptz not null default now(),
  chain_from_index bigint,
  chain_to_index bigint,
  payload jsonb not null default '{}'::jsonb,
  payload_signature text,
  signature_algorithm text,
  created_at timestamptz not null default now()
);

create index if not exists evidence_certificates_org_created_idx
on public.evidence_certificates (organization_id, created_at desc);

create index if not exists evidence_certificates_entity_idx
on public.evidence_certificates (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- 3. Complaint / takedown packets
-- ---------------------------------------------------------------------------

-- Prepared for a human to review, sign and file. Nothing here is submitted
-- automatically, and no document in a packet asserts a finding of fact.
create table if not exists public.complaint_packets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  forensics_check_id uuid references public.media_forensics_checks(id) on delete set null,
  evidence_item_id uuid references public.evidence_items(id) on delete set null,
  reference_code text not null,

  -- Who is complaining, and about what
  complainant_name text,
  complainant_designation text,
  complainant_address text,
  complainant_phone text,
  complainant_email text,
  subject_name text,
  party_name text,
  constituency text,

  -- Where the content sits
  platform text,
  content_url text,
  posting_handle text,
  observed_at timestamptz,
  reach_note text,

  -- What kind of complaint is being prepared
  complaint_types text[] not null default '{}',

  packet jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'ready', 'filed', 'acknowledged', 'resolved', 'rejected', 'withdrawn')),
  filed_at timestamptz,
  reference_number text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists complaint_packets_org_created_idx
on public.complaint_packets (organization_id, created_at desc);

create index if not exists complaint_packets_check_idx
on public.complaint_packets (forensics_check_id);

-- ---------------------------------------------------------------------------
-- 4. Reviewer override capture
-- ---------------------------------------------------------------------------

-- Lets a reviewer correct the model rather than only accept or reject it.
alter table public.human_reviews
  add column if not exists corrected_risk_level text
    check (corrected_risk_level in ('low', 'medium', 'high')),
  add column if not exists corrected_risk_categories text[],
  add column if not exists corrected_ai_label_required boolean,
  add column if not exists corrected_mcmc_required boolean,
  add column if not exists correction_rationale text,
  add column if not exists analysis_result_id uuid references public.analysis_results(id) on delete set null;

-- One row per disagreement, denormalised on purpose: this is the training and
-- evaluation set, and it has to survive the creative being deleted.
create table if not exists public.reviewer_overrides (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  human_review_id uuid references public.human_reviews(id) on delete set null,
  creative_id uuid references public.creatives(id) on delete set null,
  analysis_result_id uuid references public.analysis_results(id) on delete set null,

  field text not null
    check (field in ('risk_level', 'risk_categories', 'ai_label_required', 'mcmc_review_likely_required')),
  model_value jsonb not null,
  human_value jsonb not null,
  rationale text,

  -- Kept alongside so the override is still meaningful after the source rows
  -- are gone or the prompt has moved on.
  detected_language text,
  source_type text,
  model_name text,
  prompt_version text,
  reviewer_role text,
  created_at timestamptz not null default now()
);

create index if not exists reviewer_overrides_org_created_idx
on public.reviewer_overrides (organization_id, created_at desc);

create index if not exists reviewer_overrides_field_idx
on public.reviewer_overrides (field, detected_language);

-- ---------------------------------------------------------------------------
-- 5. Usage metering
-- ---------------------------------------------------------------------------

-- Recording only. Quota enforcement is intentionally not wired up: there is no
-- paying customer to enforce against, and blocking a campaign mid-election is
-- worse than an unbilled overage. The counters exist so pricing can be set
-- from real cost data rather than a guess.
create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null
    check (event_type in (
      'creative_analyzed',
      'forensics_check',
      'video_minutes',
      'storage_bytes',
      'packet_generated'
    )),
  quantity numeric(14, 4) not null default 1,
  unit text not null default 'count',
  entity_type text,
  entity_id uuid,
  intake_channel text,
  source_type text,
  model_name text,
  billing_period date not null default date_trunc('month', now())::date,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists usage_events_org_period_idx
on public.usage_events (organization_id, billing_period, event_type);

create index if not exists usage_events_created_idx
on public.usage_events (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

drop trigger if exists complaint_packets_set_updated_at on public.complaint_packets;
create trigger complaint_packets_set_updated_at
before update on public.complaint_packets
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.evidence_certificates enable row level security;
alter table public.complaint_packets enable row level security;
alter table public.reviewer_overrides enable row level security;
alter table public.usage_events enable row level security;

drop policy if exists "members can read evidence certificates" on public.evidence_certificates;
create policy "members can read evidence certificates"
on public.evidence_certificates for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert evidence certificates" on public.evidence_certificates;
create policy "editors can insert evidence certificates"
on public.evidence_certificates for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read complaint packets" on public.complaint_packets;
create policy "members can read complaint packets"
on public.complaint_packets for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert complaint packets" on public.complaint_packets;
create policy "editors can insert complaint packets"
on public.complaint_packets for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can update complaint packets" on public.complaint_packets;
create policy "editors can update complaint packets"
on public.complaint_packets for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read reviewer overrides" on public.reviewer_overrides;
create policy "members can read reviewer overrides"
on public.reviewer_overrides for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "reviewers can insert reviewer overrides" on public.reviewer_overrides;
create policy "reviewers can insert reviewer overrides"
on public.reviewer_overrides for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

-- Usage rows are written by the same server actions that do the work, which
-- run under the caller's RLS client, so authenticated inserts are required.
-- There is deliberately no update or delete policy: a row, once written, can
-- be read but never revised or removed, which is what makes the counters
-- usable as a billing record.
drop policy if exists "members can read usage events" on public.usage_events;
create policy "members can read usage events"
on public.usage_events for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "members can insert usage events" on public.usage_events;
create policy "members can insert usage events"
on public.usage_events for insert
to authenticated
with check (organization_id = private.current_organization_id());
