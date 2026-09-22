import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { createMcmcItem, updateMcmcStatus } from "./actions";

export const dynamic = "force-dynamic";

type McmcItem = {
  id: string;
  title: string;
  platform: string | null;
  publish_date: string | null;
  candidate_party: string | null;
  language: string | null;
  target_geography: string | null;
  expenditure_notes: string | null;
  status: string;
  created_at: string;
};

const statusOptions = [
  "draft",
  "needs_review",
  "mcmc_required",
  "submitted_to_mcmc",
  "approved",
  "published",
  "rejected",
  "needs_revision",
  "archived",
];

export default async function McmcPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const { data } = await context.supabase
    .from("mcmc_items")
    .select("*")
    .order("created_at", { ascending: false });
  const items = (data ?? []) as McmcItem[];

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/mcmc">
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <section>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            MCMC Checklist Helper
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Track pre-certification
          </h1>
          <Link
            href="/mcmc/packets"
            className="mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
          >
            Build a submission packet
          </Link>
          <form
            action={createMcmcItem}
            className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-5"
          >
            <div className="space-y-4">
              <Input name="title" label="Creative title" required />
              <Input name="platform" label="Platform" />
              <Input name="publish_date" label="Publish date" type="datetime-local" />
              <Input name="candidate_party" label="Candidate / party" />
              <Input name="language" label="Language" />
              <Input name="target_geography" label="Target geography" />
              <label className="block">
                <span className="text-sm font-medium">Expenditure notes</span>
                <textarea
                  name="expenditure_notes"
                  rows={4}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
            </div>
            <SubmitButton
              pendingLabel="Creating..."
              className="mt-5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Create checklist item
            </SubmitButton>
          </form>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">MCMC workflow</h2>
          </div>
          <div className="divide-y divide-border">
            {items.length > 0 ? (
              items.map((item) => (
                <div key={item.id} className="px-4 md:px-5 py-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <h3 className="font-medium">{item.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.platform ?? "Platform not set"} ·{" "}
                        {item.candidate_party ?? "Candidate/party not set"} ·{" "}
                        {item.publish_date
                          ? formatDate(item.publish_date)
                          : "Publish date not set"}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.language ?? "Language not set"} ·{" "}
                        {item.target_geography ?? "Geography not set"}
                      </p>
                    </div>
                    <StatusBadge value={item.status} />
                  </div>
                  <form action={updateMcmcStatus} className="mt-4 flex gap-2">
                    <input type="hidden" name="id" value={item.id} />
                    <select
                      name="status"
                      defaultValue={item.status}
                      className="rounded-md border border-border bg-background px-3 py-2 text-sm"
                    >
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>
                          {status.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                    <SubmitButton
                      pendingLabel="Updating..."
                      className="rounded-md border border-border px-3 py-2 text-sm font-medium"
                    >
                      Update
                    </SubmitButton>
                  </form>
                </div>
              ))
            ) : (
              <p className="px-4 md:px-5 py-8 text-sm text-muted-foreground">
                MCMC checklist items will appear here.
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
