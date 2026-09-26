import Link from "next/link";
import { ArrowLeft, PartyPopper, UserPlus, Users } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { roleLabel, roleOptions } from "@/lib/team";
import { formatDate } from "@/lib/utils";
import { changeMemberRole, removeMember, revokeInvitation } from "./actions";
import { ConfirmSubmit, InviteForm, ResendButton } from "./invite-forms";

export const dynamic = "force-dynamic";

type Member = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  joined_at: string;
  last_sign_in_at: string | null;
};

type Invitation = {
  id: string;
  email: string;
  role: string;
  invited_by_name: string | null;
  expires_at: string;
  created_at: string;
};

function hasExpired(expiresAt: string) {
  return new Date(expiresAt).getTime() <= Date.now();
}

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; welcome?: string }>;
}) {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const params = await searchParams;
  const isAdmin = context.profile.role === "admin";

  const [membersResult, invitationsResult, organizationResult] = await Promise.all([
    context.supabase.rpc("team_members"),
    isAdmin
      ? context.supabase
          .from("invitations")
          .select("id, email, role, invited_by_name, expires_at, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    context.supabase
      .from("organizations")
      .select("name")
      .eq("id", context.profile.organization_id)
      .maybeSingle(),
  ]);

  const members = (membersResult.data ?? []) as Member[];
  const invitations = (invitationsResult.data ?? []) as Invitation[];
  const organizationName = (organizationResult.data?.name as string | undefined) ?? "Workspace";
  const adminCount = members.filter((member) => member.role === "admin").length;

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/settings">
      <div className="max-w-4xl">
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Settings
        </Link>
        <p className="mt-4 text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
          Team
        </p>
        <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
          {organizationName}
        </h1>

        {params.welcome ? (
          <div className="mt-6 flex gap-3 rounded-lg border border-border bg-surface-strong p-4 text-sm leading-6">
            <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <p className="font-semibold">Your workspace is ready.</p>
              <p className="text-muted-foreground">
                Invite the people who will submit and review creatives. Each
                person signs in with the email you invite, and lands straight in
                this workspace.{" "}
                <Link href="/dashboard" className="font-medium text-foreground underline">
                  Skip for now
                </Link>
              </p>
            </div>
          </div>
        ) : null}

        {params.error ? (
          <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {params.error}
          </div>
        ) : null}

        {isAdmin ? (
          <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <UserPlus className="h-5 w-5 text-accent" aria-hidden="true" />
              Invite someone
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Invitations expire after 7 days and only work for the email
              address they were sent to.
            </p>
            <div className="mt-5">
              <InviteForm roles={roleOptions} />
            </div>
          </section>
        ) : null}

        {isAdmin && invitations.length > 0 ? (
          <section className="mt-6 rounded-lg border border-border bg-surface">
            <h2 className="border-b border-border px-4 md:px-6 py-4 text-base font-semibold">
              Pending invitations
            </h2>
            <ul className="divide-y divide-border">
              {invitations.map((invitation) => {
                const expired = hasExpired(invitation.expires_at);
                return (
                  <li
                    key={invitation.id}
                    className="flex flex-col gap-3 px-4 md:px-6 py-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{invitation.email}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {roleLabel(invitation.role)} · invited by{" "}
                        {invitation.invited_by_name ?? "an admin"} ·{" "}
                        <span className={expired ? "text-danger" : undefined}>
                          {expired ? "expired" : "expires"} {formatDate(invitation.expires_at)}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-start gap-2">
                      <ResendButton invitationId={invitation.id} />
                      <form action={revokeInvitation}>
                        <input type="hidden" name="invitation_id" value={invitation.id} />
                        <SubmitButton
                          pendingLabel="..."
                          className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground"
                        >
                          Withdraw
                        </SubmitButton>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section className="mt-6 rounded-lg border border-border bg-surface">
          <h2 className="flex items-center gap-2 border-b border-border px-4 md:px-6 py-4 text-base font-semibold">
            <Users className="h-4 w-4 text-accent" aria-hidden="true" />
            Members ({members.length})
          </h2>
          <ul className="divide-y divide-border">
            {members.map((member) => {
              const isSelf = member.id === context.user.id;
              const lastAdmin = member.role === "admin" && adminCount <= 1;

              return (
                <li
                  key={member.id}
                  className="flex flex-col gap-3 px-4 md:px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {member.full_name ?? member.email ?? "Unnamed member"}
                      {isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
                    </p>
                    <p className="mt-1 truncate text-sm text-muted-foreground">
                      {member.email} · joined {formatDate(member.joined_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isAdmin ? (
                      <form action={changeMemberRole} className="flex items-center gap-2">
                        <input type="hidden" name="user_id" value={member.id} />
                        <select
                          name="role"
                          defaultValue={member.role}
                          disabled={lastAdmin}
                          title={lastAdmin ? "A workspace needs at least one admin." : undefined}
                          className="rounded-md border border-border bg-background px-2 py-1.5 text-sm disabled:opacity-60"
                        >
                          {roleOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        {!lastAdmin ? (
                          <SubmitButton
                            pendingLabel="..."
                            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium"
                          >
                            Save
                          </SubmitButton>
                        ) : null}
                      </form>
                    ) : (
                      <span className="text-sm text-muted-foreground">{roleLabel(member.role)}</span>
                    )}

                    {(isAdmin || isSelf) && members.length > 1 && !lastAdmin ? (
                      <form action={removeMember}>
                        <input type="hidden" name="user_id" value={member.id} />
                        <ConfirmSubmit
                          label={isSelf ? "Leave" : "Remove"}
                          question={
                            isSelf
                              ? `Leave ${organizationName}? You will lose access until an admin invites you again.`
                              : `Remove ${member.full_name ?? member.email} from ${organizationName}? Their work stays in the workspace.`
                          }
                          className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-danger"
                        />
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Removing someone keeps everything they submitted and their entries in
          the audit log. Their account stays, without access to this workspace.
        </p>
      </div>
    </AppShell>
  );
}
