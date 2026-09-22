import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Square } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { PrintButton } from "@/components/print-button";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import type { ComplaintPacket, PacketSection } from "@/lib/complaints/packet";
import { formatDate } from "@/lib/utils";
import { updateComplaintStatus } from "../actions";

export const dynamic = "force-dynamic";

type PacketRow = {
  id: string;
  reference_code: string;
  forensics_check_id: string | null;
  status: string;
  reference_number: string | null;
  notes: string | null;
  filed_at: string | null;
  created_at: string;
  packet: ComplaintPacket;
};

const statusOptions = [
  "draft",
  "ready",
  "filed",
  "acknowledged",
  "resolved",
  "rejected",
  "withdrawn",
];

export default async function ComplaintPacketPage({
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
    .from("complaint_packets")
    .select(
      "id, reference_code, forensics_check_id, status, reference_number, notes, filed_at, created_at, packet",
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) {
    notFound();
  }

  const row = data as PacketRow;
  const packet = row.packet;

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <article className="mx-auto max-w-4xl">
        <div className="no-print mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <Link
            href="/evidence/complaints"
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
                Complaint packet
              </p>
              <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
                {packet.reference_code}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Prepared {formatDate(row.created_at)}
                {row.filed_at ? ` · Filed ${formatDate(row.filed_at)}` : ""}
              </p>
            </div>
            <StatusBadge value={row.status} />
          </div>

          <p className="mt-6 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            {packet.standing_caveat}
          </p>
        </header>

        <div className="mt-6 grid gap-6">
          <Section section={packet.incident} />
          <Section section={packet.evidence} />
          <Section section={packet.assessment} />

          {packet.documents.map((document) => (
            <section
              key={document.type}
              className="rounded-lg border border-border bg-surface p-4 md:p-6"
            >
              <h2 className="text-base md:text-lg font-semibold">{document.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{document.purpose}</p>
              <p className="mt-3 rounded-md border border-border bg-surface-strong p-3 text-xs leading-6 text-muted-foreground">
                {document.caveat}
              </p>

              <div className="mt-5 grid gap-5">
                {document.sections.map((section) => (
                  <div key={section.heading}>
                    <h3 className="text-sm font-semibold">{section.heading}</h3>
                    <SectionBody section={section} />
                  </div>
                ))}
              </div>

              <div className="mt-8 grid gap-8 sm:grid-cols-2">
                <SignatureLine label="Signature" />
                <SignatureLine label="Date and place" />
              </div>
            </section>
          ))}

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Attachments</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
              {packet.attachments.map((attachment) => (
                <li key={attachment}>{attachment}</li>
              ))}
            </ul>
          </section>

          <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Before filing</h2>
            <ul className="mt-4 space-y-3">
              {packet.filing_checklist.map((item) => (
                <li key={item} className="flex gap-3">
                  <Square
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="text-sm">{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {row.forensics_check_id ? (
            <Link
              href="/evidence/forensics"
              className="no-print inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
            >
              Open the underlying assessment
            </Link>
          ) : null}

          <section className="no-print rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="text-base md:text-lg font-semibold">Filing status</h2>
            <form action={updateComplaintStatus} className="mt-4 grid gap-4 sm:grid-cols-2">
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
                <span className="text-sm font-medium">Reference number</span>
                <input
                  name="reference_number"
                  defaultValue={row.reference_number ?? ""}
                  placeholder="Given by the platform or authority"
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

function Section({ section }: { section: PacketSection }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
      <h2 className="text-base md:text-lg font-semibold">{section.heading}</h2>
      <SectionBody section={section} />
    </section>
  );
}

function SectionBody({ section }: { section: PacketSection }) {
  return (
    <>
      {section.rows && section.rows.length > 0 ? (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {section.rows.map((row) => (
            <div key={row.label}>
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {row.label}
              </dt>
              <dd className="mt-1 break-words text-sm">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {section.body?.map((paragraph) => (
        <p key={paragraph} className="mt-4 text-sm leading-7 text-muted-foreground">
          {paragraph}
        </p>
      ))}

      {section.items && section.items.length > 0 ? (
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          {section.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
    </>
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
