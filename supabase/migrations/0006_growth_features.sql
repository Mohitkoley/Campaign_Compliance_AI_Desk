-- Growth features migration.
--
-- Adds schema for:
--   1. Vernacular analysis (language detection, OCR text, transcripts)
--   2. WhatsApp intake
--   3. MCMC submission packets
--   4. High-risk alert notifications
--   5. Media forensics (manipulation / impersonation checks)
--   6. Bulk upload batches
--   7. AI-label auto-fixer outputs
--   8. Weekly manager digests

-- ---------------------------------------------------------------------------
-- 1. Vernacular analysis
-- ---------------------------------------------------------------------------

alter table public.creatives
  add column if not exists detected_language text,
  add column if not exists language_confidence numeric(4, 3),
  add column if not exists extracted_text text,
  add column if not exists transcript text,
  add column if not exists english_gloss text,
  add column if not exists intake_channel text not null default 'web'
    check (intake_channel in ('web', 'whatsapp', 'bulk', 'api')),
  add column if not exists batch_id uuid;

create index if not exists creatives_detected_language_idx
on public.creatives (organization_id, detected_language);

create index if not exists creatives_intake_channel_idx
on public.creatives (organization_id, intake_channel, created_at desc);

-- ---------------------------------------------------------------------------
-- 6. Bulk upload batches (declared before the creatives FK that references it)
-- ---------------------------------------------------------------------------

create table if not exists public.creative_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Bulk upload',
  source_channel text not null default 'bulk'
    check (source_channel in ('bulk', 'api', 'whatsapp')),
  total_count integer not null default 0,
  processed_count integer not null default 0,
  failed_count integer not null default 0,
  high_risk_count integer not null default 0,
  status text not null default 'processing'
    check (status in ('queued', 'processing', 'completed', 'completed_with_errors', 'failed')),
  error_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'creatives_batch_id_fkey'
  ) then
    alter table public.creatives
      add constraint creatives_batch_id_fkey
      foreign key (batch_id) references public.creative_batches(id) on delete set null;
  end if;
end;
$$;

create index if not exists creatives_batch_idx on public.creatives (batch_id);

create index if not exists creative_batches_org_created_idx
on public.creative_batches (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. WhatsApp intake
-- ---------------------------------------------------------------------------

-- Maps a WhatsApp sender number to the organization whose desk receives it.
create table if not exists public.whatsapp_intake_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  phone_number text not null,
  display_name text,
  created_by uuid references auth.users(id) on delete set null,
  active boolean not null default true,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (phone_number)
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  wa_message_id text not null unique,
  from_phone text not null,
  direction text not null default 'inbound'
    check (direction in ('inbound', 'outbound')),
  message_type text,
  body text,
  creative_id uuid references public.creatives(id) on delete set null,
  status text not null default 'received'
    check (status in ('received', 'processing', 'analyzed', 'replied', 'ignored', 'failed')),
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_messages_org_created_idx
on public.whatsapp_messages (organization_id, created_at desc);

create index if not exists whatsapp_intake_links_org_idx
on public.whatsapp_intake_links (organization_id, active);

-- ---------------------------------------------------------------------------
-- 3. MCMC submission packets
-- ---------------------------------------------------------------------------

create table if not exists public.mcmc_packets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  mcmc_item_id uuid references public.mcmc_items(id) on delete set null,
  creative_id uuid references public.creatives(id) on delete set null,
  analysis_result_id uuid references public.analysis_results(id) on delete set null,
  reference_code text not null,
  applicant_name text,
  applicant_designation text,
  applicant_address text,
  applicant_phone text,
  applicant_email text,
  candidate_name text,
  party_name text,
  constituency text,
  election_name text,
  broadcast_channels text,
  proposed_telecast_dates text,
  duration_seconds integer,
  language text,
  production_cost numeric(12, 2),
  telecast_cost numeric(12, 2),
  total_cost numeric(12, 2),
  script_text text,
  transcript_text text,
  declarations jsonb not null default '[]'::jsonb,
  checklist jsonb not null default '[]'::jsonb,
  packet jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'ready', 'submitted', 'certified', 'rejected', 'withdrawn')),
  submitted_at timestamptz,
  certificate_number text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mcmc_packets_org_created_idx
on public.mcmc_packets (organization_id, created_at desc);

create index if not exists mcmc_packets_item_idx
on public.mcmc_packets (mcmc_item_id);

-- ---------------------------------------------------------------------------
-- 4. Alert notifications
-- ---------------------------------------------------------------------------

create table if not exists public.notification_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  label text not null default 'High risk alert',
  event_type text not null default 'analysis_completed'
    check (event_type in ('analysis_completed', 'forensics_completed', 'weekly_digest')),
  min_risk_level text not null default 'high'
    check (min_risk_level in ('low', 'medium', 'high')),
  match_categories text[] not null default '{}',
  channel text not null
    check (channel in ('email', 'whatsapp', 'webhook')),
  destination text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rule_id uuid references public.notification_rules(id) on delete set null,
  event_type text not null,
  channel text not null,
  destination text not null,
  entity_type text,
  entity_id uuid,
  subject text,
  body text,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed', 'skipped')),
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists notification_rules_org_event_idx
on public.notification_rules (organization_id, event_type, active);

create index if not exists notification_deliveries_org_created_idx
on public.notification_deliveries (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 5. Media forensics and impersonation registry
-- ---------------------------------------------------------------------------

-- Registry of the organization's own verified handles, used to flag
-- look-alike accounts posing as the candidate or party.
create table if not exists public.official_handles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  owner_name text not null,
  owner_type text not null default 'candidate'
    check (owner_type in ('candidate', 'party', 'spokesperson', 'campaign_page', 'other')),
  platform text not null,
  handle text not null,
  profile_url text,
  verified boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, platform, handle)
);

create table if not exists public.media_forensics_checks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  evidence_item_id uuid references public.evidence_items(id) on delete set null,
  creative_id uuid references public.creatives(id) on delete set null,
  check_type text not null default 'manipulation'
    check (check_type in ('manipulation', 'impersonation', 'combined')),
  subject_name text,
  source_url text,
  file_path text,
  media_type text,
  content_hash text,
  -- Deliberately cautious language: an indication, never a verdict.
  manipulation_indication text
    check (manipulation_indication in (
      'no_clear_indication',
      'weak_indication',
      'possible_indication',
      'strong_indication',
      'inconclusive'
    )),
  impersonation_indication text
    check (impersonation_indication in (
      'no_clear_indication',
      'possible_indication',
      'strong_indication',
      'inconclusive'
    )),
  confidence_note text,
  signals jsonb not null default '[]'::jsonb,
  matched_handle_id uuid references public.official_handles(id) on delete set null,
  recommended_actions jsonb not null default '[]'::jsonb,
  report jsonb not null default '{}'::jsonb,
  analyzer_mode text,
  model_name text,
  human_review_required boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists media_forensics_org_created_idx
on public.media_forensics_checks (organization_id, created_at desc);

create index if not exists official_handles_org_idx
on public.official_handles (organization_id, platform);

-- ---------------------------------------------------------------------------
-- 7. AI-label auto-fixer outputs
-- ---------------------------------------------------------------------------

create table if not exists public.label_fix_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  creative_id uuid not null references public.creatives(id) on delete cascade,
  file_path text not null,
  label_text text not null,
  label_position text not null default 'bottom'
    check (label_position in ('top', 'bottom')),
  coverage_percent numeric(5, 2),
  disclaimer_text text,
  source_width integer,
  source_height integer,
  created_at timestamptz not null default now()
);

create index if not exists label_fix_assets_creative_idx
on public.label_fix_assets (creative_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 8. Weekly manager digests
-- ---------------------------------------------------------------------------

create table if not exists public.weekly_digests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  metrics jsonb not null default '{}'::jsonb,
  highlights jsonb not null default '[]'::jsonb,
  summary text,
  created_at timestamptz not null default now(),
  unique (organization_id, period_start, period_end)
);

create index if not exists weekly_digests_org_period_idx
on public.weekly_digests (organization_id, period_end desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

drop trigger if exists creative_batches_set_updated_at on public.creative_batches;
create trigger creative_batches_set_updated_at
before update on public.creative_batches
for each row execute function public.set_updated_at();

drop trigger if exists whatsapp_intake_links_set_updated_at on public.whatsapp_intake_links;
create trigger whatsapp_intake_links_set_updated_at
before update on public.whatsapp_intake_links
for each row execute function public.set_updated_at();

drop trigger if exists mcmc_packets_set_updated_at on public.mcmc_packets;
create trigger mcmc_packets_set_updated_at
before update on public.mcmc_packets
for each row execute function public.set_updated_at();

drop trigger if exists notification_rules_set_updated_at on public.notification_rules;
create trigger notification_rules_set_updated_at
before update on public.notification_rules
for each row execute function public.set_updated_at();

drop trigger if exists official_handles_set_updated_at on public.official_handles;
create trigger official_handles_set_updated_at
before update on public.official_handles
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.creative_batches enable row level security;
alter table public.whatsapp_intake_links enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.mcmc_packets enable row level security;
alter table public.notification_rules enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.official_handles enable row level security;
alter table public.media_forensics_checks enable row level security;
alter table public.label_fix_assets enable row level security;
alter table public.weekly_digests enable row level security;

drop policy if exists "members can read creative batches" on public.creative_batches;

create policy "members can read creative batches"
on public.creative_batches for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert creative batches" on public.creative_batches;

create policy "editors can insert creative batches"
on public.creative_batches for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can update creative batches" on public.creative_batches;

create policy "editors can update creative batches"
on public.creative_batches for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read whatsapp intake links" on public.whatsapp_intake_links;

create policy "members can read whatsapp intake links"
on public.whatsapp_intake_links for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert whatsapp intake links" on public.whatsapp_intake_links;

create policy "editors can insert whatsapp intake links"
on public.whatsapp_intake_links for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can update whatsapp intake links" on public.whatsapp_intake_links;

create policy "editors can update whatsapp intake links"
on public.whatsapp_intake_links for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can delete whatsapp intake links" on public.whatsapp_intake_links;

create policy "editors can delete whatsapp intake links"
on public.whatsapp_intake_links for delete
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read whatsapp messages" on public.whatsapp_messages;

create policy "members can read whatsapp messages"
on public.whatsapp_messages for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "members can read mcmc packets" on public.mcmc_packets;

create policy "members can read mcmc packets"
on public.mcmc_packets for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert mcmc packets" on public.mcmc_packets;

create policy "editors can insert mcmc packets"
on public.mcmc_packets for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can update mcmc packets" on public.mcmc_packets;

create policy "editors can update mcmc packets"
on public.mcmc_packets for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read notification rules" on public.notification_rules;

create policy "members can read notification rules"
on public.notification_rules for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert notification rules" on public.notification_rules;

create policy "editors can insert notification rules"
on public.notification_rules for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can update notification rules" on public.notification_rules;

create policy "editors can update notification rules"
on public.notification_rules for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can delete notification rules" on public.notification_rules;

create policy "editors can delete notification rules"
on public.notification_rules for delete
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read notification deliveries" on public.notification_deliveries;

create policy "members can read notification deliveries"
on public.notification_deliveries for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "members can read official handles" on public.official_handles;

create policy "members can read official handles"
on public.official_handles for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert official handles" on public.official_handles;

create policy "editors can insert official handles"
on public.official_handles for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can update official handles" on public.official_handles;

create policy "editors can update official handles"
on public.official_handles for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "editors can delete official handles" on public.official_handles;

create policy "editors can delete official handles"
on public.official_handles for delete
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read media forensics checks" on public.media_forensics_checks;

create policy "members can read media forensics checks"
on public.media_forensics_checks for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert media forensics checks" on public.media_forensics_checks;

create policy "editors can insert media forensics checks"
on public.media_forensics_checks for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read label fix assets" on public.label_fix_assets;

create policy "members can read label fix assets"
on public.label_fix_assets for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert label fix assets" on public.label_fix_assets;

create policy "editors can insert label fix assets"
on public.label_fix_assets for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read weekly digests" on public.weekly_digests;

create policy "members can read weekly digests"
on public.weekly_digests for select
to authenticated
using (organization_id = private.current_organization_id());
