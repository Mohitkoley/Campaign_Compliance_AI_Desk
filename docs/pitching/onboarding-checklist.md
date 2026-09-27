# Client Onboarding Checklist (India Pilot)

## Before access is granted

- Name the contracting entity, workspace owner, data owner, and incident lead.
- Confirm the approved purpose: public-content integrity and response support.
- List prohibited uses: private-group scraping, doxxing, political persuasion
  targeting, automated accusations, and automated takedowns.
- Confirm the approved public platforms, pages, keywords, languages, and
  geographies.
- Agree retention periods, legal-hold rules, export rules, and deletion owner.
- Obtain the client’s written approval for each monitored source.

## Workspace setup

- Create separate development and production workspaces.
- Configure admins, managers, reviewers, and read-only stakeholders.
- Configure the Apify task and webhook secret without sharing secrets in chat.
- Add alert destinations and test them with a non-production notification.
- Confirm the production domain, cron secret, Sentry project, and backup owner.
- Import the approved verdict library with evidence and recheck dates.

## Reviewer training

- Explain that a post, claim, verdict, and incident are different records.
- Require a source-backed review note for every verdict.
- Require reviewers to distinguish “contradicted” from “intentional deception.”
- Demonstrate confirm/reject repeat matching.
- Demonstrate incident escalation, legal review, and archival.
- Demonstrate response drafting and manager approval.

## Go-live gate

- Complete one successful live Apify import.
- Confirm the sample claims and source URLs are visible.
- Confirm an alert reaches its configured destination.
- Run reviewer, manager, admin, and cross-workspace checks.
- Record baseline metrics and approve the first weekly review date.

