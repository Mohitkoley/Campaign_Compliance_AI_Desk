import Link from "next/link";
import { FileCheck2 } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { supportedLanguages } from "@/lib/ai/languages";
import { requireUser } from "@/lib/auth";
import { formatDate, formatMoney } from "@/lib/utils";
import { createMcmcPacket } from "./actions";

export const dynamic = "force-dynamic";

type PacketRow = {
  id: string;
  reference_code: string;
  candidate_name: string | null;
  party_name: string | null;
  constituency: string | null;
  status: string;
  total_cost: number | null;
  certificate_number: string | null;
  created_at: string;
};

type CreativeOption = {
  id: string;
  title: string | null;
  source_type: string;
  created_at: string;
};

type McmcItemOption = {
  id: string;
  title: string;
};

export default async function McmcPacketsPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const [packetsResult, creativesResult, itemsResult] = await Promise.all([
    context.supabase
      .from("mcmc_packets")
      .select(
        "id, reference_code, candidate_name, party_name, constituency, status, total_cost, certificate_number, created_at",
      )
      .order("created_at", { ascending: false }),
    context.supabase
      .from("creatives")
      .select("id, title, source_type, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    context.supabase
      .from("mcmc_items")
      .select("id, title")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const packets = (packetsResult.data ?? []) as PacketRow[];
  const creatives = (creativesResult.data ?? []) as CreativeOption[];
  const items = (itemsResult.data ?? []) as McmcItemOption[];

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/mcmc">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,480px)_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            MCMC submission packet
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Prepare an application
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Assembles the application the committee expects: applicant details,
            the script in the publication language, the telecast plan, the
            expenditure statement, and a preparation checklist. A person still
            submits it, and only the committee can certify.
          </p>

          <form
            action={createMcmcPacket}
            className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
          >
            <div className="space-y-4">
              <Field label="Source creative">
                <select
                  name="creative_id"
                  defaultValue=""
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="">No linked creative</option>
                  {creatives.map((creative) => (
                    <option key={creative.id} value={creative.id}>
                      {creative.title ?? "Untitled"} ({creative.source_type})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-muted-foreground">
                  The extracted script, transcript, and risk report are pulled in
                  automatically.
                </p>
              </Field>

              <Field label="Linked checklist item">
                <select
                  name="mcmc_item_id"
                  defaultValue=""
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="">Not linked</option>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Applicant type">
                <select
                  name="applicant_type"
                  defaultValue="candidate"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="candidate">Contesting candidate (District MCMC)</option>
                  <option value="party">Registered party (State MCMC)</option>
                </select>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Applicant name">
                  <TextInput name="applicant_name" placeholder="Name of applicant" />
                </Field>
                <Field label="Designation">
                  <TextInput name="applicant_designation" placeholder="Election agent" />
                </Field>
                <Field label="Phone">
                  <TextInput name="applicant_phone" />
                </Field>
                <Field label="Email">
                  <TextInput name="applicant_email" type="email" />
                </Field>
              </div>

              <Field label="Address">
                <TextInput name="applicant_address" />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Candidate">
                  <TextInput name="candidate_name" />
                </Field>
                <Field label="Party">
                  <TextInput name="party_name" />
                </Field>
                <Field label="Constituency">
                  <TextInput name="constituency" />
                </Field>
                <Field label="Election">
                  <TextInput name="election_name" placeholder="General election 2029" />
                </Field>
              </div>

              <Field label="Channels / platforms">
                <TextInput
                  name="broadcast_channels"
                  placeholder="Regional TV, YouTube, Meta ads"
                />
              </Field>
              <Field label="Proposed telecast dates">
                <TextInput name="proposed_telecast_dates" placeholder="12-18 April" />
              </Field>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Duration (seconds)">
                  <TextInput name="duration_seconds" type="number" />
                </Field>
                <Field label="Production cost">
                  <TextInput name="production_cost" type="number" step="0.01" />
                </Field>
                <Field label="Telecast cost">
                  <TextInput name="telecast_cost" type="number" step="0.01" />
                </Field>
              </div>

              <Field label="Publication language">
                <select
                  name="language"
                  defaultValue=""
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="">Use the creative&apos;s language</option>
                  {supportedLanguages.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name}
                    </option>
                  ))}
                </select>
              </Field>

              <label className="block">
                <span className="text-sm font-medium">Script override</span>
                <textarea
                  name="script_text"
                  rows={5}
                  placeholder="Leave empty to use the script extracted from the creative."
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
            </div>

            <SubmitButton
              pendingLabel="Building packet..."
              className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Build submission packet
            </SubmitButton>
          </form>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Packets</h2>
            <Link
              href="/mcmc"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Back to checklist
            </Link>
          </div>
          <div className="divide-y divide-border">
            {packets.length > 0 ? (
              packets.map((packet) => (
                <Link
                  key={packet.id}
                  href={`/mcmc/packets/${packet.id}`}
                  className="flex flex-col justify-between gap-3 px-4 md:px-5 py-4 hover:bg-surface-strong sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <FileCheck2 className="h-4 w-4 text-accent" aria-hidden="true" />
                      {packet.reference_code}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {packet.candidate_name ?? packet.party_name ?? "Applicant not set"}
                      {packet.constituency ? ` · ${packet.constituency}` : ""} ·{" "}
                      {formatDate(packet.created_at)}
                    </p>
                    {packet.certificate_number ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        Certificate {packet.certificate_number}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      {packet.total_cost !== null ? formatMoney(packet.total_cost) : "Cost not set"}
                    </span>
                    <StatusBadge value={packet.status} />
                  </div>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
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
