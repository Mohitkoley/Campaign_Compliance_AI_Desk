import { KeyRound } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { type McpApiToken } from "@/lib/mcp/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";
import { revokeMcpToken } from "./actions";
import { McpTokenForm } from "./token-form";

export const dynamic = "force-dynamic";

export default async function McpSettingsPage() {
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;

  const admin = createSupabaseAdminClient();
  const canManage = context.profile.role === "admin" && Boolean(admin);
  const { data } = canManage
    ? await admin!.from("mcp_api_tokens").select("id, organization_id, user_id, name, token_prefix, token_hash, scopes, expires_at, last_used_at, revoked_at, created_at").eq("organization_id", context.profile.organization_id).order("created_at", { ascending: false })
    : { data: [] };
  const tokens = (data ?? []) as McpApiToken[];

  return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/settings">
    <div className="max-w-4xl">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">Integrations</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Remote MCP connection</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Connect an MCP-compatible AI client to this workspace at <code className="rounded bg-surface-strong px-1.5 py-0.5">/api/mcp</code>. Each token is limited to this workspace and can be revoked here.</p>

      {!canManage ? <section className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Only workspace admins can create MCP tokens. The server also needs <code>SUPABASE_SERVICE_ROLE_KEY</code> to run remote MCP.</section> : <>
        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6"><div className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-accent" /><h2 className="text-lg font-semibold">Create a connection</h2></div><McpTokenForm /></section>
        <section className="mt-6 overflow-hidden rounded-lg border border-border bg-surface"><div className="border-b border-border px-4 py-4 md:px-6"><h2 className="text-lg font-semibold">Connections</h2></div>{tokens.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No MCP tokens created yet.</p> : <div className="divide-y divide-border">{tokens.map((token) => <div key={token.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between md:px-6"><div><p className="font-medium">{token.name}</p><p className="mt-1 text-xs text-muted-foreground"><code>{token.token_prefix}…</code> · {token.scopes.join(", ")} · expires {formatDate(token.expires_at)}{token.last_used_at ? ` · last used ${formatDate(token.last_used_at)}` : ""}</p></div>{token.revoked_at ? <span className="text-xs font-semibold text-muted-foreground">Revoked</span> : <form action={revokeMcpToken}><input type="hidden" name="token_id" value={token.id} /><SubmitButton pendingLabel="Revoking…" className="rounded-md border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">Revoke</SubmitButton></form>}</div>)}</div>}</section>
      </>}
    </div>
  </AppShell>;
}
