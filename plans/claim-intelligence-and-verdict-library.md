# Claim Intelligence, Verdict Library, and Narrative Spread Plan

## Objective

Extend the Public Content Integrity Monitor so each public post is assessed as a
specific, reviewable claim; previously reviewed claims can be found again when
they recur; and triage users can see how a narrative is spreading.

The system must support human decisions. AI may extract, classify, rank, and
suggest matches, but it must not automatically label a person, account, or post
as false, malicious, or coordinated.

## User outcome

When a video, meme, post, or article enters monitoring, a reviewer can:

1. See the precise claim the item makes, who or what it is about, its type, and
   why it is prioritised.
2. See potential matches to a prior, evidence-backed verdict.
3. Open an incident that groups all instances of the same narrative.
4. See who publicly repeated the narrative, on which platforms, and whether it
   is accelerating.
5. Send or publish a factual response that is reviewed, evidence-linked, and
   non-accusatory.

## Scope and guardrails

- Process only content collected from approved, public sources.
- Use neutral status labels: `unverified`, `needs_review`, `supported`,
  `misleading`, `false`, `outdated`, `no_verdict`. A final verdict requires a
  reviewer with the appropriate permission.
- Store an evidence trail for every verdict and every suggested match.
- Treat matching as a suggestion until a human confirms it.
- Do not infer protected attributes, political affiliation, private identity,
  intent, or coordination solely from content similarity.
- Make response copy factual and proportional: describe the claim and available
  evidence; do not make allegations about the publisher.

## Phase 1 — enrich monitored content with claim intelligence

### Data model

Add nullable fields to `observed_public_content` so ingestion remains resilient
when extraction is unavailable:

| Field | Type | Purpose |
|---|---|---|
| `claim_text` | `text` | The smallest self-contained, checkable factual assertion. |
| `claim_subject` | `text` | Main subject/entity, such as a scheme, candidate, location, institution, or event. |
| `claim_type` | `text` | Controlled category describing what can be checked. |
| `checkworthiness_score` | `numeric(5,4)` | Suggested priority from 0 to 1; not a truth score. |
| `claim_extraction` | `jsonb` | Model/version, explanation, language, confidence, and alternate claims. |
| `claim_review_status` | `text` | `unreviewed`, `reviewed`, `not_checkable`, or `needs_context`. |

Recommended `claim_type` values:

- `statistical`
- `policy_or_programme`
- `event_or_process`
- `quote_or_attribution`
- `media_authenticity`
- `health_or_safety`
- `cause_and_effect`
- `prediction`
- `identity_or_impersonation`
- `other`

Add a check constraint for score range and indexes on
`(organization_id, claim_review_status, checkworthiness_score desc)` and a GIN
or trigram index for normalised `claim_text`.

### Extraction workflow

1. Ingest public content and obtain captions, OCR text, and/or a video or audio
   transcript.
2. Call the existing structured analysis path with a claim-extraction schema.
3. Extract at most three candidate claims; select the clearest factual claim as
   `claim_text` and retain alternatives in `claim_extraction`.
4. Classify subject and type, preserve detected language, and calculate a
   `checkworthiness_score`.
5. Mark subjective opinion, parody, vague rhetoric, and pure slogans as
   `not_checkable`; do not create a verdict suggestion for them.
6. Queue high-scoring claims for matching and triage; retain all low-scoring
   records for audit/search without generating noisy alerts.

### Checkworthiness scoring

Start with an explainable weighted score rather than an opaque model:

```
score = 0.30 × potential_harm
      + 0.25 × verifiability_and_specificity
      + 0.20 × reach_or_engagement_signal
      + 0.15 × election_or_time_sensitivity
      + 0.10 × repeat_or_growth_signal
```

Each component is normalised to 0–1 and recorded in `claim_extraction` so a
reviewer can understand why an item was elevated. Calibrate thresholds using
reviewer feedback after the first 100–200 items.

## Phase 2 — build the Verdict Library

### Data model

Create `monitoring_verdicts` and supporting evidence tables.

`monitoring_verdicts` should contain:

- `id`, `organization_id`, `incident_id` (optional)
- `canonical_claim` and `claim_subject`
- `claim_type`, `language`, and normalised/embedding search fields
- `verdict`: `supported`, `misleading`, `false`, `outdated`, `unverified`, or
  `insufficient_evidence`
- `verdict_summary`: concise factual explanation
- `safe_public_wording`: approved response wording, suitable for publication
- `review_status`: `draft`, `in_review`, `approved`, `superseded`, `expired`
- `reviewed_by`, `reviewed_at`, `approved_by`, `approved_at`
- `effective_from`, `expires_at`, `recheck_after`
- `supersedes_verdict_id` and `created_at` / `updated_at`

`monitoring_verdict_evidence` should contain the verdict ID, source URL, source
title, source type, quotation or evidence note, capture timestamp, and optional
file reference. Prefer primary sources such as official data, legal documents,
and original media where available.

### Library workflow

1. A reviewer creates a draft from an incident or a claim.
2. They write a canonical version of the claim, attach evidence, and set an
   expiry or recheck date.
3. A second authorised reviewer approves the verdict and public wording.
4. The approved verdict becomes eligible for automatic *suggested* matches.
5. A scheduled task marks time-sensitive verdicts as `expired` or
   `needs_recheck`; expired verdicts never produce an automatic response
   suggestion.

## Phase 3 — match incoming claims to approved verdicts

### Matching pipeline

Use a staged approach to minimise false matches:

1. **Exact / normalised match** — same normalised claim text or known URL.
2. **Lexical candidate retrieval** — PostgreSQL full-text and trigram search.
3. **Semantic candidate retrieval** — pgvector embedding search scoped to the
   organisation, language where possible, claim type, and active verdicts.
4. **Cross-encoder or LLM adjudication** — compare only the top candidates and
   return `same_claim`, `related_but_different`, or `not_a_match` with a short
   rationale.
5. **Human confirmation** — required before linking a claim to a verdict in an
   incident or using the response template.

Store matches in `monitoring_verdict_matches` with `content_id`, `verdict_id`,
`method`, `score`, `rationale`, `match_status`, reviewer fields, and timestamps.

Suggested thresholds:

- `>= 0.92`: high-confidence suggestion; show prominently, still unconfirmed.
- `0.80–0.91`: normal triage suggestion.
- `< 0.80`: do not surface by default; retain only for audit/debugging.

Never use a semantic score alone as a public verdict or takedown basis.

## Phase 4 — Narrative Spread panel in Triage Dashboard

### Narrative model

Use an approved verdict or an incident’s canonical claim as the narrative root.
Its confirmed and suggested matching public-content items form the narrative
set. A content item can be associated with more than one incident only through
an explicit reviewer decision.

### Dashboard panel

Add a **Narrative Spread** panel to `/monitoring/triage` and incident detail
pages with:

- canonical claim and current verdict/status
- total public instances, confirmed instances, and unreviewed suggestions
- first seen, latest seen, and activity over the last 24 hours / 7 days
- platform breakdown and source/account breakdown
- top repeaters by public item count, labelled as “public instances observed,”
  not “spreaders of misinformation”
- timeline chart showing volume and growth rate
- geographic/language grouping only when present in the source data and safe to
  display
- links to all source captures, match rationales, and review decisions

### Priority adjustment

Add a transparent narrative component to incident priority:

```
narrative_priority = base_checkworthiness
                   + confirmed_repeat_signal
                   + recent_growth_signal
                   + verdict_severity
```

The dashboard should show the factors contributing to `low`, `medium`, `high`,
or `urgent`, and allow an authorised reviewer to override with a reason.

## Phase 5 — reviewer-safe response templates

### Template requirements

Create a response draft only for an approved, unexpired verdict and a
reviewer-confirmed claim match. Each draft must include:

- the claim being addressed, quoted fairly and minimally
- the verified factual position
- citations to the verdict evidence
- neutral wording that does not allege motive or intent
- a publication channel and audience selection
- required approval status and audit metadata

Base template:

> A public post claims that **{claim_text}**. Available evidence indicates that
> this is **{verdict}** because **{verdict_summary}**. See the supporting
> sources: **{evidence_links}**. This response addresses the claim, not the
> intent of the person or account that posted it.

Require an editor approval before exporting, sending, or publishing. Preserve
the approved text as an immutable response record; subsequent edits create a
new draft version.

## API and UI changes

- Extend the Apify webhook/ingestion path to enqueue claim extraction after
  public content is stored.
- Add a server-side claim extraction and scoring service using the existing
  structured-output AI provider and audit logging.
- Add verdict CRUD routes/server actions with role checks and evidence
  validation.
- Add a match worker/queue; matching must be asynchronous and idempotent.
- Add incident actions for confirming/rejecting verdict matches.
- Add `/monitoring/verdicts` for library search, review, expiry queues, and
  approval.
- Extend `/monitoring/triage` and incident pages with Narrative Spread cards
  and evidence drill-down.
- Add notifications for high-priority claim matches, rapid narrative growth,
  and verdicts approaching `recheck_after`.

## Delivery sequence

1. Migration: claim fields, verdict/evidence/match tables, indexes, RLS, and
   audit-friendly status constraints.
2. Claim extraction schema and service; backfill a small, reviewed sample.
3. Claim fields in the monitoring item and triage interfaces.
4. Verdict Library draft/review/approval screens and evidence capture.
5. Lexical matching first; add semantic retrieval and adjudication after a
   labelled evaluation set exists.
6. Narrative Spread dashboard and priority explanation.
7. Response-template drafting, approval, and export workflow.
8. Evaluate, calibrate thresholds, and document reviewer guidance.

## Acceptance criteria

- Every newly ingested item has either a claim record or an explicit
  `not_checkable` outcome with an explanation.
- Reviewers can create, approve, expire, and supersede verdicts with at least
  one evidence item attached to every approved verdict.
- An incoming claim can receive a traceable verdict-match suggestion without
  changing its public status automatically.
- Triage displays narrative instance count, platforms, timeline, and recent
  growth for confirmed incident items.
- No response can be published/exported without an approved, unexpired verdict,
  a confirmed match, citations, and an authorised reviewer approval.
- Matching quality is evaluated on a labelled set before high-confidence
  thresholds are enabled; report precision, recall, false-match rate, and
  reviewer override rate.

## Free-first tool choices

- **PostgreSQL / Supabase:** full-text search, `pg_trgm`, `pgvector`, RLS,
  migrations, scheduled jobs, and storage metadata.
- **Existing OpenAI structured-output path:** claim extraction and candidate
  adjudication, with schema validation and versioned prompts.
- **Apify:** collection from approved public sources; never treat collection
  metadata as a factual verdict.
- **Recharts (already suitable for React dashboards):** narrative timeline and
  platform breakdown visualisations.
- **Sentry or structured application logs:** trace extraction failures,
  matching decisions, and response approval events without logging secrets.
