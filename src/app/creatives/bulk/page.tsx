import Link from "next/link";
import { Layers } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { supportedLanguages } from "@/lib/ai/languages";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { createBulkBatch } from "./actions";
import { BulkFileField } from "./file-field";

export const dynamic = "force-dynamic";

type BatchRow = {
  id: string;
  label: string;
  total_count: number;
  processed_count: number;
  failed_count: number;
  high_risk_count: number;
  status: string;
  created_at: string;
};

export default async function BulkUploadPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { data } = await context.supabase
    .from("creative_batches")
    .select(
      "id, label, total_count, processed_count, failed_count, high_risk_count, status, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(30);

  const batches = (data ?? []) as BatchRow[];

  return (
    <AppShell
      profile={context.profile}
      isPlatformAdmin={context.isPlatformAdmin}
      active="/creatives/new"
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,460px)_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Bulk upload
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Check a week of creatives at once
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Select a set of posters, reels, or clips. Each one is analyzed,
            audited, and vaulted exactly as a single upload would be, and the
            batch tells you which ones need attention.
          </p>

          <form
            action={createBulkBatch}
            className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
          >
            <div className="space-y-4">
              <label className="block">
                <span className="text-sm font-medium">Batch label</span>
                <input
                  name="label"
                  placeholder="Week 3 district creatives"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Shared description</span>
                <input
                  name="description"
                  placeholder="Applied to every creative in this batch"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Language</span>
                <select
                  name="language"
                  defaultValue=""
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="">Detect automatically</option>
                  {supportedLanguages.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.code === "other"
                        ? language.name
                        : `${language.name} / ${language.nativeName}`}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <BulkFileField />

            <p className="mt-4 text-xs text-muted-foreground">
              Files are analyzed one after another so the batch does not trip
              provider rate limits. A large batch takes a few minutes; leave the
              tab open until it finishes.
            </p>

            <SubmitButton
              pendingLabel="Analyzing batch..."
              className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Analyze batch
            </SubmitButton>
          </form>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Batches</h2>
            <Link
              href="/creatives/new"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Single upload
            </Link>
          </div>
          <div className="divide-y divide-border">
            {batches.length > 0 ? (
              batches.map((batch) => (
                <Link
                  key={batch.id}
                  href={`/creatives/bulk/${batch.id}`}
                  className="flex flex-col justify-between gap-3 px-4 md:px-5 py-4 hover:bg-surface-strong sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <Layers className="h-4 w-4 text-accent" aria-hidden="true" />
                      {batch.label}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {batch.processed_count}/{batch.total_count} analyzed ·{" "}
                      {batch.high_risk_count} high risk ·{" "}
                      {batch.failed_count} failed · {formatDate(batch.created_at)}
                    </p>
                  </div>
                  <StatusBadge value={batch.status} />
                </Link>
              ))
            ) : (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                No batches yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
