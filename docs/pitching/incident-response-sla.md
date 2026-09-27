# Incident Response SLA (Pilot Draft)

This is an operational commitment template, not a guarantee that every
platform or source will be available.

## Severity levels

**P0 — Critical:** production workspace unavailable, cross-workspace data
exposure suspected, or a high-risk alert cannot be contained.

**P1 — High:** ingestion is failing for an approved source, a high-priority
incident is blocked, or alert delivery is failing during an active operation.

**P2 — Standard:** one feature is degraded, a non-critical source is delayed,
or a report/dashboard is incorrect but work can continue.

**P3 — Request:** configuration, training, export, or enhancement request.

## Target response

| Severity | Acknowledge | Update cadence | Target next step |
|---|---:|---:|---|
| P0 | 30 minutes, contracted on-call only | Every 60 minutes | Containment or workaround within 4 hours |
| P1 | 4 business hours | Daily | Workaround or recovery plan within 1 business day |
| P2 | 1 business day | Every 2 business days | Fix or documented workaround within 5 business days |
| P3 | 2 business days | At milestone | Scheduled into an agreed release plan |

## Response process

1. Acknowledge the report and assign an incident owner.
2. Preserve relevant audit, ingestion, and Sentry evidence.
3. Contain access or ingestion problems before investigating root cause.
4. Notify the client’s named owner and legal/security contact when required.
5. Record timeline, impact, scope, decision log, and recovery actions.
6. Close only after the client owner accepts the workaround or resolution.
7. Provide a post-incident note for P0 and P1 incidents.

## Explicit boundaries

The service team does not decide whether a person acted maliciously, publish a
political response, contact a platform, or provide legal advice. Those actions
remain with the client’s authorised human team.

