import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import type { ComparisonDescription } from "@/lib/ai/video-comparison";
import { requireUser } from "@/lib/auth";
import { storageBucket } from "@/lib/env";
import type { ComparisonResult, Relationship } from "@/lib/media/video-match";
import { formatDate } from "@/lib/utils";
import { ComparisonTimeline, relationshipLabels, relationshipTone } from "../comparison-ui";
import { ComparisonReview } from "./comparison-review";

export const dynamic = "force-dynamic";

type ComparisonRow = {
  id: string;
  original_title: string | null;
  suspect_title: string | null;
  original_file_path: string | null;
  suspect_file_path: string | null;
  original_content_hash: string | null;
  suspect_content_hash: string | null;
  forensics_check_id: string | null;
  relationship: Relationship;
  summary: string | null;
  result: ComparisonResult;
  ai_description: ComparisonDescription | null;
  model_name: string | null;
  algorithm_version: string | null;
  created_at: string;
};

export default async function ComparisonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const { data } = await context.supabase
    .from("video_comparisons")
    .select(
      "id, original_title, suspect_title, original_file_path, suspect_file_path, original_content_hash, suspect_content_hash, forensics_check_id, relationship, summary, result, ai_description, model_name, algorithm_version, created_at",
    )
    .eq("id", id)
    .maybeSingle<ComparisonRow>();

  if (!data) notFound();

  const comparison = data;
  const result = comparison.result;
  const description = comparison.ai_description;

  const sign = async (path: string | null) => {
    if (!path) return null;
    const { data: signed } = await context.supabase.storage
      .from(storageBucket)
      .createSignedUrl(path, 60 * 60);
    return signed?.signedUrl ?? null;
  };
  const [originalUrl, suspectUrl] = await Promise.all([
    sign(comparison.original_file_path),
    sign(comparison.suspect_file_path),
  ]);

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/evidence/compare"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All comparisons
        </Link>

        <header>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Video comparison
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            {comparison.suspect_title ?? "Copy"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            against {comparison.original_title ?? "original"} · {formatDate(comparison.created_at)}
          </p>
          <p className={`mt-4 text-lg font-semibold ${relationshipTone[comparison.relationship]}`}>
            {relationshipLabels[comparison.relationship]}
          </p>
          {comparison.summary ? (
            <p className="mt-2 text-sm leading-6">{comparison.summary}</p>
          ) : null}
          {comparison.forensics_check_id ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Found while running a{" "}
              <Link href="/evidence/forensics" className="underline">
                forensics check
              </Link>{" "}
              on the copy.
            </p>
          ) : null}
        </header>

        {result?.matched_segments ? (
          <section className="rounded-lg border border-border bg-surface p-4 md:p-5">
            <ComparisonTimeline
              originalDuration={result.original_duration}
              suspectDuration={result.suspect_duration}
              segments={result.matched_segments}
              findings={result.findings}
            />
          </section>
        ) : null}

        {description?.overview ? (
          <section className="rounded-lg border border-border bg-surface p-4 md:p-5">
            <h2 className="text-base font-semibold">What changed, described</h2>
            <p className="mt-2 text-sm leading-6">{description.overview}</p>
            {description.additional_observations.length > 0 ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {description.additional_observations.map((observation) => (
                  <li key={observation}>{observation}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-3 text-xs text-muted-foreground">
              Written by {comparison.model_name ?? "an AI model"} after watching both
              files. {description.confidence_note}
            </p>
          </section>
        ) : null}

        <section className="rounded-lg border border-border bg-surface p-4 md:p-5">
          <ComparisonReview
            originalUrl={originalUrl}
            suspectUrl={suspectUrl}
            findings={result?.findings ?? []}
            notes={description?.difference_notes ?? []}
          />
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 md:p-5 text-sm">
          <h2 className="text-base font-semibold">What this comparison cannot see</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {(result?.limitations ?? []).map((limitation) => (
              <li key={limitation}>{limitation}</li>
            ))}
          </ul>
          <p className="mt-4 text-muted-foreground">
            These are observations for a reviewer to verify, not a finding that
            the copy is misleading. Route to legal review before filing a
            complaint or making a public statement.
          </p>
          <dl className="mt-4 grid gap-1 break-all text-xs text-muted-foreground">
            <div>Original SHA-256 {comparison.original_content_hash ?? "not recorded"}</div>
            <div>Copy SHA-256 {comparison.suspect_content_hash ?? "not recorded"}</div>
            <div>Method {comparison.algorithm_version ?? "unknown"}</div>
          </dl>
        </section>
      </div>
    </AppShell>
  );
}
