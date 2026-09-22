import { AppShell } from "@/components/app-shell";
import { PrintButton } from "@/components/print-button";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatBytes } from "@/lib/usage/meter";
import { buildWeeklyDigest, formatMinutes, saveWeeklyDigest } from "@/lib/reports/weekly";
import { formatDuration } from "@/lib/telemetry/timing";
import { titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const digest = await buildWeeklyDigest({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
  });

  // Persist so the emailed digest and the viewed digest are the same record.
  await saveWeeklyDigest({
    supabase: context.supabase,
    organizationId: context.profile.organization_id,
    digest,
  }).catch(() => undefined);

  const { metrics } = digest;

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/reports">
      <article className="mx-auto max-w-5xl">
        <div className="no-print mb-6 flex justify-end">
          <PrintButton />
        </div>

        <header>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Weekly summary
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Compliance desk, {digest.period_start} to {digest.period_end}
          </h1>
          <p className="mt-3 max-w-2xl text-sm md:text-base text-muted-foreground">
            {digest.summary}
          </p>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Creatives checked" value={metrics.total_creatives} />
          <Stat label="High risk" value={metrics.high_risk} emphasis />
          <Stat label="Stopped before publish" value={metrics.stopped_before_publish} />
          <Stat
            label="Median turnaround"
            value={
              metrics.median_turnaround_minutes !== null
                ? formatMinutes(metrics.median_turnaround_minutes)
                : "No decisions"
            }
          />
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">Assessment turnaround</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            How long the desk took to assess a submission. Write an SLA against
            the 95th percentile with headroom, never the median — half of
            everything is slower than the median by definition.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <Stat label="Assessments" value={metrics.assessment_timing.count} />
            <Stat
              label="Median"
              value={formatDuration(metrics.assessment_timing.median_ms)}
            />
            <Stat
              label="95th percentile"
              value={formatDuration(metrics.assessment_timing.p95_ms)}
            />
            <Stat
              label="Failed"
              value={`${Math.round(metrics.assessment_timing.failure_rate * 100)}%`}
              emphasis={metrics.assessment_timing.failure_rate > 0}
            />
          </div>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">
            Metered usage · {digest.usage.billing_period}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Recorded for costing. No limit is enforced against these counts.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <Stat label="Creatives" value={digest.usage.creatives_analyzed} />
            <Stat label="Forensics checks" value={digest.usage.forensics_checks} />
            <Stat label="Packets" value={digest.usage.packets_generated} />
            <Stat label="Storage" value={formatBytes(digest.usage.storage_bytes)} />
          </div>
        </section>

        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Human review flagged" value={metrics.human_review_required} />
          <Stat label="AI label flagged" value={metrics.ai_label_flagged} />
          <Stat label="MCMC flagged" value={metrics.mcmc_flagged} />
          <Stat label="Reviewer corrections" value={metrics.reviewer_overrides} />
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-base md:text-lg font-semibold">This week</h2>
          <ul className="mt-4 space-y-2 text-sm leading-6">
            {digest.highlights.map((highlight) => (
              <li key={highlight}>{highlight}</li>
            ))}
          </ul>
        </section>

        <section className="mt-6 grid gap-6 md:grid-cols-3">
          <Breakdown
            title="By intake channel"
            entries={Object.entries(metrics.by_channel).map(([key, count]) => [
              titleCase(key),
              count,
            ])}
          />
          <Breakdown
            title="By language"
            entries={Object.entries(metrics.by_language).map(([key, count]) => [key, count])}
          />
          <Breakdown
            title="Most frequent flags"
            entries={metrics.top_categories.map((entry) => [
              titleCase(entry.category),
              entry.count,
            ])}
          />
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
          These counts describe AI-assisted risk detection and the review
          decisions recorded against it. They are not a statement that published
          content was compliant, and they are not legal advice.
        </section>
      </article>
    </AppShell>
  );
}

function Stat({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: number | string;
  emphasis?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 md:p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${emphasis ? "text-danger" : ""}`}>{value}</p>
    </div>
  );
}

function Breakdown({
  title,
  entries,
}: {
  title: string;
  entries: Array<[string, number]>;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 md:p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {entries.length > 0 ? (
        <dl className="mt-3 space-y-2 text-sm">
          {entries.map(([label, count]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="min-w-0 truncate text-muted-foreground">{label}</dt>
              <dd className="font-medium">{count}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Nothing recorded.</p>
      )}
    </div>
  );
}
