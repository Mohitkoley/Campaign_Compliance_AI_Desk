import type { Finding, MatchedSegment, Relationship } from "@/lib/media/video-match";

export const relationshipLabels: Record<Relationship, string> = {
  identical_file: "Identical file",
  no_content_changes_detected: "No content changes detected",
  modified_copy: "Modified copy",
  partial_reuse: "Partial reuse",
  no_match_found: "No match found",
  inconclusive: "Inconclusive",
};

export const relationshipTone: Record<Relationship, string> = {
  identical_file: "text-muted-foreground",
  no_content_changes_detected: "text-muted-foreground",
  modified_copy: "text-danger",
  partial_reuse: "text-warning",
  no_match_found: "text-muted-foreground",
  inconclusive: "text-muted-foreground",
};

export const findingLabels: Record<Finding["kind"], string> = {
  removed_from_middle: "Passage removed",
  trimmed_start: "Trimmed at start",
  trimmed_end: "Trimmed at end",
  inserted_footage: "Footage inserted",
  reordered: "Reordered",
  repeated: "Repeated",
  speed_changed: "Speed changed",
  visual_change: "Picture altered",
  frame_wide_change: "Whole-frame change",
  audio_changed: "Audio differs",
  audio_muted: "Audio muted",
  audio_added: "Audio added",
};

export const severityTone: Record<Finding["severity"], string> = {
  high: "text-danger",
  medium: "text-warning",
  low: "text-muted-foreground",
};

function percent(value: number, total: number) {
  return total > 0 ? `${Math.min(Math.max((value / total) * 100, 0), 100)}%` : "0%";
}

/**
 * Two bars, original above copy, showing which stretches line up. Matched
 * footage is shaded; removed passages are marked on the original and
 * inserted footage on the copy.
 */
export function ComparisonTimeline({
  originalDuration,
  suspectDuration,
  segments,
  findings,
}: {
  originalDuration: number;
  suspectDuration: number;
  segments: MatchedSegment[];
  findings: Finding[];
}) {
  const removed = findings.filter(
    (finding) =>
      finding.original &&
      !finding.suspect &&
      (finding.kind === "removed_from_middle" ||
        finding.kind === "trimmed_start" ||
        finding.kind === "trimmed_end"),
  );
  const inserted = findings.filter((finding) => finding.kind === "inserted_footage");
  const changed = findings.filter(
    (finding) =>
      finding.suspect &&
      (finding.kind === "visual_change" ||
        finding.kind === "audio_changed" ||
        finding.kind === "audio_muted" ||
        finding.kind === "audio_added"),
  );

  return (
    <div className="space-y-3" aria-hidden="true">
      <div>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Original</span>
          <span>{Math.round(originalDuration)}s</span>
        </div>
        <div className="relative mt-1 h-5 overflow-hidden rounded bg-surface-strong">
          {segments.map((segment, index) => (
            <span
              key={`o-${index}`}
              className="absolute inset-y-0 bg-accent/60"
              style={{
                left: percent(segment.original.start, originalDuration),
                width: percent(segment.original.end - segment.original.start, originalDuration),
              }}
            />
          ))}
          {removed.map((finding, index) => (
            <span
              key={`r-${index}`}
              className="absolute inset-y-0 bg-danger/70"
              style={{
                left: percent(finding.original!.start, originalDuration),
                width: percent(finding.original!.end - finding.original!.start, originalDuration),
              }}
            />
          ))}
        </div>
      </div>
      <div>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Copy</span>
          <span>{Math.round(suspectDuration)}s</span>
        </div>
        <div className="relative mt-1 h-5 overflow-hidden rounded bg-surface-strong">
          {segments.map((segment, index) => (
            <span
              key={`s-${index}`}
              className="absolute inset-y-0 bg-accent/60"
              style={{
                left: percent(segment.suspect.start, suspectDuration),
                width: percent(segment.suspect.end - segment.suspect.start, suspectDuration),
              }}
            />
          ))}
          {inserted.map((finding, index) => (
            <span
              key={`i-${index}`}
              className="absolute inset-y-0 bg-danger/70"
              style={{
                left: percent(finding.suspect!.start, suspectDuration),
                width: percent(finding.suspect!.end - finding.suspect!.start, suspectDuration),
              }}
            />
          ))}
          {changed.map((finding, index) => (
            <span
              key={`c-${index}`}
              className="absolute bottom-0 h-1.5 bg-warning"
              style={{
                left: percent(finding.suspect!.start, suspectDuration),
                width: percent(finding.suspect!.end - finding.suspect!.start, suspectDuration),
              }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-accent/60" /> Matched footage
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-danger/70" /> Removed or inserted
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-warning" /> Picture or audio altered
        </span>
      </div>
    </div>
  );
}
