/**
 * AI / synthetic content label specification.
 *
 * The checker flags a missing label; this describes the label that would
 * satisfy it, so the same numbers drive both the rendered overlay and the
 * instructions shown for media the app cannot re-render.
 */

export type LabelText = "AI-Generated" | "Digitally Enhanced" | "Synthetic Content";

export const labelTextOptions: readonly LabelText[] = [
  "AI-Generated",
  "Digitally Enhanced",
  "Synthetic Content",
] as const;

/** Minimum share of the visible area the label band must cover. */
export const minimumCoverageRatio = 0.1;

/**
 * Images may carry the label at top or bottom; video must carry it at the top
 * of the screen.
 */
export type LabelPosition = "top" | "bottom";

export type LabelPlan = {
  bandHeight: number;
  fontSize: number;
  paddingX: number;
  disclosureFontSize: number;
  coverageRatio: number;
};

/**
 * Sizes the label band for an image.
 *
 * The band is 10% of the image height, which is also 10% of the visible area
 * for a full-width band. Small images get a floor on text size so the label
 * stays legible rather than technically present.
 */
export function planLabel({
  width,
  height,
  hasDisclosure,
}: {
  width: number;
  height: number;
  hasDisclosure: boolean;
}): LabelPlan {
  const bandHeight = Math.max(Math.round(height * minimumCoverageRatio), 28);
  const usableHeight = hasDisclosure ? bandHeight * 0.55 : bandHeight * 0.7;
  const fontSize = Math.max(Math.round(Math.min(usableHeight, width / 12)), 12);

  return {
    bandHeight,
    fontSize,
    paddingX: Math.max(Math.round(width * 0.02), 8),
    disclosureFontSize: Math.max(Math.round(fontSize * 0.55), 10),
    coverageRatio: bandHeight / height,
  };
}

/**
 * Written guidance for media the browser cannot re-render here, such as video
 * and audio, where the label has timing requirements as well as placement.
 */
export function labelInstructions({
  sourceType,
  labelText,
  disclosure,
}: {
  sourceType: string;
  labelText: string;
  disclosure: string | null;
}) {
  const entity = disclosure?.trim()
    ? `Include the responsible entity, "${disclosure.trim()}", in the caption, metadata, or end credits.`
    : "Include the name of the entity responsible for generating the content in the caption, metadata, or end credits.";

  if (sourceType === "video") {
    return [
      `Overlay "${labelText}" at the top of the screen.`,
      "Keep the label covering at least 10% of the visible display area.",
      "Keep it legible for the full duration, and present within the first 10% of the duration at minimum.",
      entity,
    ];
  }

  if (sourceType === "audio") {
    return [
      `Add a spoken disclosure within the first 10% of the duration, for example: "The following message contains AI-generated voice content."`,
      "Add the same disclosure in writing in the accompanying caption or metadata.",
      entity,
    ];
  }

  return [
    `Place "${labelText}" as a clear, legible band covering at least 10% of the visible area.`,
    entity,
  ];
}
