import Link from "next/link";
import { FileText } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { FileUploadField, SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { supportedLanguages } from "@/lib/ai/languages";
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
          The analyzer stores a structured report for human review.
        </p>
        <Link
          href="/creatives/bulk"
          className="mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
        >
          Upload a batch instead
        </Link>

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
                <option value="audio">Audio</option>
                <option value="video">Video</option>
                <option value="screenshot">Screenshot</option>
              </select>
            </Field>
            <Field label="Language">
              <select
                name="language"
                defaultValue=""
                className="w-full rounded-md border border-border bg-background px-3 py-2"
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
              <p className="mt-1 text-xs text-muted-foreground">
                Text inside images and speech in audio or video is read in the original
                language and script.
              </p>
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
                placeholder="Paste script, social caption, visible poster text, PDF excerpt, transcript, or notes for the uploaded video."
                className="min-h-44 w-full resize-y bg-transparent outline-none"
              />
            </div>
          </div>

          <FileUploadField
            name="file"
            label="Upload file"
            accept="image/*,.pdf,video/*,audio/*"
            helpText="Attach an image, PDF, audio file, or video file for review."
            className="mt-5"
          />

          <div className="mt-6 rounded-md border border-border bg-surface-strong p-4 text-sm text-muted-foreground">
            This workflow does not produce legal approval. It flags possible
            compliance risk and stores records for human review.
          </div>

          <div className="mt-6 flex justify-end">
            <SubmitButton
              pendingLabel="Analyzing..."
              className="rounded-md bg-accent px-5 py-2 font-semibold text-accent-foreground"
            >
              Analyze and save report
            </SubmitButton>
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
