import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ClipboardCheck,
  FilePlus2,
  FolderSearch,
} from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { RiskBadge, StatusBadge } from "@/components/badge";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import type { AnalysisReport, Creative, RiskLevel } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type AnalysisRow = {
  id: string;
  creative_id: string;
  risk_level: RiskLevel;
  risk_categories: string[];
  report: AnalysisReport;
  created_at: string;
};

export default async function DashboardPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const [creativesResult, analysisResult, mcmcResult, evidenceResult] =
    await Promise.all([
      context.supabase
        .from("creatives")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(6),
      context.supabase
        .from("analysis_results")
        .select("id, creative_id, risk_level, risk_categories, report, created_at")
        .order("created_at", { ascending: false })
        .limit(6),
      context.supabase.from("mcmc_items").select("id", { count: "exact" }),
      context.supabase.from("evidence_items").select("id", { count: "exact" }),
    ]);

  const creatives = (creativesResult.data ?? []) as Creative[];
  const analyses = (analysisResult.data ?? []) as AnalysisRow[];
  const highRiskCount = analyses.filter(
    (analysis) => analysis.risk_level === "high",
  ).length;

  return (
    <AppShell
      profile={context.profile}
      isPlatformAdmin={context.isPlatformAdmin}
      active="/dashboard"
      webMcpDashboard={{
        metrics: {
          creatives: creativesResult.count ?? creatives.length,
          highRiskReports: highRiskCount,
          mcmcItems: mcmcResult.count ?? 0,
          evidenceReports: evidenceResult.count ?? 0,
        },
        recentCreatives: creatives.slice(0, 6).map((creative) => ({
          title: creative.title ?? "Untitled creative",
          status: creative.status,
        })),
      }}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
              Compliance operations
            </p>
            <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
              Dashboard
            </h1>
          </div>
          <Link
            href="/creatives/new"
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            New creative
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Metric
            icon={FilePlus2}
            label="Creatives"
            value={creativesResult.count ?? creatives.length}
          />
          <Metric
            icon={AlertTriangle}
            label="High risk reports"
            value={highRiskCount}
          />
          <Metric
            icon={ClipboardCheck}
            label="MCMC items"
            value={mcmcResult.count ?? 0}
          />
          <Metric
            icon={FolderSearch}
            label="Evidence reports"
            value={evidenceResult.count ?? 0}
          />
        </div>

        <section className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
          <div className="rounded-lg border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 md:px-5 py-4">
              <h2 className="text-sm md:text-base font-semibold">Recent creatives</h2>
              <Link href="/creatives/new" className="text-sm font-medium text-accent">
                Add
              </Link>
            </div>
            <div className="divide-y divide-border">
              {creatives.length > 0 ? (
                creatives.map((creative) => (
                  <Link
                    key={creative.id}
                    href={`/creatives/${creative.id}/report`}
                    className="flex items-center justify-between gap-4 px-4 md:px-5 py-4 hover:bg-surface-strong"
                  >
                    <div>
                      <p className="font-medium">
                        {creative.title ?? "Untitled creative"}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {creative.source_type} · {formatDate(creative.created_at)}
                      </p>
                    </div>
                    <StatusBadge value={creative.status} />
                  </Link>
                ))
              ) : (
                <EmptyState text="No creatives have been reviewed yet." />
              )}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-4 md:px-5 py-4">
              <h2 className="text-sm md:text-base font-semibold">Latest AI-assisted reports</h2>
            </div>
            <div className="divide-y divide-border">
              {analyses.length > 0 ? (
                analyses.map((analysis) => (
                  <Link
                    key={analysis.id}
                    href={`/creatives/${analysis.creative_id}/report`}
                    className="flex items-center justify-between gap-4 px-4 md:px-5 py-4 hover:bg-surface-strong"
                  >
                    <div>
                      <p className="font-medium">
                        {analysis.report.final_recommendation}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatDate(analysis.created_at)}
                      </p>
                    </div>
                    <RiskBadge level={analysis.risk_level} />
                  </Link>
                ))
              ) : (
                <EmptyState text="Analysis reports will appear after creative submission." />
              )}
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-4 md:p-5">
          <div className="flex items-start gap-3">
            <Archive className="mt-0.5 h-5 w-5 text-accent" aria-hidden="true" />
            <div>
              <h2 className="font-semibold">Safety boundary</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                This desk stores AI-assisted risk detection and human review
                records. It must not be used for voter manipulation,
                caste/religion targeting, spam automation, deepfake generation,
                or claims of legal approval.
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 md:p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs md:text-sm text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-accent" aria-hidden={true} />
      </div>
      <p className="mt-3 text-2xl md:text-3xl font-semibold">{value}</p>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="px-4 md:px-5 py-8 text-sm text-muted-foreground">{text}</p>;
}
