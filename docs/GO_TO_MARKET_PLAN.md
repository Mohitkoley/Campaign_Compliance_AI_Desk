# Go-to-Market Execution Plan

**Status:** active
**Last updated:** 2026-09-22 (revised twice: after a code audit of the three sales promises, then after re-verifying the remaining factual claims)
**Sequence:** accuracy baseline → paid defence-led pilot → collection plumbing → year-round retainer → compounding assets

---

## How to use this document

This plan is written to be executed by an AI coding agent working alongside a human operator.

- **Sections marked `[AGENT]`** are technical. They state the goal and the acceptance criteria. The agent decides the implementation — do not expect step-by-step instructions here.
- **Sections marked `[HUMAN]`** are business operations, sales, legal, or data-sourcing work. These are written in detail because they cannot be inferred from the codebase: they need real-world judgement, external parties, or decisions only the founder can make.
- **Sections marked `[HUMAN + AGENT]`** need a human to supply inputs or decisions, then the agent executes.

An agent picking this up should read **Current state**, **Audit: the three promises vs the code**, and **Non-negotiable guardrails** first, then work the phases in order. Phase 3 runs in parallel with Phase 2.

**Verify before you rely.** Every factual claim here — file paths, counts, deployment SHAs, what is and is not built — was true when checked on the date stamped above and is not self-updating. This document has already been wrong twice: it claimed a filing-ready packet existed when no such code was ever written, and it described features as "inert" that in fact degrade gracefully. Check the code before repeating a claim from this file to a customer.

---

## Current state (verified 2026-09-22)

State drifts. Re-verify the rows below before acting on them — deployment SHAs, migration status and env vars have all changed at least once since this document was written.

| Item | State |
|---|---|
| Features built | 8 (vernacular, WhatsApp intake, MCMC packets, alerts, forensics, bulk upload, AI-label fixer, weekly report) |
| Production Supabase (`brainovatech` / `qyrhwrvllknglrxabcbk`) | Migrations 0006 and 0007 applied; 5/5 users have profiles |
| Dev Supabase (`campaign-compliance-dev` / `lijlorazufnrezzgkrig`) | Migrations 0006 and 0007 applied; 19/19 profiles |
| Production deployment | Running `main` @ `992a828` |
| Redirect-loop fix `f2f8968` | Merged via PR #2 — **Phase 0.1 is done** |
| Production env vars for new features | **None set** (no `GEMINI_API_KEY`, `WHATSAPP_*`, `RESEND_*`, `CRON_SECRET`, `NEXT_PUBLIC_APP_URL`) |
| Paying customers | 0 |
| Accuracy data on real creatives | None |
| Usage metering | Recording (quota enforcement deliberately not wired up) |
| Payments | Not built — blocked on a Razorpay merchant account |
| Complaint / takedown packet generator | Built — `src/lib/complaints/packet.ts` |
| Assessment latency instrumentation | Built — recorded on every analysis and forensics check |
| Evidence integrity | Built — creative hashes, audit hash chain, `observed_at`, certificates |
| Reviewer override capture | Built — corrections recorded as evaluation data |

---

## Audit: the three promises vs the code

The positioning is **sell speed and evidence, not detection accuracy** — because detection quality varies and chain of custody does not. That is still the right positioning. But a code audit on 2026-09-22 found that only one of the three promised deliverables is actually implemented. **Do not pitch any of these until the corresponding Phase 0 item is done.**

| Promise | Reality | Gap |
|---|---|---|
| **Preservation** — original file, hash, timestamp | **Now complete (0.6 shipped).** Creatives are hashed too, the audit log is hash-chained, `observed_at` is recorded separately, and certificates verify both at view time. Originally: `src/app/evidence/forensics/actions.ts` computes SHA-256 from the uploaded bytes *before* upload, stores the file, and creates the `evidence_items` row *before* the assessment runs — so a failed assessment still leaves usable evidence. Audit log and vault record written on every check. | No tamper-evidence (`audit_logs` has no hash chain, so "immutable" is a convention not a property); no signed certificate export; no `observed_at` distinct from `created_at`, so you record when it reached you, not when it was seen on the platform. |
| **Speed** — "flagged and assessed within the hour" | **Now instrumented (0.5 shipped), but no numbers yet** — the counters only fill as real submissions flow through, so still promise nothing until they do. Originally: No latency instrumentation anywhere in the codebase. No SLA clock, no queue, no time-to-assessment field. | The number has never been observed. Forensics also runs inline in a server action, so the request is held open while the model works — untested against real video under function timeouts. |
| **Filing-ready packet** — platform report, ECI complaint, legal notice | **Now built (0.4 shipped).** Originally: The only packet builder is `src/lib/mcmc/packet.ts`, which certifies *your own* advertisements. What exists for fake media is three prose strings in `recommendedActions` telling the client to go prepare a report — not a generated document. | The entire deliverable. |

**Consequence for sequencing:** the complaint packet is not a "feature" to be deferred until after the pilot — it is the thing the pilot sells. It moves into Phase 0 as a prerequisite.

---

## Non-negotiable guardrails

These constrain every phase. An agent must not "optimise" past them, and a human must not sell past them.

1. **Never claim detection certainty.** The forensics module outputs indications, never verdicts. There is no "confirmed fake" state and there must never be one. Sales material must not say "we detect deepfakes."
2. **Sell speed and evidence, not detection accuracy** — but only promise what is instrumented. Detection quality varies; chain of custody does not. **Promise nothing from the audit table above until its Phase 0 item ships.** A pitch built on an unbuilt deliverable breaks in the first client meeting, which is the exact failure this positioning exists to avoid.
3. **Defend the client, never profile critics.** Monitoring is scoped to media depicting the client's candidate, impersonating the client's registered handles, or matching known-fake assets. Do not build per-person profiles of individuals who criticise the client. This is a market-size decision as much as an ethical one: a defence tool sells to candidates, officeholders, media houses and fact-checkers; a surveillance tool sells to one side and dies with them.
4. **Human review is always required before action.** No output of this system is legal approval, and no output justifies a public accusation on its own.
5. **Legal review before any scraping or new personal-data processing.** DPDP obligations and platform terms of service both apply and both change. Get written counsel sign-off before shipping any collection mechanism beyond user-submitted URLs and official APIs.

---

## Phase 0 — Unblock production and build the deliverable (2 days + ~1 week)

Everything downstream depends on this. **0.1 is already done.** Items 0.2–0.3 are a day. Items 0.4–0.6 close the gaps found in the audit above, and **0.4 must ship before the first sales meeting** because it is what the pilot sells.

### 0.1 Deploy the redirect-loop fix `[AGENT]` — ✅ DONE

Commit `f2f8968` fixed an infinite redirect loop that rendered the entire app blank for any signed-in user with no `profiles` row. Merged via PR #2; `main` is at `992a828`.

**Remaining check `[HUMAN]`:** confirm on production that a profile-less account lands on `/onboarding` with a readable message rather than a blank page.

### 0.2 Set production environment variables `[HUMAN]`

Set in Vercel → project `campaign-compliance-ai-desk` → Settings → Environment Variables → **Production** target.

**What is actually affected** (an earlier draft of this plan said "five of eight features are inert" — that was too blunt; the real behaviour differs per feature):

| Feature | Without the env vars |
|---|---|
| Vernacular extraction | **Produces nothing.** Falls back to the submitted text, so a vernacular poster is judged on its title. Extraction *is* the feature, so this one is effectively dead. |
| WhatsApp intake | **Hard-blocked.** The webhook returns 503. |
| Weekly digest email | **Hard-blocked.** The cron route refuses to run without `CRON_SECRET`. The `/reports` page itself works fine. |
| Forensics | **Degrades, does not break.** The file, SHA-256 and evidence record are still written; the assessment records as `inconclusive` with analyzer_mode `unavailable`. Preservation survives; assessment does not. |
| Alerts | **Partially working.** The webhook channel needs no env vars at all and works today. Email needs `RESEND_API_KEY` + `ALERT_EMAIL_FROM`; the WhatsApp channel needs the WhatsApp credentials. |
| Bulk upload, MCMC packets, AI-label fixer | **Unaffected.** These work today. |

| Variable | Unlocks | Where to get it |
|---|---|---|
| `GEMINI_API_KEY` | Vernacular extraction **and** forensics | Google AI Studio |
| `NEXT_PUBLIC_APP_URL` | Report links inside WhatsApp/email cards | `https://campaign-compliance-ai-desk.vercel.app` |
| `WHATSAPP_ACCESS_TOKEN` | WhatsApp intake | Meta app → WhatsApp → API Setup |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp intake | Same screen |
| `WHATSAPP_VERIFY_TOKEN` | Webhook handshake | Any random string you choose; paste the same value into Meta's webhook config |
| `WHATSAPP_APP_SECRET` | Rejects forged webhook deliveries | Meta app → Settings → Basic → App Secret |
| `RESEND_API_KEY` | Email alerts and weekly digest | resend.com |
| `ALERT_EMAIL_FROM` | Email sender identity | A verified domain address on Resend |
| `CRON_SECRET` | Weekly digest route | Any random string; the route refuses to run without it |

**Priority order:** `GEMINI_API_KEY` first — one key revives vernacular extraction outright and restores assessment to forensics.

**Acceptance:** redeploy, then confirm `/settings/intake` shows the live webhook URL and a test creative in Hindi returns extracted text in Devanagari.

### 0.3 Smoke-test every feature once `[HUMAN]`

Nothing has been run against real content. Before anyone sees a demo, put one real item through each path and record the result:

- A Hindi or Marathi poster with text baked into the image → does `extracted_text` come back in the original script?
- A vernacular video → does `transcript` populate and is the English gloss faithful?
- A WhatsApp message from a registered number → does a risk card come back, and how long did it take?
- A suspected fake clip → does the forensics page return signals and a content hash?
- A 10-file bulk batch → does it complete without failures?
- A high-risk creative with an alert rule configured → did the alert actually arrive?

Log each result in a scratch file. Anything that fails becomes an agent task.

### 0.4 Complaint / takedown packet generator `[AGENT]` — ✅ SHIPPED

**This is the deliverable the defence product sells, and it does not exist.** `src/lib/mcmc/packet.ts` is the right template — same shape, different output — but it certifies your own ads and is not reusable as-is.

**Goal:** from a `media_forensics_checks` row and its linked `evidence_items` row, generate a printable packet containing:

- **Incident summary** — what the media is, where it was seen, when it was captured, who it depicts
- **Evidence record** — file reference, SHA-256, capture timestamp, preservation chain, screenshot
- **Assessment extract** — the observable signals and the confidence note, carried over *verbatim* with the indication language intact
- **Platform impersonation / manipulated-media report** — the facts a platform report form asks for, in a form the client can transcribe or attach
- **ECI complaint draft** — structured for the relevant authority, with the evidence record referenced
- **Legal notice fact pack** — the facts a lawyer needs to draft from, explicitly *not* a drafted notice

**Hard constraints (guardrails 1 and 4):**
- Every document repeats that the assessment is an indication requiring human verification, never a finding of fact
- No document asserts who created the media or their motive
- No document is auto-sent anywhere. It is prepared for a human to review, sign and file.
- Status tracking mirrors the MCMC packet: draft → ready → filed → acknowledged → resolved / rejected

**Acceptance:** a forensics check with a possible or strong indication produces a printable packet carrying the hash, the capture time, the signals verbatim, and the indication caveat on every page; a check with no clear indication produces no packet and says why.

### 0.5 Assessment latency instrumentation `[AGENT]` — ✅ SHIPPED

**You cannot put an SLA in a contract for something you have never measured.**

**Goal:** record how long an assessment actually takes, end to end, and surface the distribution.

**Acceptance:**
- Submission time, assessment start and assessment completion recorded per forensics check and per creative analysis
- Median and 95th percentile queryable per organization and per media type — video will be much slower than image and should be reported separately
- The weekly report shows median turnaround, so the number is in front of the client every week
- Timing survives a failed assessment (a timeout is a data point, not a gap)

**Then `[HUMAN]`:** read the real numbers before writing any SLA into a contract. Promise the 95th percentile with headroom, not the median.

### 0.6 Evidence integrity hardening `[AGENT]` — ✅ SHIPPED

Closes the preservation gaps. Needed before the word "immutable" appears in any sales material.

**Goal:** make the evidence claim survive a lawyer reading it.

**Acceptance:**
- `observed_at` recorded separately from `created_at`, supplied by the person reporting — when the media was seen on the platform, not when it reached the desk
- `audit_logs` entries chained by hash, so a missing or altered row is detectable
- A signed, timestamped evidence certificate exportable as PDF, carrying the content hash, capture and observation times, and the preservation chain
- Certificate export recorded in the audit log

---

## Phase 1 — Accuracy baseline (2 weeks)

**This is a data problem, not an engineering problem.** The engineering is a day's work; sourcing and labelling the corpus is the hard part and it cannot be automated away. The output is a number that becomes your pricing power, your objection handler, and the only defensible claim in the category.

### 1.1 Build the evaluation corpus `[HUMAN]`

Target: **100 creatives** with human ground-truth labels.

**Composition targets** (approximate, adjust to the market you will actually sell into):

| Dimension | Target distribution |
|---|---|
| Language | 40% Hindi, 20% English, 40% split across Marathi / Tamil / Telugu / Bengali — weight toward the state you are selling into |
| Media type | 45% image (poster/creative), 25% video, 20% text (captions/scripts), 10% PDF |
| Expected risk | ~30% high, ~30% medium, ~40% low — deliberately over-sample high risk, since that is where failure costs money |

**Where to source:**

- Publicly archived campaign material from past elections (party social media accounts, news coverage of campaign creatives)
- Your own synthetic test cases for specific rules (a poster with no AI label, a caption asking for votes without MCMC certification, an allegation with no citation)
- The existing 15 cases in `lib/evals/compliance-test-cases.json` (under the `testCases` key) — keep them, they are a starting point, not a baseline
- **Do not** use a client's live material for the baseline without written permission

**Rules:** never include content that is itself unlawful. Keep a source URL and capture date for every item. Store the corpus outside the product database until you have consent to keep it.

### 1.2 Establish ground truth `[HUMAN]`

This is the step people skip and it invalidates everything downstream if you skip it.

**Labellers:** two independent people label every item. At least one should have real election-compliance knowledge — a lawyer with election practice, a former MCMC committee member, or a campaign compliance officer. Budget ₹15k–40k for this; it is the highest-leverage money in the plan.

**Label each item for:**

- `risk_level`: low / medium / high
- `risk_categories`: from the approved list in `src/lib/ai/schemas.ts`
- `ai_label_required`: yes / no
- `mcmc_review_likely_required`: yes / no
- `human_review_required`: yes / no
- `rationale`: one line, in English, saying why

**Disagreement protocol:** where the two labellers disagree, a third person adjudicates. Record the disagreement rate — **if your own humans disagree more than ~20% of the time, your rules are ambiguous and no model can beat that ceiling.** That finding is itself valuable: fix the rubric before blaming the model.

### 1.3 Pre-register your thresholds `[HUMAN]`

Write these down **before** running the evaluation. Deciding thresholds after seeing results is how teams talk themselves into shipping something that is not ready.

| Metric | Why it matters | Suggested gate |
|---|---|---|
| **False-negative rate on high-risk items** | The number that ends a client relationship. A missed high-risk creative gets published. | Must be **< 10%**. This is the primary gate. |
| False-positive rate on low-risk items | Drives reviewer fatigue; too high and the team stops reading reports | < 25% tolerable at launch |
| Exact risk-level agreement | Overall sanity | > 70% |
| Per-language false-negative rate | Tells you which languages you can honestly sell into | Any language above 15% FN is **not sellable yet** |
| Cost per creative (and per video-minute) | Sets your price floor | Record it; no gate |
| Median analysis latency | Determines the SLA you can promise | Record it; no gate |

**Decision rule:** if the primary gate fails, do not start Phase 2. Fix prompts and retrieval, re-run, and only then sell.

### 1.4 Run the evaluation `[AGENT]`

**Goal:** run the corpus through the live analyzer and produce a comparison report against the human labels, persisted to `compliance_eval_cases`, `compliance_eval_runs`, and `compliance_eval_results` (these tables already exist from migration 0003).

**Acceptance criteria:**
- Every corpus item loaded as a `compliance_eval_cases` row with the human labels in `expected`
- One `compliance_eval_runs` row per run, tagged with prompt version and model
- Report output covering: confusion matrix on risk level, false-negative rate on high-risk overall **and broken down by language and media type**, per-item cost, median latency
- Re-runnable, so the same corpus can be scored again after prompt changes to show movement

### 1.5 Forensics baseline `[HUMAN + AGENT]`

Separate and smaller, but you must not let a client accuse anyone before you know this number.

**Corpus `[HUMAN]`:** 20 known-manipulated and 20 known-authentic clips.
- *Known-fake sources:* published fact-checker debunks (Alt News, BOOM, Factly and similar routinely publish the manipulated media alongside the debunk), public deepfake research datasets
- *Known-real sources:* a party's own verified footage, official broadcast recordings

**The metric that matters:** the **false-positive rate** — how often authentic media draws a "possible" or "strong" manipulation indication. A false positive here means a client publicly accuses someone over real footage. Record it and put it in the sales material as a limitation, not a footnote.

**`[AGENT]`:** score the set, report indication distribution for fakes vs authentic, and the false-positive rate.

### 1.6 Phase 1 exit criteria

- [ ] 100-item corpus labelled by two humans, disagreement rate recorded
- [ ] Thresholds pre-registered in writing before the run
- [ ] Evaluation run persisted, report produced
- [ ] Primary gate (high-risk FN < 10%) passed, or a fix-and-re-run loop completed until it passes
- [ ] Per-language results known — you can name which languages you will sell into
- [ ] Forensics false-positive rate known
- [ ] Cost per creative and per video-minute known (this feeds Phase 3 pricing)

---

## Phase 2 — One paid defence-led pilot (6 weeks)

**Lead with defence, land with compliance.** Compliance is a grudge purchase that competes with vote-winning activity and gets deferred. "There is a doctored video of your candidate circulating right now" is an emergency purchase that gets budget the same day.

### 2.1 Build the target list `[HUMAN]`

**Target: 20 named prospects.** Not a market segment — twenty names with a phone number.

**Where they are:**
- **By-elections and municipal polls happening in the next 90 days.** ECI and State Election Commissions publish schedules. Do not wait for a general election — you need a live race now.
- **Political consultancies and campaign management firms.** One agency relationship can carry 20 candidates. Highest leverage per conversation.
- **PR firms with a political practice.**
- **Sitting MLAs/MPs with an active social presence.** They have year-round exposure and a standing budget, which matters for Phase 4.

**Qualify each prospect on:** is there a live or imminent race? Is there a named person responsible for social media? Has the candidate been targeted by fake content before (if yes, the sale is already half made)?

### 2.2 Build the sales artifacts `[HUMAN]`

**One-pager.** Leads with the defence promise, carries the Phase 1 accuracy number, states the limitations plainly. The honesty is a differentiator — everyone else in this space overclaims.

**Claim only what has shipped.** Check each claim against the audit table before it goes in writing:
- *Preservation* — claimable once 0.6 ships. Until then say "preserved with a content hash and timestamp", not "immutable" or "tamper-proof".
- *Speed* — claimable once 0.5 has produced real numbers. Until then give no turnaround figure at all, in writing or verbally.
- *Filing-ready packet* — claimable once 0.4 ships. Until then it does not go on the one-pager.

**Demo script — open with the fake clip, not the poster upload:**
1. "Here is a manipulated clip of a candidate." Upload to forensics.
2. Show the signals, the confidence note, the content hash, the preserved timestamp.
3. Show the generated complaint packet — platform report plus ECI complaint. **Requires Phase 0.4. Do not run this demo before it ships** — a mocked step 3 is the one thing that will lose you the account.
4. *Then* pivot: "and the same desk checks your own creatives before you publish." Upload a vernacular poster, show the risk report and the ready-to-publish rewrite in the original language.
5. Show the audit trail and the weekly manager summary.

**Total: under 8 minutes.** Book the second meeting on the strength of step 3.

**Pitch language** (from the project brief's positioning rules — keep to it):
- Say: *"We help campaign teams find and preserve fake content targeting your candidate, and reduce ECI, MCMC and AI-content risk on your own creatives."*
- Never say: *"We detect all deepfakes"* or *"We approve your content"* or anything implying legal approval.

### 2.3 Price it and charge `[HUMAN]`

**Charge for the pilot.** Free pilots teach you nothing about willingness to pay and get no internal attention — a free tool is nobody's priority when the campaign gets busy.

| Component | Range | Notes |
|---|---|---|
| Monthly retainer | ₹50,000 – ₹1,50,000 | Scales with constituency count |
| One-time setup | ₹25,000 – ₹75,000 | Onboarding, handle registry, team training, WhatsApp connection. Bill it — political teams need handholding and your own brief says so. |
| Per-incident evidence packet | ₹5,000 – ₹15,000 | Beyond an included monthly allowance |

**Negotiation floor:** do not go below cost + 3×. You will know cost from Phase 1.6.

### 2.4 Contract essentials `[HUMAN — needs a lawyer]`

Get these reviewed before signing anything:

- **Scope:** monitoring of named handles and candidate names; evidence preservation; packet preparation. Explicitly *not* legal advice, *not* certification, *not* filing on the client's behalf.
- **Explicit non-promise:** a clause stating the system produces indications requiring human verification, and that no output certifies authenticity or compliance. This protects you when detection is wrong — and it will sometimes be wrong.
- **SLA:** a named turnaround for incident assessment, **taken from the Phase 0.5 measurements, not guessed**. Start conservative — 4 business hours beats a 1-hour promise you miss. Do not sign an SLA before 0.5 has run.
- **Data processing:** what you store, where, how long, deletion on termination. DPDP-aligned; get counsel on current rule status.
- **Escalation and on-call:** what "urgent" means and what response it gets.
- **Termination:** 30 days, data export on exit.

### 2.5 Operational runbook `[HUMAN]`

The pilot fails on operations, not software. Write down before day one:

- **Who is on call**, and what happens when an incident arrives at 11pm on a Saturday — campaigns do not keep office hours
- **Incident workflow:** intake → forensics assessment → human verification → packet preparation → client handoff. Name the person at each step.
- **Escalation:** what triggers calling the client directly rather than sending an alert
- **Weekly cadence:** a standing 30-minute call. Walk through the weekly report. This is where renewals are won.
- **What you will not do:** file complaints on the client's behalf, make public statements, or assess media outside the agreed scope

### 2.6 Pilot success criteria `[HUMAN]`

Define before starting, review at week 6:

- [ ] ≥ 10 real incidents processed end to end
- [ ] Median assessment turnaround within the contracted SLA
- [ ] ≥ 50 of the client's own creatives checked before publication
- [ ] At least one documented case where the desk caught something before it was published
- [ ] Client renews, expands, or gives a written reference
- [ ] Reviewer override data captured throughout (see Phase 5)

### 2.7 Technical support work `[AGENT]`

Nothing new should be built for the pilot unless the pilot demands it. Expect only:
- Fixes surfaced by Phase 0.3 smoke tests
- Onboarding the client's official handles and party knowledge base (`resources/party/` holds only a README describing the intended structure — no manifesto, approved-claims or handle files have been ingested)
- Whatever breaks under real use

**Resist building features during the pilot.** The pilot's job is to tell you what to build next.

**The one carve-out:** Phase 0.4, 0.5 and 0.6 are not "features" under this rule. They are the deliverable being sold, the number being promised, and the claim being made. They ship before the pilot, not during it.

---

## Phase 3 — Collection plumbing (runs in parallel with Phase 2)

You defined Starter / Campaign Pro / Enterprise with user caps, creative caps, storage caps and feature flags in migration 0002. **None of them are enforced anywhere in the code.** Payments are a manual ledger. Fine at one client, fatal at fifteen.

### 3.1 Pricing decisions `[HUMAN]`

The agent cannot decide these. Write them down, then hand them over.

| Decision | Input needed |
|---|---|
| Final price per tier | Phase 1.6 cost data + Phase 2 negotiation experience |
| What is metered vs unlimited | Recommend: creatives metered, seats unlimited — campaigns have 50 volunteers and 3 reviewers, so per-seat pricing prices you out |
| Video-minute pricing | Video is your real COGS (multimodal analysis bills by duration). Price it separately from image/text. |
| Overage behaviour | Block, or bill and warn? Recommend billing with a warning — blocking a campaign mid-election loses the client |
| Trial policy | Length, limits, whether a card is required |
| Annual discount | Typically 2 months free |

### 3.2 Billing and compliance setup `[HUMAN]`

- **Gateway: Razorpay** for an India-first business — INR settlement, UPI, and NACH e-mandates for recurring collection. Stripe only if you expect meaningful international revenue.
- **GST:** confirm GSTIN registration, the correct SAC code for SaaS, and whether current e-invoicing turnover thresholds apply to you. Accountant question, not an engineering one.
- **Invoice template:** must carry GSTIN, SAC code, place of supply, and tax split.

### 3.3 Enforcement and metering `[AGENT]`

**Goal:** the plan limits already stored in `subscription_packages` actually bind, and usage is recorded per organization.

**Acceptance criteria:**
- Feature flags gate access to the features they name; a disabled feature is not reachable
- Creative, user and storage caps are enforced at the point of use, with a clear message naming the limit and the plan
- Usage is recorded per organization per billing period: creatives analyzed, video-minutes processed, storage consumed
- Overage behaves per the policy chosen in 3.1
- A super-admin view shows current-period usage against plan limits per client

### 3.4 Payments `[AGENT]`

**Goal:** subscriptions bill automatically and produce compliant invoices.

**Acceptance criteria:**
- Razorpay subscription creation, webhook handling for success/failure/cancellation
- `client_subscriptions` and `client_payments` reflect real gateway state rather than manual entry
- GST-compliant invoice PDF generated per payment
- Failed payment triggers dunning, not silent service loss

---

## Phase 4 — Year-round retainer packaging

**The seasonality problem:** elections are spiky. A product that only earns during announced polls starves for 18 months out of 24. **Monitoring is the answer, because monitoring never stops.**

### 4.1 Define the off-season offer `[HUMAN]`

Answer explicitly: what does the client get in a month with no election?

- Continuous monitoring of registered handles for impersonation
- Known-fake re-upload detection
- Monthly summary of attempted impersonation and manipulated content
- Standing incident response capacity, with an included packet allowance

Price as a lower always-on retainer with per-incident fees, stepping up to campaign rates during a declared election period. Write the step-up trigger into the contract so it is automatic and not a renegotiation.

### 4.2 Adjacent segments `[HUMAN]`

Same engine, no election calendar, far larger market:

| Segment | Why they buy |
|---|---|
| Sitting officeholders | Year-round exposure, standing budget |
| Corporate executives | Fabricated video/audio of CEOs is a live and growing problem |
| Brands | Impersonation accounts, fake endorsements, fabricated ads |
| Media houses and publishers | Cannot legally carry uncertified political ads; need intake screening |

Validate with 5 conversations per segment before building anything for them.

### 4.3 Non-political rulebook `[HUMAN + AGENT]`

The biggest seasonality fix: same retrieval engine, different rulebook. Brand and influencer advertising compliance — ASCI code, influencer disclosure rules, sector restrictions (financial, health, education), plus AI-content labelling which is becoming standard well beyond politics.

**`[HUMAN]`:** source and summarise the rulebooks, the same way `resources/eci/` was built. This is research work, not engineering.

**`[AGENT]`:** support multiple rulebooks with per-organization selection, so a brand client retrieves ASCI context and a political client retrieves ECI context. Acceptance: an organization configured for brand compliance never receives ECI context in its reports, and vice versa.

---

## Phase 5 — Let the compounding assets accumulate

Two assets get better with every client and cannot be bought. Both start collecting during the Phase 2 pilot — **not later**.

### 5.1 Reviewer override capture `[HUMAN + AGENT]`

Every time a human reviewer disagrees with the model, that is labelled Indian-election-compliance data that does not exist anywhere else.

**`[HUMAN]` — define what counts:** a reviewer changing the risk level, removing or adding a risk category, or rejecting the recommendation. Define the review workflow so disagreement is captured as structured data rather than a free-text note.

**`[AGENT]` — goal:** overrides are recorded as first-class rows linked to the analysis they correct, queryable as a training and evaluation set.

**Acceptance:** an override query returns the original analysis, the human correction, the creative, its language, and the reviewer — ready to fold into the Phase 1 corpus.

**Business use:** re-run the Phase 1 evaluation quarterly with accumulated overrides folded in. Publish the movement. A competitor can copy your prompts; they cannot copy two years of Indian reviewer corrections.

### 5.2 Shared known-fake registry `[HUMAN + AGENT]`

The only real network effect in the product: a fake reported by client 1 protects client 10 instantly.

**`[HUMAN]` — governance first, before any code:**
- Cross-tenant sharing needs explicit client consent. Add an opt-in clause to the contract.
- **Share hashes and minimal metadata only — never the media itself, and never the reporting client's identity.**
- Decide the opt-out path and what happens to contributed hashes on termination.
- Get counsel sign-off. This is the piece most likely to create a data-sharing problem if done casually.

**`[AGENT]` — goal:** perceptual hashing of preserved media so re-uploads of known-fake assets are matched on submission, with matching scoped by the consent model above.

**Acceptance:** a previously-reported fake, re-uploaded in a different resolution or with light re-encoding, is matched against the registry; a client who has not opted in neither contributes to nor reads from the shared pool.

**Why this first among technical work:** it needs no platform API access, no scraping, and no legal exposure beyond the consent model — and it is the only feature whose value grows with every client added.

### 5.3 Publish accuracy quarterly `[HUMAN]`

Re-run the baseline each quarter and publish the number, including where it got worse. Nobody else in this niche can show a measured false-negative rate. Sustained honesty about limitations is a durable differentiator in a category full of overclaiming — and it is what makes institutional buyers (media houses, platforms) able to work with you at all.

---

## What not to do

- **Do not build feature nine.** You are past the point where more capability helps. Eight features and zero customers means the constraint is evidence and collection, not product.
- **Do not scrape platforms** until counsel has signed off on DPDP and the relevant terms of service. Official APIs plus your WhatsApp intake cover more of the real threat surface anyway — field workers forwarding a fake from a district group beat any crawler for hyper-local vernacular content, which is exactly where election misinformation lives.
- **Do not run a free pilot.**
- **Do not sell into a language whose Phase 1 false-negative rate you have not measured.**
- **Do not promise a deliverable from the audit table before its Phase 0 item ships.** This is how a good positioning turns into a broken promise in month two.
- **Do not let the monitoring product drift into profiling critics.** See guardrail 3.
