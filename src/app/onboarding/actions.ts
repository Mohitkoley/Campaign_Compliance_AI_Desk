"use server";

import { redirect } from "next/navigation";

import { getCurrentUserContext } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function fail(path: string, message: string): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}error=${encodeURIComponent(message)}`);
}

/** A signed-in account, with or without a workspace. */
async function requireAccount() {
  const context = await getCurrentUserContext();
  if (!context.configured || !context.supabase) redirect("/login?error=missing_config");
  if (!context.user) redirect("/login");
  return { supabase: context.supabase, user: context.user };
}

/** Audit entry written as the account, once it belongs to a workspace. */
async function audit(
  account: Awaited<ReturnType<typeof requireAccount>>,
  organizationId: string,
  action: string,
  metadata: Record<string, unknown>,
) {
  const { data: profile } = await account.supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", account.user.id)
    .maybeSingle();

  await appendAuditEntry({
    supabase: account.supabase,
    entry: {
      organization_id: organizationId,
      actor_id: account.user.id,
      actor_name: profile?.full_name ?? account.user.email ?? null,
      actor_role: profile?.role ?? null,
      action,
      entity_type: "organization",
      entity_id: organizationId,
      metadata,
    },
  });
}

export async function createWorkspace(formData: FormData) {
  const account = await requireAccount();
  const name = getString(formData, "name");
  const type = getString(formData, "organization_type") || null;
  const partyName = getString(formData, "party_name") || null;

  const { data, error } = await account.supabase.rpc("create_workspace", {
    p_name: name,
    p_type: type,
    p_party_name: partyName,
  });

  if (error || !data) fail("/onboarding", error?.message ?? "Unable to create the workspace.");

  await audit(account, data as string, "workspace.created", {
    name,
    organization_type: type,
    party_name: partyName,
  });

  // Straight to inviting the team: a workspace of one is rarely the intent.
  redirect("/settings/team?welcome=1");
}

export async function acceptInvitation(formData: FormData) {
  const account = await requireAccount();
  const invitationId = getString(formData, "invitation_id") || null;
  const token = getString(formData, "token") || null;
  const returnTo = token ? `/invite/${encodeURIComponent(token)}` : "/onboarding";

  if (!invitationId && !token) fail(returnTo, "Missing invitation.");

  const { data, error } = await account.supabase.rpc("accept_invitation", {
    p_invitation_id: invitationId,
    p_token: token,
  });

  if (error || !data) fail(returnTo, error?.message ?? "Unable to accept the invitation.");

  await audit(account, data as string, "invitation.accepted", {
    invitation_id: invitationId,
    via: token ? "link" : "welcome_screen",
  });

  redirect("/dashboard");
}

export async function declineInvitation(formData: FormData) {
  const account = await requireAccount();
  const invitationId = getString(formData, "invitation_id");

  const { error } = await account.supabase.rpc("decline_invitation", {
    p_invitation_id: invitationId,
  });

  if (error) fail("/onboarding", error.message);

  redirect("/onboarding");
}
