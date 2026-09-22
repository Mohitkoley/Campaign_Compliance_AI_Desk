import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { SetupNotice } from "@/components/setup-notice";
import { languageName } from "@/lib/ai/languages";
import { requireUser } from "@/lib/auth";
import type { RiskLevel } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type BatchRow = {
  id: string;
  label: string;
  total_count: number;
  processed_count: number;
  failed_count: number;
  high_risk_count: number;
  status: string;
  error_summary: string | null;
  created_at: string;
};

type BatchCreativeRow = {
  id: string;
  title: string | null;
  source_type: string;
  detected_language: string | null;
  created_at: string;
  analysis_results:
    | Array<{ risk_level: RiskLevel; human_review_required: boolean; created_at: string }>
    | null;
};

export default async function BatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { id } = await params;
  const [batchResult, creativesResult] = await Promise.all([
    context.supabase
      .from("creative_batches")
      .select(
        "id, label, total_count, processed_count, failed_count, high_risk_count, status, error_summary, created_at",
      )
      .eq("id", id)
      .maybeSingle(),
    context.supabase
      .from("creatives")
      .select(
        "id, title, source_type, detected_language, created_at, analysis_results(risk_level, human_review_required, created_at)",
      )
      .eq("batch_id", id)
      .order("created_at", { ascending: true }),
  ]);

  if (!batchResult.data) {
    notFound();
  }

  const batch = batchResult.data as BatchRow;
  const creatives = (creativesResult.data ?? []) as BatchCreativeRow[];

  // Highest-risk creatives first: the point of a batch view is to find the
  // ones that must not be published.
  const riskOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const rows = creatives
    .map((creative) => {
      const latest = [...(creative.analysis_results ?? [])].sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      )[0];

      return { creative, analysis: latest ?? null };
    })
    .sort(
      (a, b) =>
        (riskOrder[a.analysis?.risk_level ?? "low"] ?? 3) -
        (riskOrder[b.analysis?.risk_level ?? "low"] ?? 3),
    );

  return (
    <AppShell
      profile={context.profile}
      isPlatformAdmin={context.isPlatformAdmin}
      active="/creatives/new"
    >
      <div className="mx-auto max-w-5xl">
        <Link
          href="/creatives/bulk"
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All batches
        </Link>

        <header className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
                {batch.label}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Submitted {formatDate(batch.created_at)}
              </p>
            </div>
            <StatusBadge value={batch.status} />
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <Stat label="Submitted" value={batch.total_count} />
            <Stat label="Analyzed" value={batch.processed_count} />
            <Stat label="High risk" value={batch.high_risk_count} />
            <Stat label="Failed" value={batch.failed_count} />
          </div>

          {batch.error_summary ? (
            <div className="mt-4 rounded-md border border-border bg-surface-strong p-4">
              <h2 className="text-sm font-semibold">Files that could not be analyzed</h2>
              <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                {batch.error_summary}
              </pre>
            </div>
          ) : null}
        </header>

        <section className="mt-6 rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">
              Results, highest risk first
            </h2>
          </div>
          <div className="divide-y divide-border">
            {rows.length > 0 ? (
              rows.map(({ creative, analysis }) => (
                <Link
                  key={creative.id}
                  href={`/creatives/${creative.id}/report`}
                  className="flex flex-col justify-between gap-3 px-4 md:px-5 py-4 hover:bg-surface-strong sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {creative.title ?? "Untitled creative"}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {creative.source_type}
                      {creative.detected_language
                        ? ` · ${languageName(creative.detected_language)}`
                        : ""}
                      {analysis?.human_review_required ? " · Human review required" : ""}
                    </p>
                  </div>
                  {analysis ? (
                    <RiskBadge level={analysis.risk_level} />
                  ) : (
                    <span className="text-sm text-muted-foreground">No report</span>
                  )}
                </Link>
              ))
            ) : (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                No creatives recorded for this batch.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border bg-background p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}
