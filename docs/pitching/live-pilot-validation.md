# Live Pilot Validation Record

## Development-only run

Date: 28 September 2026 (IST)

The configured Apify task `facebook-public-content-monitor` was run against
two approved public Facebook pages in the development workspace. The task
completed successfully with 78 returned records. The webhook then fetched the
dataset using the server-side Apify token.

Observed results:

- 78 public-content records stored;
- 13 checkable claim candidates extracted;
- 2 repeat candidates detected;
- 1 ingestion audit event written;
- ingestion run marked `completed` with no error.

The repeat-alert path was then exercised with a temporary development webhook
destination and a short-lived duplicate dataset. The receiver got the expected
`monitoring_match_detected` payload with an exact-URL match, 100% similarity,
high risk, and the `public_content_repeat` category.

Temporary source, alert rule, and test datasets were removed after validation.

## What this proves

The development path works end-to-end for configured public sources:

Apify task → successful dataset → authenticated webhook → minimized evidence →
claim extraction → repeat detection → alert delivery → audit record.

## What it does not prove

This is not a production accuracy benchmark. It does not establish platform
coverage, claim truth, actor intent, coordinated behaviour, or reliable
collection under platform rate limits. A client pilot must measure precision and
reviewer correction rates on its own approved sources.

