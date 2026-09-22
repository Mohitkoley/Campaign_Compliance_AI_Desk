import { titleCase } from "@/lib/utils";

/**
 * Complaint / takedown packet builder.
 *
 * The evidence desk collected suspected fake content and stopped. This
 * assembles what a team actually files with it.
 *
 * Three scope rules, and they are load-bearing rather than decorative:
 *
 * 1. **No invented official forms.** Authority complaint formats change and
 *    are not reproduced here from memory. What this produces is a structured
 *    fact pack and a clearly-labelled draft that a person adapts into whatever
 *    the authority's current form requires. Presenting a guessed layout as an
 *    official form would be worse than producing nothing.
 * 2. **Indications, never findings.** The assessment is carried across
 *    verbatim, with its caveat attached to every document. No document here
 *    asserts that media *is* manipulated.
 * 3. **Nothing is sent.** Every output is prepared for a human to review, sign
 *    and file.
 */

export type ComplaintType =
  | "platform_impersonation"
  | "platform_manipulated_media"
  | "eci_complaint"
  | "legal_notice_facts";

export const complaintTypeLabels: Record<ComplaintType, string> = {
  platform_impersonation: "Platform report — impersonating account",
  platform_manipulated_media: "Platform report — manipulated media",
  eci_complaint: "Election authority complaint",
  legal_notice_facts: "Legal notice fact pack",
};

export type PacketSection = {
  heading: string;
  /** Free-text body paragraphs. */
  body?: string[];
  /** Label/value rows, for the factual sections. */
  rows?: Array<{ label: string; value: string }>;
  /** Bulleted items, for observations and attachments. */
  items?: string[];
};

export type PacketDocument = {
  type: ComplaintType;
  title: string;
  /** What this document is for and who it goes to. */
  purpose: string;
  /** Shown prominently on the document itself. */
  caveat: string;
  sections: PacketSection[];
};

export type ComplaintPacket = {
  reference_code: string;
  prepared_at: string;
  incident: PacketSection;
  evidence: PacketSection;
  assessment: PacketSection;
  documents: PacketDocument[];
  attachments: string[];
  filing_checklist: string[];
  standing_caveat: string;
};

export type ForensicSignalInput = {
  category: string;
  observation: string;
  weight: string;
};

export type ComplaintPacketInput = {
  referenceCode: string;
  complainantName: string | null;
  complainantDesignation: string | null;
  complainantAddress: string | null;
  complainantPhone: string | null;
  complainantEmail: string | null;
  subjectName: string | null;
  partyName: string | null;
  constituency: string | null;
  platform: string | null;
  contentUrl: string | null;
  postingHandle: string | null;
  observedAt: string | null;
  capturedAt: string | null;
  reachNote: string | null;
  mediaTitle: string | null;
  mediaType: string | null;
  contentHash: string | null;
  manipulationIndication: string | null;
  impersonationIndication: string | null;
  confidenceNote: string | null;
  signals: ForensicSignalInput[];
  matchedHandle: string | null;
  complaintTypes: ComplaintType[];
};

const standingCaveat =
  "This packet records observations and preserved evidence. The technical assessment it contains is an indication requiring human verification, not a finding of fact, and nothing in it certifies that the media is manipulated or inauthentic. It is prepared for review and signature before filing.";

function value(input: string | null | undefined, fallback = "To be completed") {
  const trimmed = input?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

function formatTimestamp(value: string | null) {
  if (!value) return "Not recorded";

  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "full",
      timeStyle: "long",
      timeZone: "Asia/Kolkata",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function generateComplaintCode() {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");

  return `CMP-${stamp}-${crypto.randomUUID().split("-")[0].toUpperCase()}`;
}

function incidentSection(input: ComplaintPacketInput): PacketSection {
  return {
    heading: "Incident",
    rows: [
      { label: "Media", value: value(input.mediaTitle) },
      { label: "Type", value: value(input.mediaType) },
      { label: "Person or page depicted", value: value(input.subjectName) },
      { label: "Party", value: value(input.partyName) },
      { label: "Constituency", value: value(input.constituency) },
      { label: "Platform", value: value(input.platform) },
      { label: "Posting account", value: value(input.postingHandle) },
      { label: "Content location", value: value(input.contentUrl) },
      { label: "Observed on platform", value: formatTimestamp(input.observedAt) },
      { label: "Circulation noted", value: value(input.reachNote, "Not recorded") },
    ],
  };
}

function evidenceSection(input: ComplaintPacketInput): PacketSection {
  return {
    heading: "Preserved evidence",
    rows: [
      { label: "Content hash (SHA-256)", value: value(input.contentHash, "Not recorded") },
      { label: "Preserved at", value: formatTimestamp(input.capturedAt) },
      { label: "Observed at", value: formatTimestamp(input.observedAt) },
      { label: "Reference", value: input.referenceCode },
    ],
    body: [
      "The file was preserved before assessment and has not been altered since. The hash above identifies that exact file and can be recomputed by any recipient to confirm the copy they hold is the same one.",
    ],
  };
}

function assessmentSection(input: ComplaintPacketInput): PacketSection {
  const items = input.signals.map(
    (signal) => `[${signal.weight}] ${titleCase(signal.category)}: ${signal.observation}`,
  );

  return {
    heading: "Technical assessment",
    rows: [
      {
        label: "Manipulation",
        value: titleCase(input.manipulationIndication ?? "inconclusive"),
      },
      {
        label: "Impersonation",
        value: titleCase(input.impersonationIndication ?? "inconclusive"),
      },
    ],
    body: [
      value(
        input.confidenceNote,
        "No automated assessment was available for this media.",
      ),
      "These are indications drawn from observable characteristics. They are not a determination that the media is manipulated, and a recipient should form their own view.",
    ],
    items: items.length > 0 ? items : ["No specific observations were recorded."],
  };
}

function platformDocument(
  input: ComplaintPacketInput,
  type: "platform_impersonation" | "platform_manipulated_media",
): PacketDocument {
  const isImpersonation = type === "platform_impersonation";

  return {
    type,
    title: complaintTypeLabels[type],
    purpose: `Facts for ${value(input.platform, "the platform")}'s own reporting form. Platform forms differ and change; transcribe these facts into whichever fields the current form provides.`,
    caveat: standingCaveat,
    sections: [
      {
        heading: "Reporter",
        rows: [
          { label: "Name", value: value(input.complainantName) },
          { label: "Role", value: value(input.complainantDesignation) },
          { label: "Email", value: value(input.complainantEmail) },
          { label: "Phone", value: value(input.complainantPhone) },
        ],
      },
      {
        heading: "Reported content",
        rows: [
          { label: "URL", value: value(input.contentUrl) },
          { label: "Account", value: value(input.postingHandle) },
          { label: "Observed", value: formatTimestamp(input.observedAt) },
        ],
      },
      {
        heading: "Grounds",
        body: isImpersonation
          ? [
              input.matchedHandle
                ? `The account presents itself as ${input.matchedHandle}, a handle registered to ${value(input.subjectName, "the complainant")}. The complainant did not publish this content.`
                : `The account appears to present itself as ${value(input.subjectName, "the complainant")}, who did not publish this content.`,
              "The report is that an account is representing itself as someone it is not. It is for the platform to determine whether its impersonation policy is engaged.",
            ]
          : [
              `The media depicts ${value(input.subjectName, "the complainant")} and is circulating in a manner the complainant believes misrepresents them.`,
              "An assessment of observable characteristics is attached. It indicates rather than establishes manipulation, and the platform should apply its own review.",
            ],
      },
      {
        heading: "Requested action",
        items: [
          "Review the reported content against the platform's policies.",
          "Confirm receipt and provide a reference number.",
          "Advise the outcome of the review.",
        ],
      },
    ],
  };
}

function eciDocument(input: ComplaintPacketInput): PacketDocument {
  return {
    type: "eci_complaint",
    title: complaintTypeLabels.eci_complaint,
    purpose:
      "A fact pack for a complaint to the relevant election authority. The authority's current complaint format is not reproduced here — transfer these facts into the form or portal the authority presently requires.",
    caveat: standingCaveat,
    sections: [
      {
        heading: "Complainant",
        rows: [
          { label: "Name", value: value(input.complainantName) },
          { label: "Designation", value: value(input.complainantDesignation) },
          { label: "Address", value: value(input.complainantAddress) },
          { label: "Phone", value: value(input.complainantPhone) },
          { label: "Email", value: value(input.complainantEmail) },
          { label: "Constituency", value: value(input.constituency) },
        ],
      },
      {
        heading: "Subject of complaint",
        rows: [
          { label: "Content location", value: value(input.contentUrl) },
          { label: "Platform", value: value(input.platform) },
          { label: "Posting account", value: value(input.postingHandle) },
          { label: "Person depicted", value: value(input.subjectName) },
          { label: "First observed", value: formatTimestamp(input.observedAt) },
        ],
      },
      {
        heading: "Statement of facts",
        body: [
          `On ${formatTimestamp(input.observedAt)}, the complainant observed the content identified above circulating on ${value(input.platform, "a social media platform")}.`,
          `The content depicts ${value(input.subjectName, "the complainant")}. The complainant states that it does not accurately represent them and did not originate from them.`,
          "A copy was preserved at the time of observation. Its content hash is recorded in the evidence section of this packet and can be verified against the attached file.",
          "An assessment of the media's observable characteristics is attached. It is an indication and not a determination; the complainant does not assert it as proof.",
        ],
      },
      {
        heading: "Relief sought",
        items: [
          "That the complaint be taken on record.",
          "That the content be examined under the applicable provisions.",
          "That such directions be issued as the authority considers appropriate.",
        ],
      },
      {
        heading: "Verification",
        body: [
          "I, the complainant named above, state that the facts set out in this complaint are true to the best of my knowledge and belief, and that the annexures are genuine copies of what they purport to be.",
        ],
      },
    ],
  };
}

function legalNoticeDocument(input: ComplaintPacketInput): PacketDocument {
  return {
    type: "legal_notice_facts",
    title: complaintTypeLabels.legal_notice_facts,
    purpose:
      "Facts assembled for a lawyer to draft from. This is deliberately not a drafted notice: the cause of action, the reliefs and the wording are a lawyer's judgement, and a template would invite sending something unconsidered.",
    caveat: standingCaveat,
    sections: [
      {
        heading: "Parties",
        rows: [
          { label: "Aggrieved party", value: value(input.subjectName) },
          { label: "Represented by", value: value(input.complainantName) },
          { label: "Publisher / account", value: value(input.postingHandle) },
          { label: "Platform", value: value(input.platform) },
        ],
      },
      {
        heading: "Chronology",
        rows: [
          { label: "Observed on platform", value: formatTimestamp(input.observedAt) },
          { label: "Preserved", value: formatTimestamp(input.capturedAt) },
          { label: "Packet prepared", value: formatTimestamp(new Date().toISOString()) },
        ],
      },
      {
        heading: "Facts available",
        items: [
          `Content location: ${value(input.contentUrl)}`,
          `Content hash (SHA-256): ${value(input.contentHash, "Not recorded")}`,
          `Circulation noted: ${value(input.reachNote, "Not recorded")}`,
          `Technical assessment: manipulation ${titleCase(input.manipulationIndication ?? "inconclusive")}, impersonation ${titleCase(input.impersonationIndication ?? "inconclusive")}`,
        ],
      },
      {
        heading: "For the drafting lawyer",
        items: [
          "The technical assessment is an indication only and should not be pleaded as established fact.",
          "The preserved file and its hash are available and can be produced.",
          "No public statement has been made on the basis of this packet.",
          "Confirm the identity of the account holder independently before naming a respondent.",
        ],
      },
    ],
  };
}

function filingChecklist(input: ComplaintPacketInput): string[] {
  const checklist = [
    "Confirm the technical assessment with a human reviewer before filing.",
    "Verify the content is still live, and record it if it has been removed.",
    "Attach the preserved file and confirm its hash matches the evidence record.",
    "Have the complainant read and sign the statement of facts.",
  ];

  if (input.complaintTypes.includes("eci_complaint")) {
    checklist.push(
      "Check the authority's current complaint format and transfer these facts into it.",
    );
  }

  if (
    input.complaintTypes.includes("platform_impersonation") ||
    input.complaintTypes.includes("platform_manipulated_media")
  ) {
    checklist.push(
      "Submit through the platform's own reporting flow and record the reference number it returns.",
    );
  }

  if (input.complaintTypes.includes("legal_notice_facts")) {
    checklist.push("Route the fact pack to counsel; do not send it as a notice.");
  }

  checklist.push(
    "Route to legal review before making any public statement about this content.",
  );

  return checklist;
}

export function buildComplaintPacket(input: ComplaintPacketInput): ComplaintPacket {
  const documents: PacketDocument[] = [];

  for (const type of input.complaintTypes) {
    if (type === "platform_impersonation" || type === "platform_manipulated_media") {
      documents.push(platformDocument(input, type));
    } else if (type === "eci_complaint") {
      documents.push(eciDocument(input));
    } else if (type === "legal_notice_facts") {
      documents.push(legalNoticeDocument(input));
    }
  }

  return {
    reference_code: input.referenceCode,
    prepared_at: new Date().toISOString(),
    incident: incidentSection(input),
    evidence: evidenceSection(input),
    assessment: assessmentSection(input),
    documents,
    attachments: [
      "Preserved copy of the reported media",
      "Screenshot of the content in context, showing the account and timestamp",
      "Evidence record showing the content hash and preservation time",
      "Technical assessment with its confidence note",
      "Complainant identification",
    ],
    filing_checklist: filingChecklist(input),
    standing_caveat: standingCaveat,
  };
}
