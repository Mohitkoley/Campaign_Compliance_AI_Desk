import { createMcpHandler } from "@modelcontextprotocol/server";
import { NextResponse } from "next/server";

import { createCampaignMcpServer, type McpPrincipal } from "@/lib/mcp/server";
import { hashMcpToken, type McpApiToken } from "@/lib/mcp/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function unauthorized(message: string) {
  return NextResponse.json({ error: "invalid_token", error_description: message }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="campaign-compliance-mcp"' } });
}

async function authenticate(request: Request): Promise<McpPrincipal | Response> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(ccai_mcp_[A-Za-z0-9_-]+)$/)?.[1];
  if (!token) return unauthorized("Provide a Campaign Compliance MCP bearer token.");

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "server_unavailable", error_description: "Remote MCP requires SUPABASE_SERVICE_ROLE_KEY." }, { status: 503 });

  const { data: tokenRow, error } = await admin
    .from("mcp_api_tokens")
    .select("id, organization_id, user_id, name, token_prefix, token_hash, scopes, expires_at, last_used_at, revoked_at, created_at")
    .eq("token_hash", hashMcpToken(token))
    .maybeSingle<McpApiToken>();
  if (error || !tokenRow || tokenRow.revoked_at || new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    return unauthorized("This MCP token is invalid, expired, or revoked.");
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("organization_id, full_name, role")
    .eq("id", tokenRow.user_id)
    .maybeSingle<{ organization_id: string; full_name: string | null; role: string }>();
  if (!profile || profile.organization_id !== tokenRow.organization_id || profile.role !== "admin") {
    return unauthorized("The token owner no longer has administrator access to this workspace.");
  }

  await admin.from("mcp_api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", tokenRow.id);

  return {
    tokenId: tokenRow.id,
    tokenName: tokenRow.name,
    organizationId: tokenRow.organization_id,
    userId: tokenRow.user_id,
    actorName: profile.full_name,
    actorRole: profile.role,
    scopes: tokenRow.scopes,
    expiresAt: Math.floor(new Date(tokenRow.expires_at).getTime() / 1000),
  };
}

async function handle(request: Request) {
  const principal = await authenticate(request);
  if (principal instanceof Response) return principal;

  const handler = createMcpHandler(() => createCampaignMcpServer(principal), {
    responseMode: "json",
    maxRequestBodySize: 1024 * 1024,
    onerror: (error) => console.error("Remote MCP request failed.", error),
  });

  return handler.fetch(request, {
    authInfo: {
      token: principal.tokenId,
      clientId: principal.tokenId,
      scopes: principal.scopes,
      expiresAt: principal.expiresAt,
      extra: { organization_id: principal.organizationId, user_id: principal.userId },
    },
  });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
