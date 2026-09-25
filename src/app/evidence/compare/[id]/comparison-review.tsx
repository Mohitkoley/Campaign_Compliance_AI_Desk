"use client";

import { useRef } from "react";
import { Play } from "lucide-react";

import type { DifferenceNote } from "@/lib/ai/video-comparison";
import { formatRange, type Finding } from "@/lib/media/video-match";
import { findingLabels, severityTone } from "../comparison-ui";

/**
 * Side-by-side players with the findings list. "Show" seeks both players to
 * the same moment so a reviewer can check each difference with their own
 * eyes rather than take the comparison's word for it.
 */
export function ComparisonReview({
  originalUrl,
  suspectUrl,
  findings,
  notes,
}: {
  originalUrl: string | null;
  suspectUrl: string | null;
  findings: Finding[];
  notes: DifferenceNote[];
}) {
  const originalRef = useRef<HTMLVideoElement>(null);
  const suspectRef = useRef<HTMLVideoElement>(null);

  function show(finding: Finding) {
    const lead = 1;
    const players: [HTMLVideoElement | null, number | undefined][] = [
      [originalRef.current, finding.original?.start],
      [suspectRef.current, finding.suspect?.start],
    ];
    for (const [player, at] of players) {
      if (!player) continue;
      player.pause();
      if (at !== undefined) player.currentTime = Math.max(0, at - lead);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Player label="Original" url={originalUrl} ref={originalRef} />
        <Player label="Copy" url={suspectUrl} ref={suspectRef} />
      </div>

      <div>
        <h2 className="text-base font-semibold">Differences</h2>
        {findings.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No differences were found inside the footage that traced to the
            original.
          </p>
        ) : (
          <ol className="mt-3 divide-y divide-border border-y border-border">
            {findings.map((finding, index) => {
              const note = notes.find((entry) => entry.finding_index === index);
              const seekable = Boolean(finding.original || finding.suspect);

              return (
                <li key={index} className="py-4">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        <span className={severityTone[finding.severity]}>
                          {findingLabels[finding.kind]}
                        </span>
                        {finding.regions?.length ? (
                          <span className="text-muted-foreground">
                            {" "}
                            · {finding.regions.join(", ")}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {finding.original ? `Original ${formatRange(finding.original)}` : null}
                        {finding.original && finding.suspect ? " · " : null}
                        {finding.suspect ? `Copy ${formatRange(finding.suspect)}` : null}
                        {!finding.original && !finding.suspect ? "Whole file" : null}
                      </p>
                    </div>
                    {seekable && (originalUrl || suspectUrl) ? (
                      <button
                        type="button"
                        onClick={() => show(finding)}
                        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-surface-strong"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        Show in both
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{finding.description}</p>

                  {note && (note.in_original || note.in_copy || note.note) ? (
                    <dl className="mt-3 grid gap-2 rounded-md border border-border bg-background p-3 text-sm">
                      {note.in_original ? (
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            In the original
                          </dt>
                          <dd className="mt-0.5">{note.in_original}</dd>
                        </div>
                      ) : null}
                      {note.in_copy ? (
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            In the copy
                          </dt>
                          <dd className="mt-0.5">{note.in_copy}</dd>
                        </div>
                      ) : null}
                      {note.note ? (
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Check
                          </dt>
                          <dd className="mt-0.5 text-muted-foreground">{note.note}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function Player({
  label,
  url,
  ref,
}: {
  label: string;
  url: string | null;
  ref: React.RefObject<HTMLVideoElement | null>;
}) {
  return (
    <figure className="min-w-0">
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </figcaption>
      {url ? (
        <video
          ref={ref}
          src={url}
          controls
          preload="metadata"
          className="mt-2 aspect-video w-full rounded-md border border-border bg-black"
        />
      ) : (
        <p className="mt-2 flex aspect-video items-center justify-center rounded-md border border-border bg-surface-strong text-sm text-muted-foreground">
          File no longer available
        </p>
      )}
    </figure>
  );
}
