# Go-to-Market Execution Plan

**Status:** active
**Last updated:** 2026-09-22
**Sequence:** accuracy baseline → paid defence-led pilot → collection plumbing → year-round retainer → compounding assets

---

## How to use this document

This plan is written to be executed by an AI coding agent working alongside a human operator.

- **Sections marked `[AGENT]`** are technical. They state the goal and the acceptance criteria. The agent decides the implementation — do not expect step-by-step instructions here.
- **Sections marked `[HUMAN]`** are business operations, sales, legal, or data-sourcing work. These are written in detail because they cannot be inferred from the codebase: they need real-world judgement, external parties, or decisions only the founder can make.
- **Sections marked `[HUMAN + AGENT]`** need a human to supply inputs or decisions, then the agent executes.

An agent picking this up should read **Current state** and **Non-negotiable guardrails** first, then work the phases in order. Phase 3 runs in parallel with Phase 2.

---

## Current state (verified 2026-09-22)

| Item | State |
|---|---|
| Features built | 8 (vernacular, WhatsApp intake, MCMC packets, alerts, forensics, bulk upload, AI-label fixer, weekly report) |
| Production Supabase (`brainovatech` / `qyrhwrvllknglrxabcbk`) | Migration 0006 applied; 5/5 users have profiles |
| Dev Supabase (`campaign-compliance-dev` / `lijlorazufnrezzgkrig`) | Migration 0006 applied; 19/19 profiles |
| Production deployment | Running `main` @ `8d747d3` |
| Redirect-loop fix `f2f8968` | **Not merged to `main`, not deployed** |
| Production env vars for new features | **None set** |
| Paying customers | 0 |
| Accuracy data on real creatives | None |
| Revenue plumbing (quotas, metering, payments) | Not enforced / not built |

---

## Non-negotiable guardrails

These constrain every phase. An agent must not "optimise" past them, and a human must not sell past them.

1. **Never claim detection certainty.** The forensics module outputs indications, never verdicts. There is no "confirmed fake" state and there must never be one. Sales material must not say "we detect deepfakes."
2. **Sell speed and evidence, not detection accuracy.** The promises that hold every time: flagged within the SLA window, preserved with hash and timestamp, packaged for filing. Detection quality varies; chain of custody does not.
3. **Defend the client, never profile critics.** Monitoring is scoped to media depicting the client's candidate, impersonating the client's registered handles, or matching known-fake assets. Do not build per-person profiles of individuals who criticise the client. This is a market-size decision as much as an ethical one: a defence tool sells to candidates, officeholders, media houses and fact-checkers; a surveillance tool sells to one side and dies with them.
4. **Human review is always required before action.** No output of this system is legal approval, and no output justifies a public accusation on its own.
5. **Legal review before any scraping or new personal-data processing.** DPDP obligations and platform terms of service both apply and both change. Get written counsel sign-off before shipping any collection mechanism beyond user-submitted URLs and official APIs.

---

## Phase 0 — Unblock production (2 days)

Everything downstream depends on this. Do it first.

### 0.1 Deploy the redirect-loop fix `[AGENT]`

Commit `f2f8968` on `claude/repo-business-opportunities-v36q0g` fixes an infinite redirect loop that renders the entire app blank for any signed-in user with no `profiles` row. It is not on `main`.

**Acceptance:** `f2f8968` merged to `main`, production deployment green, a user with no profile row lands on `/onboarding` with a readable message instead of a blank page.

### 0.2 Set production environment variables `[HUMAN]`

Five of the eight shipped features are inert without these. Set in Vercel → project `campaign-compliance-ai-desk` → Settings → Environment Variables → **Production** target.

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

**Priority order:** `GEMINI_API_KEY` first — one key activates the two highest-value features.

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
- The existing 14 cases in `lib/evals/compliance-test-cases.json` — keep them, they are a starting point, not a baseline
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

**Demo script — open with the fake clip, not the poster upload:**
1. "Here is a manipulated clip of a candidate." Upload to forensics.
2. Show the signals, the confidence note, the content hash, the preserved timestamp.
3. Show the generated complaint packet — platform report plus ECI complaint.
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
- **SLA:** a named turnaround for incident assessment (start conservative — 4 business hours beats a 1-hour promise you miss).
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
- Onboarding the client's official handles and party knowledge base (`resources/party/` is currently an empty README)
- Whatever breaks under real use

**Resist building features during the pilot.** The pilot's job is to tell you what to build next.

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
- **Do not let the monitoring product drift into profiling critics.** See guardrail 3.
