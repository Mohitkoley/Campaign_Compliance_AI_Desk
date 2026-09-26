import { redirect } from "next/navigation";
import { Building2, Mail, ShieldCheck } from "lucide-react";

import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { signOut } from "@/actions/auth";
import { getCurrentUserContext } from "@/lib/auth";
import { roleLabel } from "@/lib/team";
import { formatDate } from "@/lib/utils";
import { acceptInvitation, createWorkspace, declineInvitation } from "./actions";

export const dynamic = "force-dynamic";

type PendingInvitation = {
  id: string;
  organization_name: string;
  role: string;
  invited_by_name: string | null;
  expires_at: string;
};

/**
 * First stop for a signed-in account that does not belong to a workspace yet:
 * every new sign-up, and anyone removed from a team.
 *
 * This page deliberately uses getCurrentUserContext rather than requireUser.
 * requireUser sends profile-less users here, so calling it would send this
 * page to itself.
 */
export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await getCurrentUserContext();

  if (!context.configured || !context.supabase) {
    return <SetupNotice />;
  }

  if (!context.user) {
    redirect("/login");
  }

  if (context.profile) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const { data } = await context.supabase.rpc("my_pending_invitations");
  const invitations = (data ?? []) as PendingInvitation[];
  const email = context.user.email ?? "";
  const firstName =
    (context.user.user_metadata?.full_name as string | undefined)?.split(" ")[0] ?? null;

  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-semibold">Campaign Compliance AI Desk</span>
          </div>
          <form action={signOut}>
            <SubmitButton
              pendingLabel="Signing out..."
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Sign out
            </SubmitButton>
          </form>
        </div>

        <h1 className="mt-10 text-2xl md:text-3xl font-semibold tracking-tight">
          Welcome{firstName ? `, ${firstName}` : ""}. Let&apos;s get you into your team&apos;s workspace.
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Creatives, reports, and evidence belong to a workspace: one per
          party unit, campaign, or agency. Join the workspace you were invited
          to, or set up a new one if your team is not on the desk yet.
        </p>

        {params.error ? (
          <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {params.error}
          </div>
        ) : null}

        <section className="mt-8 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Mail className="h-5 w-5 text-accent" aria-hidden="true" />
            Invitations for {email}
          </h2>

          {invitations.length > 0 ? (
            <ul className="mt-4 divide-y divide-border border-t border-border">
              {invitations.map((invitation) => (
                <li
                  key={invitation.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{invitation.organization_name}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {invitation.invited_by_name ?? "An admin"} invited you as{" "}
                      {roleLabel(invitation.role).toLowerCase()} · expires{" "}
                      {formatDate(invitation.expires_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <form action={acceptInvitation}>
                      <input type="hidden" name="invitation_id" value={invitation.id} />
                      <SubmitButton
                        pendingLabel="Joining..."
                        className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
                      >
                        Join workspace
                      </SubmitButton>
                    </form>
                    <form action={declineInvitation}>
                      <input type="hidden" name="invitation_id" value={invitation.id} />
                      <SubmitButton
                        pendingLabel="..."
                        className="rounded-md border border-border px-4 py-2 text-sm font-medium"
                      >
                        Decline
                      </SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              No invitations yet. If your team already uses the desk, ask one of
              its admins to invite <span className="font-medium text-foreground">{email}</span>{" "}
              from Settings → Team. Invitations appear here as soon as they are
              sent; refresh this page after they tell you.
            </p>
          )}
        </section>

        <div className="my-8 flex items-center gap-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>

        <section className="rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Building2 className="h-5 w-5 text-accent" aria-hidden="true" />
            Set up a new workspace
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            For a team that is not on the desk yet. You will be its admin and
            can invite your colleagues straight after.
          </p>

          <form action={createWorkspace} className="mt-5 space-y-4">
            <label className="block">
              <span className="text-sm font-medium">Workspace name *</span>
              <input
                required
                name="name"
                minLength={2}
                maxLength={120}
                placeholder="e.g. Pune district campaign cell"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium">This workspace is for</span>
                <select
                  name="organization_type"
                  defaultValue="party"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="party">A political party</option>
                  <option value="candidate">A candidate&apos;s campaign</option>
                  <option value="agency">An agency or consultancy</option>
                  <option value="other">Something else</option>
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">Party or candidate</span>
                <input
                  name="party_name"
                  maxLength={120}
                  placeholder="Optional"
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
            </div>
            <SubmitButton
              pendingLabel="Creating..."
              className="rounded-md border border-border px-4 py-2 font-semibold hover:bg-surface-strong"
            >
              Create workspace
            </SubmitButton>
          </form>
        </section>
      </div>
    </main>
  );
}
