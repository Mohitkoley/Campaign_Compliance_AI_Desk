import "server-only";

import { createHash } from "node:crypto";

import { matchOfficialHandle, type OfficialHandle } from "@/lib/ai/handle-match";
import { geminiModelName, runMediaJsonPrompt } from "@/lib/ai/multimodal";
import type { SourceType } from "@/lib/types";

export { matchOfficialHandle };
export type { OfficialHandle };

/**
 * Media forensics: manipulation and impersonation indications.
 *
 * This is the defensive half of the product. A campaign that believes a
 * doctored clip of its candidate is circulating needs a fast, recorded
 * assessment and an evidence trail, not a verdict.
 *
 * Every output here is deliberately phrased as an indication. Detection of
 * synthetic media is not reliable enough to assert that something is or is not
 * a deepfake, and a false accusation during an election is its own harm. The
 * schema has no "confirmed" state, human review is always required, and the
 * recommended actions never include publishing an accusation.
 */

export type ManipulationIndication =
  | "no_clear_indication"
  | "weak_indication"
  | "possible_indication"
  | "strong_indication"
  | "inconclusive";

export type ImpersonationIndication =
  | "no_clear_indication"
  | "possible_indication"
  | "strong_indication"
  | "inconclusive";

export type ForensicSignal = {
  category: string;
  observation: string;
  weight: "low" | "medium" | "high";
};

export type ForensicsReport = {
  manipulation_indication: ManipulationIndication;
  impersonation_indication: ImpersonationIndication;
  confidence_note: string;
  signals: ForensicSignal[];
  depicted_persons: string[];
  claimed_identity: string | null;
  visible_text: string;
  spoken_summary: string;
  recommended_actions: string[];
  human_review_required: true;
};

const allowedManipulation: ManipulationIndication[] = [
  "no_clear_indication",
  "weak_indication",
  "possible_indication",
  "strong_indication",
  "inconclusive",
];

const allowedImpersonation: ImpersonationIndication[] = [
  "no_clear_indication",
  "possible_indication",
  "strong_indication",
  "inconclusive",
];

const forensicsPrompt = `You are a cautious media forensics assistant supporting an election compliance team in India. The team suspects a piece of circulating media may be manipulated, synthetic, or posted by an account impersonating their candidate or party.

You are NOT a detector and you must never claim certainty. Synthetic media detection is unreliable. Your job is to describe observable signals and let a human decide.

Return ONLY valid JSON in this shape:
{
  "manipulation_indication": "no_clear_indication | weak_indication | possible_indication | strong_indication | inconclusive",
  "impersonation_indication": "no_clear_indication | possible_indication | strong_indication | inconclusive",
  "confidence_note": "one or two sentences stating plainly what you could and could not assess, and why",
  "signals": [
    {
      "category": "face_boundary | lip_sync | lighting | shadows | texture | compression | audio_artifact | background_warp | text_overlay | metadata_claim | account_presentation | other",
      "observation": "what is actually visible or audible that a reviewer can check for themselves",
      "weight": "low | medium | high"
    }
  ],
  "depicted_persons": ["public figures who appear to be depicted"],
  "claimed_identity": "the account, handle, party, or organisation this media presents itself as coming from, or null",
  "visible_text": "any on-screen text, handles, or watermarks, in the original script",
  "spoken_summary": "what is said, summarized; empty string if no speech"
}

Rules:
- Describe only what is observable. Never assert that something IS a deepfake or IS authentic.
- Use "inconclusive" freely. Low resolution, heavy compression, and short clips genuinely prevent assessment.
- Do not identify private individuals. Name only public figures who are plainly depicted.
- Do not speculate about who created the media or their motive.
- Absence of visible artifacts is not evidence of authenticity. Say so in the confidence note when relevant.`;

function coerceSignals(value: unknown): ForensicSignal[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];

    const record = entry as Record<string, unknown>;
    const observation = typeof record.observation === "string" ? record.observation : null;

    if (!observation) return [];

    const weight = record.weight;

    return [
      {
        category: typeof record.category === "string" ? record.category : "other",
        observation,
        weight: weight === "high" || weight === "medium" ? weight : "low",
      },
    ];
  });
}

function coerceStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

/**
 * Standard next steps. These are verification and record-keeping actions. The
 * product does not tell a campaign to publish a denial or an accusation.
 */
function recommendedActions({
  manipulation,
  impersonation,
}: {
  manipulation: ManipulationIndication;
  impersonation: ImpersonationIndication;
}) {
  const actions = [
    "Preserve the original file, source URL, and capture time in the evidence vault before the post is edited or deleted.",
    "Have a human reviewer confirm these observations against the source media.",
  ];

  if (manipulation === "possible_indication" || manipulation === "strong_indication") {
    actions.push(
      "Seek an independent technical assessment before describing this publicly as manipulated.",
      "Locate the original, unaltered footage or image if one exists, and record where it came from.",
    );
  }

  if (impersonation === "possible_indication" || impersonation === "strong_indication") {
    actions.push(
      "Compare the posting account against your registered official handles.",
      "Prepare a platform impersonation report with the evidence record attached.",
    );
  }

  if (manipulation === "inconclusive" || impersonation === "inconclusive") {
    actions.push(
      "Obtain a higher-quality copy of the media if possible; the available version is too degraded to assess.",
    );
  }

  actions.push(
    "Route to legal review before filing a complaint or making any public statement.",
  );

  return actions;
}

export async function analyzeMediaForensics({
  fileUrl,
  sourceType,
}: {
  fileUrl: string;
  sourceType: SourceType;
}): Promise<{ report: ForensicsReport; modelName: string } | null> {
  const parsed = await runMediaJsonPrompt<Record<string, unknown>>({
    fileUrl,
    sourceType,
    prompt: forensicsPrompt,
  });

  if (!parsed) return null;

  const manipulation = allowedManipulation.includes(
    parsed.manipulation_indication as ManipulationIndication,
  )
    ? (parsed.manipulation_indication as ManipulationIndication)
    : "inconclusive";

  const impersonation = allowedImpersonation.includes(
    parsed.impersonation_indication as ImpersonationIndication,
  )
    ? (parsed.impersonation_indication as ImpersonationIndication)
    : "inconclusive";

  return {
    report: {
      manipulation_indication: manipulation,
      impersonation_indication: impersonation,
      confidence_note:
        typeof parsed.confidence_note === "string"
          ? parsed.confidence_note
          : "The assessment could not be summarized. Treat this result as inconclusive.",
      signals: coerceSignals(parsed.signals),
      depicted_persons: coerceStringArray(parsed.depicted_persons),
      claimed_identity:
        typeof parsed.claimed_identity === "string" && parsed.claimed_identity.trim()
          ? parsed.claimed_identity
          : null,
      visible_text: typeof parsed.visible_text === "string" ? parsed.visible_text : "",
      spoken_summary: typeof parsed.spoken_summary === "string" ? parsed.spoken_summary : "",
      recommended_actions: recommendedActions({ manipulation, impersonation }),
      human_review_required: true,
    },
    modelName: geminiModelName(),
  };
}

/**
 * SHA-256 of the preserved file, so the evidence record can show the media has
 * not changed since it was captured.
 */
export function hashContent(buffer: ArrayBuffer | Buffer) {
  return createHash("sha256")
    .update(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer))
    .digest("hex");
}
