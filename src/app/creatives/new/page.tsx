import { FileText, UploadCloud } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { createCreative } from "./actions";

export const dynamic = "force-dynamic";

export default async function NewCreativePage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/creatives/new">
      <div className="max-w-4xl">
        <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
          Creative Compliance Checker
        </p>
        <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
          Submit a campaign creative
        </h1>
        <p className="mt-3 max-w-2xl text-sm md:text-base text-muted-foreground">
          Upload or paste content for AI-assisted compliance risk detection.
          The mock analyzer stores a structured report for human review.
        </p>

        <form
          action={createCreative}
          className="mt-8 rounded-lg border border-border bg-surface p-4 md:p-6"
        >
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Title">
              <input
                required
                name="title"
                placeholder="Poster for candidate rally"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </Field>
            <Field label="Source type">
              <select
                name="source_type"
                defaultValue="text"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              >
                <option value="text">Text</option>
                <option value="image">Poster / image</option>
                <option value="pdf">PDF</option>
                <option value="audio">Audio transcript</option>
                <option value="video">Video transcript</option>
                <option value="screenshot">Screenshot</option>
              </select>
            </Field>
            <Field label="Language">
              <input
                name="language"
                placeholder="English, Hindi, Bengali..."
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </Field>
            <Field label="Description">
              <input
                name="description"
                placeholder="Campaign context or platform"
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </Field>
          </div>

          <div className="mt-5">
            <label className="text-sm font-medium">Pasted text / transcript</label>
            <div className="mt-2 flex items-start gap-3 rounded-md border border-border bg-background p-3">
              <FileText className="mt-1 h-5 w-5 text-accent" aria-hidden="true" />
              <textarea
                name="raw_text"
                rows={8}
                placeholder="Paste script, social caption, visible poster text, PDF excerpt, or transcript."
                className="min-h-44 w-full resize-y bg-transparent outline-none"
              />
            </div>
          </div>

          <div className="mt-5">
            <label className="text-sm font-medium">Upload file</label>
            <div className="mt-2 flex items-center gap-3 rounded-md border border-dashed border-border bg-background p-4">
              <UploadCloud className="h-5 w-5 text-accent" aria-hidden="true" />
              <input
                name="file"
                type="file"
                accept="image/*,.pdf"
                className="w-full text-sm"
              />
            </div>
          </div>

          <div className="mt-6 rounded-md border border-border bg-surface-strong p-4 text-sm text-muted-foreground">
            This workflow does not produce legal approval. It flags possible
            compliance risk and stores records for human review.
          </div>

          <div className="mt-6 flex justify-end">
            <button className="rounded-md bg-accent px-5 py-2 font-semibold text-accent-foreground">
              Analyze and save report
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <span className="mt-2 block">{children}</span>
    </label>
  );
}
