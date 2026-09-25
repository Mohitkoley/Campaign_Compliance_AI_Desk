import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { FileUploadField, SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { createEvidenceItem } from "./actions";

export const dynamic = "force-dynamic";

type EvidenceItem = {
  id: string;
  title: string | null;
  source_url: string | null;
  file_path: string | null;
  evidence_type: string;
  risk_classification: string | null;
  notes: string | null;
  created_at: string;
};

export default async function EvidencePage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { data } = await context.supabase
    .from("evidence_items")
    .select("*")
    .order("created_at", { ascending: false });
  const evidenceItems = (data ?? []) as EvidenceItem[];

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/evidence">
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Fake Content Evidence Desk
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Report suspicious content
          </h1>
          <p className="mt-3 text-sm md:text-base text-muted-foreground">
            Store URLs, screenshots, files, and notes using cautious language.
            The desk records potential manipulation and routes it for
            verification.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/evidence/forensics"
              className="inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
            >
              Check suspected fake or impersonating media
            </Link>
            <Link
              href="/evidence/compare"
              className="inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
            >
              Compare a copy with the original
            </Link>
            <Link
              href="/evidence/complaints"
              className="inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
            >
              Complaint packets
            </Link>
          </div>

          <form
            action={createEvidenceItem}
            className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
          >
            <div className="space-y-4">
              <Input name="title" label="Evidence title" required />
              <Input name="source_url" label="Source URL" type="url" />
              <label className="block">
                <span className="text-sm font-medium">Evidence type</span>
                <select
                  name="evidence_type"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                  defaultValue="url"
                >
                  <option value="url">URL</option>
                  <option value="screenshot">Screenshot</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                  <option value="document">Document</option>
                  <option value="report">Report</option>
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">Risk classification</span>
                <input
                  name="risk_classification"
                  defaultValue="Potentially manipulated / requires verification"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <FileUploadField
                name="file"
                label="Upload evidence file"
                helpText="Attach a screenshot, video, audio clip, PDF, or source file."
              />
              <label className="block">
                <span className="text-sm font-medium">Notes</span>
                <textarea
                  name="notes"
                  rows={4}
                  placeholder="Capture context, reporter, platform, or escalation note."
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
            </div>
            <SubmitButton
              pendingLabel="Saving..."
              className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Save evidence packet
            </SubmitButton>
          </form>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Evidence packets</h2>
          </div>
          <div className="divide-y divide-border">
            {evidenceItems.length > 0 ? (
              evidenceItems.map((item) => (
                <div key={item.id} className="px-4 md:px-5 py-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <h3 className="font-medium">{item.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.source_url ?? "No URL"} · {formatDate(item.created_at)}
                      </p>
                    </div>
                    <StatusBadge value={item.evidence_type} />
                  </div>
                  <p className="mt-3 text-xs md:text-sm font-medium">
                    {item.risk_classification}
                  </p>
                  {item.notes ? (
                    <p className="mt-2 text-sm text-muted-foreground">{item.notes}</p>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="px-4 md:px-5 py-8 text-sm text-muted-foreground">
                Suspicious-content evidence packets will appear here.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function Input({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        {...props}
        className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
      />
    </label>
  );
}
