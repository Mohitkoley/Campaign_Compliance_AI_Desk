# Privacy and Data-Retention Policy (India Draft)

**Status:** implementation draft for an India-based pilot. This document is
not legal advice and must be reviewed by the client’s Indian privacy counsel
before production use. It is intended to be read alongside the Digital Personal
Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025,
as applicable. The official Act is published by the Ministry of Electronics and
Information Technology ([MeitY source](https://www.meity.gov.in/writereaddata/files/Digital%20Personal%20Data%20Protection%20Act%202023.pdf)).

## Purpose and scope

The Desk processes limited public-content records to help an authorised team
review factual claims, preserve evidence, detect repeated public narratives,
and prepare evidence-linked response drafts. It is not designed to identify
private individuals, infer political affiliation, infer intent, or monitor
private groups.

## Data minimisation

The system should retain only the public URL, public handle when necessary for
source context, caption or claim text, public engagement summary, timestamps,
media links needed for review, reviewer decisions, evidence links, and audit
metadata. Do not import follower lists, private messages, contact books,
passwords, or unnecessary profile attributes.

## Human review and safeguards

Automated extraction creates a review candidate; it does not establish truth,
intent, coordination, or legal liability. A verdict requires evidence and an
authorised reviewer. Public wording must remain factual, source-linked, and
non-accusatory. High-risk cases should be escalated to the client’s legal or
policy owner before publication.

## Access and retention

Use workspace isolation, least-privilege roles, audit logs, and separate
development and production projects. The client should set the shortest
retention period compatible with its purpose. The current product supports
separate periods for observed content, captured media, and transcripts, plus a
legal hold that pauses automated deletion. Incident-linked evidence and audit
records require an explicit retention decision before deletion.

## Third parties and transfers

Apify, Supabase, Sentry, messaging providers, and any AI provider must be
listed in the client’s vendor review. Secrets must remain server-side. The
client must approve the regions, subprocessors, cross-border transfers, and
contractual terms before production processing.

## Rights, complaints, and breach handling

The contracting party must nominate a privacy contact and define how requests,
corrections, deletion requests, complaints, and security incidents are received
and handled. The Desk’s audit trail should support investigation but should not
be treated as a substitute for the client’s legal response process.

## Approval gate

No production launch should occur until counsel confirms the purpose, lawful
basis/notice position, vendor terms, retention schedule, access model, and
incident-notification process for the intended client and use case.

