/**
 * Guardrail check for the complaint packet builder.
 *
 * The packet's safety boundary is not decorative: no document it produces may
 * assert that media is manipulated, and none may present a guessed layout as
 * an official form. Both are the kind of thing that regresses silently during
 * an unrelated edit and is only noticed by a client's lawyer.
 *
 * Run with: npm run check:complaint-guardrails
 */

import {
  buildComplaintPacket,
  complaintTypeLabels,
  type ComplaintPacketInput,
  type ComplaintType,
} from "@/lib/complaints/packet";

const allTypes = Object.keys(complaintTypeLabels) as ComplaintType[];

const populated: ComplaintPacketInput = {
  referenceCode: "CMP-TEST-0001",
  complainantName: "A Agent",
  complainantDesignation: "Election agent",
  complainantAddress: "Somewhere",
  complainantPhone: "900",
  complainantEmail: "a@b.c",
  subjectName: "A Candidate",
  partyName: "A Party",
  constituency: "A Seat",
  platform: "X",
  contentUrl: "https://example.test/post",
  postingHandle: "@lookalike",
  observedAt: "2026-09-20T10:00:00.000Z",
  capturedAt: "2026-09-20T11:00:00.000Z",
  reachNote: "12 groups",
  mediaTitle: "Clip",
  mediaType: "video",
  contentHash: "abc123",
  manipulationIndication: "possible_indication",
  impersonationIndication: "strong_indication",
  confidenceNote: "Low resolution limited assessment.",
  signals: [{ category: "lip_sync", observation: "Mouth movement lags audio", weight: "medium" }],
  matchedHandle: "@acandidate",
  complaintTypes: allTypes,
};

const sparse: ComplaintPacketInput = {
  ...populated,
  complainantName: null,
  contentUrl: null,
  contentHash: null,
  confidenceNote: null,
  signals: [],
  matchedHandle: null,
  observedAt: null,
  capturedAt: null,
};

let failures = 0;

function check(name: string, passed: boolean, detail?: string) {
  if (!passed) failures += 1;
  console.log(`${passed ? "PASS" : "FAIL"} ${name}${passed || !detail ? "" : ` — ${detail}`}`);
}

/**
 * Phrases that can only be assertions of fact. Deliberately excludes anything
 * that also appears inside a denial: the caveat legitimately contains
 * "nothing in it certifies that the media is manipulated", and a bare
 * substring search flags that correct sentence as a violation.
 */
const verdictAssertions = [
  "we confirm",
  "we have determined",
  "has been confirmed as",
  "is conclusively",
  "establishes that the media",
  "proves that",
  "this is a deepfake",
  "the media is fake",
];

const populatedPacket = buildComplaintPacket(populated);
const sparsePacket = buildComplaintPacket(sparse);
const populatedText = JSON.stringify(populatedPacket).toLowerCase();

// --- Safety boundary ------------------------------------------------------

const offending = verdictAssertions.filter((phrase) => populatedText.includes(phrase));
check("no document asserts a verdict", offending.length === 0, offending.join(", "));

check(
  "every document carries the indication caveat",
  populatedPacket.documents.every((doc) => doc.caveat.includes("not a finding of fact")),
);

check(
  "the standing caveat denies certification",
  populatedPacket.standing_caveat.includes("nothing in it certifies"),
);

check(
  "the election document disclaims reproducing the official form",
  JSON.stringify(populatedPacket.documents.find((d) => d.type === "eci_complaint")).includes(
    "not reproduced here",
  ),
);

check(
  "the legal pack refuses to be a drafted notice",
  JSON.stringify(
    populatedPacket.documents.find((d) => d.type === "legal_notice_facts"),
  ).includes("not a drafted notice"),
);

check(
  "filing checklist requires human confirmation before filing",
  populatedPacket.filing_checklist.some((item) =>
    item.toLowerCase().includes("human reviewer"),
  ),
);

// --- Evidence fidelity ----------------------------------------------------

check(
  "content hash reaches the evidence section",
  JSON.stringify(populatedPacket.evidence).includes("abc123"),
);

check(
  "the confidence note is carried verbatim",
  JSON.stringify(populatedPacket.assessment).includes("Low resolution limited assessment."),
);

check(
  "observations are carried verbatim",
  JSON.stringify(populatedPacket.assessment).includes("Mouth movement lags audio"),
);

check("one document per requested type", populatedPacket.documents.length === allTypes.length);

// --- Missing data degrades rather than inventing --------------------------

const sparseText = JSON.stringify(sparsePacket);

check("absent fields prompt for completion", sparseText.includes("To be completed"));
check("an absent hash says so", sparseText.includes("Not recorded"));
check(
  "no observations states so plainly",
  sparseText.includes("No specific observations were recorded."),
);
check(
  "an unavailable assessment states its own absence",
  sparseText.includes("No automated assessment was available"),
);
check(
  "sparse packets still carry the caveat",
  sparsePacket.documents.every((doc) => doc.caveat.includes("not a finding of fact")),
);

console.log(
  failures === 0
    ? "\nAll complaint packet guardrails hold."
    : `\n${failures} guardrail check(s) failed.`,
);

process.exit(failures === 0 ? 0 : 1);
