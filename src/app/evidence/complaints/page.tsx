import Link from "next/link";
import { FileWarning } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { complaintTypeLabels, type ComplaintType } from "@/lib/complaints/packet";
import { formatDate, titleCase } from "@/lib/utils";
import { createComplaintPacket } from "./actions";

export const dynamic = "force-dynamic";

type PacketRow = {
  id: string;
  reference_code: string;
  subject_name: string | null;
  platform: string | null;
  complaint_types: string[];
  status: string;
  reference_number: string | null;
  created_at: string;
};

type CheckOption = {
  id: string;
  subject_name: string | null;
  media_type: string | null;
  manipulation_indication: string | null;
  impersonation_indication: string | null;
  created_at: string;
  evidence_items: { title: string | null } | { title: string | null }[] | null;
};

/** Only assessments that recorded something can support a complaint. */
const actionableIndications = ["weak_indication", "possible_indication", "strong_indication"];

export default async function ComplaintsPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const [packetsResult, checksResult] = await Promise.all([
    context.supabase
      .from("complaint_packets")
      .select(
        "id, reference_code, subject_name, platform, complaint_types, status, reference_number, created_at",
      )
      .order("created_at", { ascending: false }),
    context.supabase
      .from("media_forensics_checks")
      .select(
        "id, subject_name, media_type, manipulation_indication, impersonation_indication, created_at, evidence_items(title)",
      )
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const packets = (packetsResult.data ?? []) as PacketRow[];
  const checks = ((checksResult.data ?? []) as CheckOption[]).filter(
    (check) =>
      actionableIndications.includes(check.manipulation_indication ?? "") ||
      ["possible_indication", "strong_indication"].includes(
        check.impersonation_indication ?? "",
      ),
  );

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,480px)_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Complaint packet
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Prepare a filing
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Assembles the incident facts, the preserved evidence and its hash,
            and the assessment into documents a person reviews, signs and files.
          </p>

          <div className="mt-4 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            No official form is reproduced here. Authority and platform formats
            change, so this produces a structured fact pack and clearly-labelled
            drafts to transfer into whatever the current form requires. Nothing
            is submitted automatically, and no document asserts a finding of
            fact.
          </div>

          {checks.length === 0 ? (
            <div className="mt-6 rounded-lg border border-border bg-surface p-5 text-sm text-muted-foreground">
              No assessment has recorded an indication of manipulation or
              impersonation yet. Run a check on the suspected media first — a
              complaint with no stated basis is worse than none.
              <Link
                href="/evidence/forensics"
                className="mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
              >
                Go to media forensics
              </Link>
            </div>
          ) : (
            <form
              action={createComplaintPacket}
              className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
            >
              <div className="space-y-4">
                <Field label="Based on assessment" required>
                  <select
                    required
                    name="forensics_check_id"
                    className="w-full rounded-md border border-border bg-background px-3 py-2"
                  >
                    {checks.map((check) => {
                      const evidence = Array.isArray(check.evidence_items)
                        ? check.evidence_items[0]
                        : check.evidence_items;

                      return (
                        <option key={check.id} value={check.id}>
                          {evidence?.title ?? "Untitled"} ·{" "}
                          {titleCase(check.manipulation_indication ?? "inconclusive")} ·{" "}
                          {formatDate(check.created_at)}
                        </option>
                      );
                    })}
                  </select>
                </Field>

                <fieldset>
                  <legend className="text-sm font-medium">Documents to prepare</legend>
                  <div className="mt-2 space-y-2">
                    {(Object.keys(complaintTypeLabels) as ComplaintType[]).map((type) => (
                      <label key={type} className="flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          name="complaint_types"
                          value={type}
                          className="mt-1 h-4 w-4"
                        />
                        <span>{complaintTypeLabels[type]}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Complainant name">
                    <TextInput name="complainant_name" />
                  </Field>
                  <Field label="Designation">
                    <TextInput name="complainant_designation" placeholder="Election agent" />
                  </Field>
                  <Field label="Phone">
                    <TextInput name="complainant_phone" />
                  </Field>
                  <Field label="Email">
                    <TextInput name="complainant_email" type="email" />
                  </Field>
                </div>

                <Field label="Address">
                  <TextInput name="complainant_address" />
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Person depicted">
                    <TextInput name="subject_name" />
                  </Field>
                  <Field label="Party">
                    <TextInput name="party_name" />
                  </Field>
                  <Field label="Constituency">
                    <TextInput name="constituency" />
                  </Field>
                  <Field label="Platform">
                    <TextInput name="platform" placeholder="Facebook, X, YouTube" />
                  </Field>
                </div>

                <Field label="Content URL">
                  <TextInput name="content_url" type="url" />
                </Field>
                <Field label="Posting account">
                  <TextInput name="posting_handle" placeholder="@handle" />
                </Field>
                <Field label="When it was observed">
                  <TextInput name="observed_at" type="datetime-local" />
                </Field>
                <Field label="Circulation noted">
                  <TextInput
                    name="reach_note"
                    placeholder="Seen in 12 district WhatsApp groups"
                  />
                </Field>
              </div>

              <SubmitButton
                pendingLabel="Preparing..."
                className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
              >
                Prepare packet
              </SubmitButton>
            </form>
          )}
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Packets</h2>
            <Link
              href="/evidence/forensics"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Assessments
            </Link>
          </div>
          <div className="divide-y divide-border">
            {packets.length > 0 ? (
              packets.map((packet) => (
                <Link
                  key={packet.id}
                  href={`/evidence/complaints/${packet.id}`}
                  className="flex flex-col justify-between gap-3 px-4 md:px-5 py-4 hover:bg-surface-strong sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <FileWarning className="h-4 w-4 text-accent" aria-hidden="true" />
                      {packet.reference_code}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {packet.subject_name ?? "Subject not stated"}
                      {packet.platform ? ` · ${packet.platform}` : ""} ·{" "}
                      {formatDate(packet.created_at)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {packet.complaint_types
                        .map((type) => complaintTypeLabels[type as ComplaintType] ?? type)
                        .join(" · ")}
                    </p>
                    {packet.reference_number ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Reference {packet.reference_number}
                      </p>
                    ) : null}
                  </div>
                  <StatusBadge value={packet.status} />
                </Link>
              ))
            ) : (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                No packets prepared yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">
        {label}
        {required ? " *" : ""}
      </span>
      <span className="mt-2 block">{children}</span>
    </label>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full rounded-md border border-border bg-background px-3 py-2"
    />
  );
}
