import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Square } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { PrintButton } from "@/components/print-button";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import type { McmcPacket } from "@/lib/mcmc/packet";
import { formatDate } from "@/lib/utils";
import { updatePacketStatus } from "../actions";

export const dynamic = "force-dynamic";

type PacketRow = {
  id: string;
  reference_code: string;
  creative_id: string | null;
  status: string;
  certificate_number: string | null;
  notes: string | null;
  submitted_at: string | null;
  created_at: string;
  packet: McmcPacket;
};

const statusOptions = [
  "draft",
  "ready",
  "submitted",
  "certified",
  "rejected",
  "withdrawn",
];

export default async function McmcPacketPage({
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
    .from("mcmc_packets")
    .select(
      "id, reference_code, creative_id, status, certificate_number, notes, submitted_at, created_at, packet",
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const row = data as PacketRow;
  const packet = row.packet;

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/mcmc">
      <article className="mx-auto max-w-4xl">
        <div className="no-print mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <Link
            href="/mcmc/packets"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All packets
          </Link>
          <PrintButton />
        </div>

        <header className="rounded-lg border border-border bg-surface p-4 md:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
                MCMC pre-certification application
              </p>
              <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
                {packet.reference_code}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Submit to {packet.submit_to} · Prepared {formatDate(row.created_at)}
                {row.submitted_at ? ` · Submitted ${formatDate(row.submitted_at)}` : ""}
              </p>
            </div>
            <StatusBadge value={row.status} />
          </div>

          <p className="mt-6 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            {packet.jurisdiction_note}
          </p>
          <p className="mt-3 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            {packet.compliance_summary.note}
          </p>
        </header>

        <div className="mt-6 grid gap-6">
          {packet.sections.map((section) => (
            <section
              key={section.heading}
              className="rounded-lg border border-border bg-surface p-4 md:p-6"
            >
              <h2 className="text-base md:text-lg font-semibold">{section.heading}</h2>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                {section.rows.map((row) => (
                  <div key={row.label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {row.label}
                    </dt>
                    <dd className="mt-1 text-sm">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">
              Advertisement script ({packet.script.language})
            </h2>
            <p className="mt-4 whitespace-pre-wrap rounded-md border border-border bg-background p-4 text-sm leading-7">
              {packet.script.original_text}
            </p>
            {packet.script.english_gloss ? (
              <>
                <h3 className="mt-5 text-sm font-semibold">English translation</h3>
                <p className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-background p-4 text-sm leading-7">
                  {packet.script.english_gloss}
                </p>
              </>
            ) : null}
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Preparation checklist</h2>
            <ul className="mt-4 space-y-3">
              {packet.checklist.map((item) => (
                <li key={item.label} className="flex gap-3">
                  <Square
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Attachments</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {packet.attachments.map((attachment) => (
                <li key={attachment}>{attachment}</li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Declarations</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-muted-foreground">
              {packet.declarations.map((declaration) => (
                <li key={declaration}>{declaration}</li>
              ))}
            </ol>
            <div className="mt-8 grid gap-8 sm:grid-cols-2">
              <SignatureLine label="Signature of applicant" />
              <SignatureLine label="Date and place" />
            </div>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Compliance summary</h2>
            <p className="mt-3 text-sm text-muted-foreground">
              Risk level: {packet.compliance_summary.risk_level ?? "No linked report"} ·{" "}
              {packet.compliance_summary.open_issues} issue(s) recorded ·{" "}
              {packet.compliance_summary.human_review_required
                ? "Human review required"
                : "Human review recorded as not required"}
            </p>
            {row.creative_id ? (
              <Link
                href={`/creatives/${row.creative_id}/report`}
                className="no-print mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
              >
                Open the compliance report
              </Link>
            ) : null}
          </section>

          <section className="no-print rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Submission status</h2>
            <form action={updatePacketStatus} className="mt-4 grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="id" value={row.id} />
              <label className="block">
                <span className="text-sm font-medium">Status</span>
                <select
                  name="status"
                  defaultValue={row.status}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">Certificate number</span>
                <input
                  name="certificate_number"
                  defaultValue={row.certificate_number ?? ""}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium">Notes</span>
                <textarea
                  name="notes"
                  rows={3}
                  defaultValue={row.notes ?? ""}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <div className="sm:col-span-2">
                <SubmitButton
                  pendingLabel="Saving..."
                  className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
                >
                  Save status
                </SubmitButton>
              </div>
            </form>
          </section>
        </div>
      </article>
    </AppShell>
  );
}

function SignatureLine({ label }: { label: string }) {
  return (
    <div>
      <div className="h-12 border-b border-border" />
      <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
    </div>
  );
}
