import "server-only";

import { geminiModelName, runMultiMediaJsonPrompt } from "@/lib/ai/multimodal";
import { formatRange, type ComparisonResult } from "@/lib/media/video-match";

/**
 * Describes, in words, the differences the frame comparison located.
 *
 * The comparison in `video-match.ts` finds where the copy departs from the
 * original; it cannot say what was in a removed passage or what a caption now
 * reads. Gemini watches both files and fills that in, anchored to the
 * timestamps already found so it describes rather than hunts.
 *
 * Same rules as the forensics prompt: observations a reviewer can check, no
 * claim of intent, and no verdict on whether the edit is misleading. Whether a
 * cut changes the meaning of a statement is exactly the judgment a human
 * reviewer and a lawyer need to make.
 */

export type DifferenceNote = {
  finding_index: number;
  in_original: string;
  in_copy: string;
  note: string;
};

export type ComparisonDescription = {
  overview: string;
  difference_notes: DifferenceNote[];
  additional_observations: string[];
  confidence_note: string;
};

function buildPrompt(result: ComparisonResult) {
  const findings = result.findings.length
    ? result.findings
        .map((finding, index) => {
          const where = [
            finding.original ? `original ${formatRange(finding.original)}` : null,
            finding.suspect ? `copy ${formatRange(finding.suspect)}` : null,
          ]
            .filter(Boolean)
            .join(", ");
          return `${index}. [${finding.kind}] ${where || "whole file"}: ${finding.description}`;
        })
        .join("\n")
    : "None. The frame comparison found no differences inside the matched footage.";

  return `You are assisting an election compliance team in India. Two videos are attached. The FIRST is the ORIGINAL, supplied by the campaign. The SECOND is a COPY found circulating.

An automated frame-and-audio comparison has already aligned the two and located these differences (timestamps are minutes:seconds):
${findings}

Watch and listen to both videos. For each numbered difference, describe what is actually in the original and in the copy at those timestamps: what is said, what is shown, what text appears, in the original language and script with an English gloss where speech or text is not in English.

Return ONLY valid JSON in this shape:
{
  "overview": "two or three sentences describing how the copy differs from the original, stated as observations",
  "difference_notes": [
    {
      "finding_index": 0,
      "in_original": "what is seen and heard in the original at this point; empty string if the difference exists only in the copy",
      "in_copy": "what is seen and heard in the copy at this point; empty string if this part is absent from the copy",
      "note": "anything a reviewer should check here, such as whether the surrounding words now join into a different sentence"
    }
  ],
  "additional_observations": ["differences you notice that are not in the list above, each with timestamps"],
  "confidence_note": "one or two sentences on what you could and could not assess"
}

Rules:
- Describe only what is observable in the two files. Quote speech rather than paraphrase it where you can.
- Do not state that the copy is misleading, fake, or made with intent to deceive. You may point out where a reader should check whether meaning has changed.
- Do not speculate about who made the copy or why.
- If you cannot confirm a listed difference, say so in its note rather than inventing content.
- Name only public figures who are plainly depicted. Do not identify private individuals.`;
}

export async function describeVideoDifferences({
  originalUrl,
  suspectUrl,
  result,
}: {
  originalUrl: string;
  suspectUrl: string;
  result: ComparisonResult;
}): Promise<{ description: ComparisonDescription; modelName: string } | null> {
  const parsed = await runMultiMediaJsonPrompt<Record<string, unknown>>({
    files: [
      { fileUrl: originalUrl, sourceType: "video", displayName: "Original" },
      { fileUrl: suspectUrl, sourceType: "video", displayName: "Copy" },
    ],
    prompt: buildPrompt(result),
  });

  if (!parsed) return null;

  const notes = Array.isArray(parsed.difference_notes)
    ? parsed.difference_notes.flatMap((entry): DifferenceNote[] => {
        if (!entry || typeof entry !== "object") return [];
        const record = entry as Record<string, unknown>;
        const index = Number(record.finding_index);
        if (!Number.isInteger(index) || index < 0 || index >= result.findings.length) return [];
        return [
          {
            finding_index: index,
            in_original: typeof record.in_original === "string" ? record.in_original : "",
            in_copy: typeof record.in_copy === "string" ? record.in_copy : "",
            note: typeof record.note === "string" ? record.note : "",
          },
        ];
      })
    : [];

  return {
    description: {
      overview: typeof parsed.overview === "string" ? parsed.overview : "",
      difference_notes: notes,
      additional_observations: Array.isArray(parsed.additional_observations)
        ? parsed.additional_observations.filter(
            (entry): entry is string => typeof entry === "string",
          )
        : [],
      confidence_note:
        typeof parsed.confidence_note === "string"
          ? parsed.confidence_note
          : "The description could not be summarized. Rely on the timestamped comparison.",
    },
    modelName: geminiModelName(),
  };
}
