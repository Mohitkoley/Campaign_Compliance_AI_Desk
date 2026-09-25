import Link from "next/link";
import { AlertTriangle, BadgeCheck, ShieldQuestion } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { FileUploadField, SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import type { ForensicSignal } from "@/lib/ai/forensics";
import { formatDate, titleCase } from "@/lib/utils";
import { issueCertificate } from "../certificates/actions";
import { addOfficialHandle, removeOfficialHandle, runForensicsCheck } from "./actions";

export const dynamic = "force-dynamic";
// A video check now also decodes the upload and traces it to registered
// originals, on top of the Gemini assessment.
export const maxDuration = 300;

type CheckRow = {
  id: string;
  subject_name: string | null;
  source_url: string | null;
  media_type: string | null;
  content_hash: string | null;
  manipulation_indication: string | null;
  impersonation_indication: string | null;
  confidence_note: string | null;
  signals: ForensicSignal[];
  recommended_actions: string[];
  created_at: string;
  evidence_items: { title: string | null } | { title: string | null }[] | null;
};

type HandleRow = {
  id: string;
  owner_name: string;
  owner_type: string;
  platform: string;
  handle: string;
  profile_url: string | null;
  verified: boolean;
};

const indicationTone: Record<string, string> = {
  strong_indication: "text-danger",
  possible_indication: "text-warning",
  weak_indication: "text-muted-foreground",
  inconclusive: "text-muted-foreground",
  no_clear_indication: "text-muted-foreground",
};

export default async function ForensicsPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const [checksResult, handlesResult] = await Promise.all([
    context.supabase
      .from("media_forensics_checks")
      .select(
        "id, subject_name, source_url, media_type, content_hash, manipulation_indication, impersonation_indication, confidence_note, signals, recommended_actions, created_at, evidence_items(title)",
      )
      .order("created_at", { ascending: false })
      .limit(50),
    context.supabase
      .from("official_handles")
      .select("id, owner_name, owner_type, platform, handle, profile_url, verified")
      .order("created_at", { ascending: false }),
  ]);

  const checks = (checksResult.data ?? []) as CheckRow[];
  const handles = (handlesResult.data ?? []) as HandleRow[];

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,440px)_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Media forensics
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Check suspected fake media
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Upload a clip or image that appears to show your candidate, or an
            account posing as your campaign. You get a recorded assessment of
            what is observable, a preserved copy, and a content hash.
          </p>

          <div className="mt-4 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-muted-foreground">
            This produces indications, never verdicts. Synthetic media detection
            is not reliable, and no result here confirms that media is fake or
            genuine. Verify with a human reviewer and route to legal review
            before filing a complaint or making a public statement.
          </div>

          <form
            action={runForensicsCheck}
            className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
          >
            <div className="space-y-4">
              <Field label="Title" required>
                <input
                  required
                  name="title"
                  placeholder="Clip circulating in district groups"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </Field>
              <Field label="Person or page depicted">
                <input
                  name="subject_name"
                  placeholder="Candidate name"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </Field>
              <Field label="When it was seen">
                <input
                  name="observed_at"
                  type="datetime-local"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  When the post was observed on the platform, which is not the
                  same as when it reached this desk. The evidence record keeps
                  both.
                </p>
              </Field>
              <Field label="Where it was seen">
                <input
                  name="source_url"
                  type="url"
                  placeholder="https://..."
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Recorded with the evidence. The link is not opened by the
                  server, so save and attach the file itself.
                </p>
              </Field>
              <label className="block">
                <span className="text-sm font-medium">Notes</span>
                <textarea
                  name="notes"
                  rows={3}
                  placeholder="Where it is spreading, when it was first seen, who reported it."
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
            </div>

            <FileUploadField
              name="file"
              label="Suspected media"
              accept="image/*,video/*,audio/*"
              helpText="Attach the saved image, video, or audio file."
              className="mt-4"
            />

            <SubmitButton
              pendingLabel="Assessing..."
              className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Run check and preserve evidence
            </SubmitButton>
          </form>

          <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5">
            <h2 className="text-base font-semibold">Official handles</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Register the accounts your campaign really owns. Media claiming to
              come from one of them, or from a look-alike, is flagged.
            </p>

            <form action={addOfficialHandle} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  name="owner_name"
                  placeholder="Owner name"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
                <select
                  name="owner_type"
                  defaultValue="candidate"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="candidate">Candidate</option>
                  <option value="party">Party</option>
                  <option value="spokesperson">Spokesperson</option>
                  <option value="campaign_page">Campaign page</option>
                  <option value="other">Other</option>
                </select>
                <input
                  required
                  name="platform"
                  placeholder="Platform (X, Facebook, YouTube)"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
                <input
                  required
                  name="handle"
                  placeholder="@handle"
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </div>
              <input
                name="profile_url"
                type="url"
                placeholder="Profile URL"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="verified" className="h-4 w-4" />
                Platform-verified account
              </label>
              <SubmitButton
                pendingLabel="Adding..."
                className="rounded-md border border-border px-4 py-2 text-sm font-medium"
              >
                Add handle
              </SubmitButton>
            </form>

            <ul className="mt-5 divide-y divide-border border-t border-border">
              {handles.length > 0 ? (
                handles.map((handle) => (
                  <li
                    key={handle.id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-medium">
                        {handle.verified ? (
                          <BadgeCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                        ) : null}
                        @{handle.handle}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {handle.platform} · {handle.owner_name} ·{" "}
                        {titleCase(handle.owner_type)}
                      </span>
                    </span>
                    <form action={removeOfficialHandle}>
                      <input type="hidden" name="id" value={handle.id} />
                      <SubmitButton
                        pendingLabel="..."
                        className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground"
                      >
                        Remove
                      </SubmitButton>
                    </form>
                  </li>
                ))
              ) : (
                <li className="py-3 text-sm text-muted-foreground">
                  No handles registered yet.
                </li>
              )}
            </ul>
          </section>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Assessments</h2>
            <div className="flex gap-4">
              <Link
                href="/evidence/compare"
                className="text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Compare with original
              </Link>
              <Link
                href="/evidence/complaints"
                className="text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Complaint packets
              </Link>
            </div>
          </div>
          <div className="divide-y divide-border">
            {checks.length > 0 ? (
              checks.map((check) => {
                const evidence = Array.isArray(check.evidence_items)
                  ? check.evidence_items[0]
                  : check.evidence_items;

                return (
                  <article key={check.id} className="px-4 md:px-5 py-5">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <h3 className="font-medium">
                          {evidence?.title ?? "Untitled media"}
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {check.subject_name ?? "Subject not stated"} ·{" "}
                          {check.media_type ?? "unknown"} · {formatDate(check.created_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1 text-sm sm:text-right">
                        <span
                          className={
                            indicationTone[check.manipulation_indication ?? ""] ??
                            "text-muted-foreground"
                          }
                        >
                          <AlertTriangle
                            className="mr-1 inline h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Manipulation:{" "}
                          {titleCase(check.manipulation_indication ?? "inconclusive")}
                        </span>
                        <span
                          className={
                            indicationTone[check.impersonation_indication ?? ""] ??
                            "text-muted-foreground"
                          }
                        >
                          <ShieldQuestion
                            className="mr-1 inline h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Impersonation:{" "}
                          {titleCase(check.impersonation_indication ?? "inconclusive")}
                        </span>
                      </div>
                    </div>

                    {check.confidence_note ? (
                      <p className="mt-3 rounded-md border border-border bg-background p-3 text-sm leading-6 text-muted-foreground">
                        {check.confidence_note}
                      </p>
                    ) : null}

                    {check.signals?.length > 0 ? (
                      <div className="mt-4">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Observations
                        </h4>
                        <ul className="mt-2 space-y-2 text-sm">
                          {check.signals.map((signal, index) => (
                            <li key={`${check.id}-signal-${index}`}>
                              <span className="font-medium">
                                [{signal.weight}] {titleCase(signal.category)}:
                              </span>{" "}
                              <span className="text-muted-foreground">
                                {signal.observation}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {check.recommended_actions?.length > 0 ? (
                      <div className="mt-4">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Next steps
                        </h4>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                          {check.recommended_actions.map((action) => (
                            <li key={action}>{action}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {check.content_hash ? (
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="break-all text-xs text-muted-foreground">
                          SHA-256 {check.content_hash}
                        </p>
                        <form action={issueCertificate} className="no-print shrink-0">
                          <input type="hidden" name="forensics_check_id" value={check.id} />
                          <SubmitButton
                            pendingLabel="Issuing..."
                            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium"
                          >
                            Issue evidence certificate
                          </SubmitButton>
                        </form>
                      </div>
                    ) : null}
                  </article>
                );
              })
            ) : (
              <p className="px-5 py-6 text-sm text-muted-foreground">
                No assessments recorded yet.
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
