"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { type McpScope, newMcpToken } from "@/lib/mcp/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type McpTokenState = {
  ok: boolean;
  message: string;
  token?: string;
} | null;

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function requireMcpAdmin() {
  const context = await requireUser();
  if (context.profile.role !== "admin") throw new Error("Only workspace admins can manage MCP connections.");

  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY before enabling remote MCP.");

  return { context, admin };
}

export async function createMcpToken(
  _previous: McpTokenState,
  formData: FormData,
): Promise<McpTokenState> {
  try {
    const { context, admin } = await requireMcpAdmin();
    const name = getString(formData, "name").slice(0, 80);
    const access = getString(formData, "access");
    const duration = Number(getString(formData, "duration_days"));

    if (!name) return { ok: false, message: "Give this connection a name." };
    if (!Number.isInteger(duration) || duration < 1 || duration > 365) {
      return { ok: false, message: "Choose an expiry between 1 and 365 days." };
    }

    const scopes: McpScope[] = access === "write"
      ? ["mcp:read", "mcp:write"]
      : ["mcp:read"];
    const issued = newMcpToken();
    const expiresAt = new Date(Date.now() + duration * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await admin
      .from("mcp_api_tokens")
      .insert({
        organization_id: context.profile.organization_id,
        user_id: context.user.id,
        name,
        token_prefix: issued.prefix,
        token_hash: issued.hash,
        scopes,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (error || !data) return { ok: false, message: error?.message ?? "Could not create the MCP token." };

    await appendAuditEntry({
      supabase: admin,
      entry: {
        organization_id: context.profile.organization_id,
        actor_id: context.user.id,
        actor_name: context.profile.full_name,
        actor_role: context.profile.role,
        action: "mcp.token_created",
        entity_type: "mcp_api_token",
        entity_id: data.id,
        metadata: { name, scopes, expires_at: expiresAt, token_prefix: issued.prefix },
      },
    });

    revalidatePath("/settings/mcp");
    return { ok: true, message: "Copy this token now. It will not be shown again.", token: issued.token };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not create the MCP token." };
  }
}

export async function revokeMcpToken(formData: FormData) {
  const { context, admin } = await requireMcpAdmin();
  const tokenId = getString(formData, "token_id");
  if (!tokenId) return;

  const { data } = await admin
    .from("mcp_api_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", tokenId)
    .eq("organization_id", context.profile.organization_id)
    .is("revoked_at", null)
    .select("id, name, token_prefix")
    .maybeSingle();

  if (!data) return;

  await appendAuditEntry({
    supabase: admin,
    entry: {
      organization_id: context.profile.organization_id,
      actor_id: context.user.id,
      actor_name: context.profile.full_name,
      actor_role: context.profile.role,
      action: "mcp.token_revoked",
      entity_type: "mcp_api_token",
      entity_id: data.id,
      metadata: { name: data.name, token_prefix: data.token_prefix },
    },
  });

  revalidatePath("/settings/mcp");
}
