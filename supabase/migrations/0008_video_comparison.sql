-- Original-vs-copy video comparison.
--
-- Adds schema for:
--   1. Video fingerprints: perceptual frame hashes for every preserved video,
--      so an original can be searched against everything already on file
--   2. Video comparisons: the recorded result of comparing an original with a
--      copy, with timestamped differences
--   3. A usage event type for comparisons
--
-- Safe to re-run: every policy drops before it is created, and every table,
-- index and constraint is created conditionally.

-- ---------------------------------------------------------------------------
-- 1. Fingerprints
-- ---------------------------------------------------------------------------

-- One row per preserved video file. frame_hashes is an array of 16-character
-- hex strings (64-bit perceptual hashes), one per half second, with null for
-- blank frames. Audio is not stored: it is only compared when both files are
-- in hand.
create table if not exists public.media_fingerprints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  evidence_item_id uuid references public.evidence_items(id) on delete set null,
  forensics_check_id uuid references public.media_forensics_checks(id) on delete set null,
  -- 'original' is footage the campaign supplied as its own; 'copy' is media
  -- found circulating. Searches run from one role against the other, but a
  -- search from an original also checks other originals.
  role text not null check (role in ('original', 'copy')),
  title text,
  file_path text not null,
  content_hash text,
  duration_seconds numeric(10, 2) not null,
  sample_rate integer not null,
  frame_hashes jsonb not null default '[]'::jsonb,
  truncated boolean not null default false,
  algorithm_version text not null,
  created_at timestamptz not null default now()
);

create unique index if not exists media_fingerprints_org_path_idx
on public.media_fingerprints (organization_id, file_path);

create index if not exists media_fingerprints_org_role_idx
on public.media_fingerprints (organization_id, role, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Comparisons
-- ---------------------------------------------------------------------------

-- Titles, paths and hashes are copied in rather than only referenced, so the
-- record still says what was compared if an evidence item is later removed.
create table if not exists public.video_comparisons (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,

  original_fingerprint_id uuid references public.media_fingerprints(id) on delete set null,
  suspect_fingerprint_id uuid references public.media_fingerprints(id) on delete set null,
  original_evidence_item_id uuid references public.evidence_items(id) on delete set null,
  suspect_evidence_item_id uuid references public.evidence_items(id) on delete set null,
  forensics_check_id uuid references public.media_forensics_checks(id) on delete set null,

  original_title text,
  suspect_title text,
  original_file_path text,
  suspect_file_path text,
  original_content_hash text,
  suspect_content_hash text,

  -- How the comparison was started: two files uploaded together, a search
  -- from an original across preserved media, or a forensics check whose
  -- upload traced back to a registered original.
  trigger text not null check (trigger in ('pair', 'search', 'forensics_check')),
  -- Groups the comparisons produced by one search.
  search_id uuid,

  -- Deliberately not a verdict. "no_content_changes_detected" is not
  -- "authentic", and "modified_copy" says nothing about intent.
  relationship text not null
    check (relationship in (
      'identical_file',
      'no_content_changes_detected',
      'modified_copy',
      'partial_reuse',
      'no_match_found',
      'inconclusive'
    )),
  summary text,
  suspect_coverage numeric(5, 3),
  original_coverage numeric(5, 3),
  findings jsonb not null default '[]'::jsonb,
  result jsonb not null default '{}'::jsonb,
  ai_description jsonb,
  model_name text,
  algorithm_version text,
  assessment_duration_ms integer,
  human_review_required boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists video_comparisons_org_created_idx
on public.video_comparisons (organization_id, created_at desc);

create index if not exists video_comparisons_search_idx
on public.video_comparisons (search_id)
where search_id is not null;

create index if not exists video_comparisons_check_idx
on public.video_comparisons (forensics_check_id)
where forensics_check_id is not null;

-- ---------------------------------------------------------------------------
-- 3. Usage metering
-- ---------------------------------------------------------------------------

alter table public.usage_events
  drop constraint if exists usage_events_event_type_check;

alter table public.usage_events
  add constraint usage_events_event_type_check
  check (event_type in (
    'creative_analyzed',
    'forensics_check',
    'video_minutes',
    'storage_bytes',
    'packet_generated',
    'video_comparison'
  ));

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.media_fingerprints enable row level security;
alter table public.video_comparisons enable row level security;

drop policy if exists "members can read media fingerprints" on public.media_fingerprints;
create policy "members can read media fingerprints"
on public.media_fingerprints for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert media fingerprints" on public.media_fingerprints;
create policy "editors can insert media fingerprints"
on public.media_fingerprints for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());

-- Only the link to a forensics check is ever filled in after insert; the
-- hashes themselves are never rewritten.
drop policy if exists "editors can update media fingerprints" on public.media_fingerprints;
create policy "editors can update media fingerprints"
on public.media_fingerprints for update
to authenticated
using (organization_id = private.current_organization_id() and private.can_edit())
with check (organization_id = private.current_organization_id() and private.can_edit());

drop policy if exists "members can read video comparisons" on public.video_comparisons;
create policy "members can read video comparisons"
on public.video_comparisons for select
to authenticated
using (organization_id = private.current_organization_id());

drop policy if exists "editors can insert video comparisons" on public.video_comparisons;
create policy "editors can insert video comparisons"
on public.video_comparisons for insert
to authenticated
with check (organization_id = private.current_organization_id() and private.can_edit());
