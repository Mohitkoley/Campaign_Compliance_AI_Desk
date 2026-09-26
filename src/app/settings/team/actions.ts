"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import {
  invitationExpiry,
  invitationLink,
  isRole,
  newInvitationToken,
  sendInvitationEmail,
} from "@/lib/team";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function fail(message: string): never {
  redirect(`/settings/team?error=${encodeURIComponent(message)}`);
}

type Context = Awaited<ReturnType<typeof requireUser>>;

async function audit(
  context: Context,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown>,
) {
  await appendAuditEntry({
    supabase: context.supabase,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
    },
  });
}

async function organizationName(context: Context) {
  const { data } = await context.supabase
    .from("organizations")
    .select("name")
    .eq("id", context.profile.organization_id)
    .maybeSingle();
  return (data?.name as string | undefined) ?? "your team's workspace";
}

/** What an invite form shows after submitting: the link, once. */
export type InviteState = {
  ok: boolean;
  message: string;
  link?: string;
  emailed?: boolean;
} | null;

export async function createInvitation(
  _previous: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const context = await requireUser();

  if (context.profile.role !== "admin") {
    return { ok: false, message: "Only a workspace admin can invite people." };
  }

  const email = getString(formData, "email").toLowerCase();
  const role = getString(formData, "role");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }
  if (!isRole(role)) {
    return { ok: false, message: "Choose a role." };
  }
  if (email === context.user.email?.toLowerCase()) {
    return { ok: false, message: "That is your own email address." };
  }

  const { data: members } = await context.supabase.rpc("team_members");
  if (
    ((members ?? []) as { email: string | null }[]).some(
      (member) => member.email?.toLowerCase() === email,
    )
  ) {
    return { ok: false, message: `${email} is already in this workspace.` };
  }

  const { token, hash } = newInvitationToken();
  const expiresAt = invitationExpiry();

  // Inviting someone who already has a live invitation re-issues it, so there
  // is only ever one working link per person.
  const { data: existing } = await context.supabase
    .from("invitations")
    .select("id")
    .eq("email", email)
    .eq("status", "pending")
    .maybeSingle();

  const write = existing
    ? context.supabase
        .from("invitations")
        .update({
          role,
          token_hash: hash,
          expires_at: expiresAt,
          invited_by: context.user.id,
          invited_by_name: context.profile.full_name,
        })
        .eq("id", existing.id)
        .select("id")
        .single()
    : context.supabase
        .from("invitations")
        .insert({
          organization_id: context.profile.organization_id,
          email,
          role,
          token_hash: hash,
          expires_at: expiresAt,
          invited_by: context.user.id,
          invited_by_name: context.profile.full_name,
        })
        .select("id")
        .single();

  const { data: invitation, error } = await write;

  if (error || !invitation) {
    return { ok: false, message: error?.message ?? "Unable to create the invitation." };
  }

  const link = await invitationLink(token);
  const emailed = await sendInvitationEmail({
    email,
    link,
    organizationName: await organizationName(context),
    inviterName: context.profile.full_name,
    role,
    expiresAt,
  });

  await audit(context, existing ? "invitation.reissued" : "invitation.created", "invitation", invitation.id, {
    email,
    role,
    emailed,
  });

  revalidatePath("/settings/team");

  return {
    ok: true,
    message: emailed
      ? `Invitation emailed to ${email}. You can also share the link below.`
      : `Invitation created for ${email}. Email is not configured, so share this link with them directly.`,
    link,
    emailed,
  };
}

export async function resendInvitation(
  _previous: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const context = await requireUser();

  if (context.profile.role !== "admin") {
    return { ok: false, message: "Only a workspace admin can resend invitations." };
  }

  const id = getString(formData, "invitation_id");
  const { token, hash } = newInvitationToken();
  const expiresAt = invitationExpiry();

  // A fresh token means any earlier link for this invitation stops working.
  const { data: invitation, error } = await context.supabase
    .from("invitations")
    .update({ token_hash: hash, expires_at: expiresAt })
    .eq("id", id)
    .eq("status", "pending")
    .select("id, email, role")
    .single();

  if (error || !invitation) {
    return { ok: false, message: "This invitation can no longer be resent." };
  }

  const link = await invitationLink(token);
  const emailed = await sendInvitationEmail({
    email: invitation.email,
    link,
    organizationName: await organizationName(context),
    inviterName: context.profile.full_name,
    role: invitation.role,
    expiresAt,
  });

  await audit(context, "invitation.reissued", "invitation", invitation.id, {
    email: invitation.email,
    emailed,
  });

  revalidatePath("/settings/team");

  return {
    ok: true,
    message: emailed ? "New link emailed. The previous link no longer works." : "New link created. The previous link no longer works.",
    link,
    emailed,
  };
}

export async function revokeInvitation(formData: FormData) {
  const context = await requireUser();
  const id = getString(formData, "invitation_id");

  const { data, error } = await context.supabase
    .from("invitations")
    .update({ status: "revoked" })
    .eq("id", id)
    .eq("status", "pending")
    .select("id, email")
    .maybeSingle();

  if (error || !data) fail(error?.message ?? "This invitation can no longer be withdrawn.");

  await audit(context, "invitation.revoked", "invitation", data.id, { email: data.email });
  revalidatePath("/settings/team");
}

export async function changeMemberRole(formData: FormData) {
  const context = await requireUser();
  const userId = getString(formData, "user_id");
  const role = getString(formData, "role");

  const { error } = await context.supabase.rpc("change_member_role", {
    p_user_id: userId,
    p_role: role,
  });

  if (error) fail(error.message);

  await audit(context, "member.role_changed", "profile", userId, { role });
  revalidatePath("/settings/team");
  if (userId === context.user.id) redirect("/settings/team");
}

export async function removeMember(formData: FormData) {
  const context = await requireUser();
  const userId = getString(formData, "user_id");
  const leaving = userId === context.user.id;

  // A leaving member can no longer write to this workspace's audit log once
  // they are out, so their entry is written first.
  if (leaving) await audit(context, "member.left", "profile", userId, {});

  const { error } = await context.supabase.rpc("remove_member", { p_user_id: userId });

  if (error) fail(error.message);

  if (leaving) redirect("/onboarding");

  await audit(context, "member.removed", "profile", userId, {});
  revalidatePath("/settings/team");
}
