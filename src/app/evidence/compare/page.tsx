import Link from "next/link";
import { GitCompareArrows, Search } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { FileUploadField, SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import type { Finding, Relationship } from "@/lib/media/video-match";
import { formatDate } from "@/lib/utils";
import { compareVideos } from "./actions";
import { findingLabels, relationshipLabels, relationshipTone } from "./comparison-ui";

export const dynamic = "force-dynamic";
// Decoding two videos and asking Gemini to watch both takes well over the
// default function timeout.
export const maxDuration = 300;

type ComparisonRow = {
  id: string;
  original_title: string | null;
  suspect_title: string | null;
  trigger: "pair" | "search" | "forensics_check";
  search_id: string | null;
  relationship: Relationship;
  summary: string | null;
  suspect_coverage: number | null;
  findings: Finding[];
  created_at: string;
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; scanned?: string; found?: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const params = await searchParams;

  const { data } = await context.supabase
    .from("video_comparisons")
    .select(
      "id, original_title, suspect_title, trigger, search_id, relationship, summary, suspect_coverage, findings, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(50);

  const comparisons = (data ?? []) as ComparisonRow[];
  const searchResults = params.search
    ? comparisons.filter((comparison) => comparison.search_id === params.search)
    : [];

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,440px)_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Video comparison
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Compare a copy with the original
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Upload your original footage. Attach the circulating copy to compare
            the two directly, or leave it out to search every video already
            preserved on this desk for modified copies of the original.
          </p>

          <div className="mt-4 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            This shows where the copy departs from the original: passages cut,
            footage inserted or reordered, picture or audio altered. It does not
            decide whether an edit is misleading, and finding no changes does
            not prove a copy is unaltered. A reviewer should check each
            difference against both files.
          </div>

          <form
            action={compareVideos}
            className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
          >
            <div className="space-y-4">
              <label className="block">
                <span className="text-sm font-medium">Title *</span>
                <input
                  required
                  name="title"
                  placeholder="Rally speech, 12 September"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>

              <FileUploadField
                name="original"
                label="Original video *"
                accept="video/*"
                helpText="The unedited footage your campaign holds."
              />

              <FileUploadField
                name="copy"
                label="Circulating copy (optional)"
                accept="video/*"
                helpText="Leave empty to search all preserved videos instead."
              />

              <label className="block">
                <span className="text-sm font-medium">Where the copy was seen</span>
                <input
                  name="source_url"
                  type="url"
                  placeholder="https://..."
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">When the copy was seen</span>
                <input
                  name="observed_at"
                  type="datetime-local"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Notes</span>
                <textarea
                  name="notes"
                  rows={3}
                  placeholder="Where the copy is spreading and who reported it."
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              Both files together must be under 60MB. Up to the first 10 minutes
              of each video is compared.
            </p>

            <SubmitButton
              pendingLabel="Comparing..."
              className="mt-4 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Compare and preserve evidence
            </SubmitButton>
          </form>
        </section>

        <section className="space-y-6">
          {params.search ? (
            <div className="rounded-lg border border-border bg-surface p-4 md:p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Search className="h-4 w-4 text-accent" aria-hidden="true" />
                Search results
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {Number(params.found) > 0
                  ? `Found ${params.found} preserved video${Number(params.found) === 1 ? "" : "s"} sharing footage with the original, out of ${params.scanned ?? 0} checked.`
                  : `None of the ${params.scanned ?? 0} preserved videos share footage with the original. Copies that were cropped, reframed, or mirrored may not be found; compare them directly by attaching the copy.`}
              </p>
              {searchResults.length > 0 ? (
                <ul className="mt-4 divide-y divide-border border-t border-border">
                  {searchResults.map((comparison) => (
                    <ComparisonListItem key={comparison.id} comparison={comparison} />
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div className="rounded-lg border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 md:px-5 py-4">
              <h2 className="text-sm md:text-base font-semibold">Comparisons</h2>
              <Link
                href="/evidence/forensics"
                className="text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Media forensics
              </Link>
            </div>
            {comparisons.length > 0 ? (
              <ul className="divide-y divide-border px-4 md:px-5">
                {comparisons.map((comparison) => (
                  <ComparisonListItem key={comparison.id} comparison={comparison} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                No comparisons recorded yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

const triggerLabels: Record<ComparisonRow["trigger"], string> = {
  pair: "Direct comparison",
  search: "Found by search",
  forensics_check: "Traced from forensics check",
};

function ComparisonListItem({ comparison }: { comparison: ComparisonRow }) {
  const kinds = [...new Set((comparison.findings ?? []).map((finding) => finding.kind))];

  return (
    <li className="py-4">
      <Link href={`/evidence/compare/${comparison.id}`} className="group block">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 font-medium group-hover:underline">
              <GitCompareArrows className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">{comparison.suspect_title ?? "Copy"}</span>
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              against {comparison.original_title ?? "original"} ·{" "}
              {triggerLabels[comparison.trigger]} · {formatDate(comparison.created_at)}
            </p>
          </div>
          <span className={`shrink-0 text-sm font-medium ${relationshipTone[comparison.relationship]}`}>
            {relationshipLabels[comparison.relationship]}
            {comparison.suspect_coverage !== null && comparison.relationship !== "no_match_found"
              ? ` · ${Math.round(Number(comparison.suspect_coverage) * 100)}% traced`
              : ""}
          </span>
        </div>
        {kinds.length > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {kinds.map((kind) => findingLabels[kind]).join(" · ")}
          </p>
        ) : null}
      </Link>
    </li>
  );
}
