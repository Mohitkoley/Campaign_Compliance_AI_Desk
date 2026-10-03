import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { updateProfile } from "./actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/settings">
      <div className="max-w-3xl">
        <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
          Settings
        </p>
        <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
          Team and deployment configuration
        </h1>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Profile</h2>
          <form action={updateProfile} className="mt-5 space-y-4">
            <label className="block">
              <span className="text-sm font-medium">Full name</span>
              <input
                name="full_name"
                defaultValue={context.profile.full_name ?? ""}
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Role</span>
              <input
                disabled
                value={context.profile.role}
                className="mt-2 w-full rounded-md border border-border bg-surface-strong px-3 py-2 capitalize text-muted-foreground"
              />
            </label>
            <SubmitButton
              pendingLabel="Saving..."
              className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
            >
              Save profile
            </SubmitButton>
          </form>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Team</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {context.profile.role === "admin"
              ? "Invite colleagues to this workspace, set what each person can do, and remove people who no longer need access."
              : "See who else is in this workspace. Ask an admin to invite people or change roles."}
          </p>
          <Link
            href="/settings/team"
            className="mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
          >
            {context.profile.role === "admin" ? "Manage team" : "View team"}
          </Link>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Intake and alerts</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Register WhatsApp senders so the team can forward creatives from the
            group they already work in, and choose who gets alerted when a
            high-risk creative is flagged.
          </p>
          <Link
            href="/settings/intake"
            className="mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
          >
            Configure intake and alerts
          </Link>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">AI connections</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Connect an MCP-compatible AI client to this workspace with a scoped,
            revocable token. Workspace admins can create and manage connections.
          </p>
          <Link
            href="/settings/mcp"
            className="mt-4 inline-flex rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-surface-strong"
          >
            Manage MCP connections
          </Link>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Vercel environment variables</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Configure Production, Preview, and Development environments with
            `NEXT_PUBLIC_SUPABASE_URL` and
            `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Keep service-role keys and
            future OpenAI keys server-only without `NEXT_PUBLIC_`.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
