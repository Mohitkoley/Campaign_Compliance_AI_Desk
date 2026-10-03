"use client";

import { useActionState } from "react";
import { Copy, KeyRound } from "lucide-react";

import { createMcpToken, type McpTokenState } from "./actions";
import { SubmitButton } from "@/components/form-controls";

const initialState: McpTokenState = null;

export function McpTokenForm() {
  const [state, action] = useActionState(createMcpToken, initialState);

  return (
    <form action={action} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_180px_140px] sm:items-end">
        <label className="block"><span className="text-sm font-medium">Connection name</span><input required name="name" placeholder="Claude Desktop" className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2" /></label>
        <label className="block"><span className="text-sm font-medium">Access</span><select name="access" defaultValue="read" className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"><option value="read">Read only</option><option value="write">Read and create reviews</option></select></label>
        <label className="block"><span className="text-sm font-medium">Expires in</span><select name="duration_days" defaultValue="90" className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option></select></label>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Write access can create a text creative and run an AI-assisted review. It cannot publish content, approve MCMC work, or change reviewer decisions.</p>
      <SubmitButton pendingLabel="Creating…" className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"><KeyRound className="h-4 w-4" />Create token</SubmitButton>
      {state && <div className={state.ok ? "rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950" : "rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-950"}><p>{state.message}</p>{state.token && <TokenValue token={state.token} />}</div>}
    </form>
  );
}

function TokenValue({ token }: { token: string }) {
  return <div className="mt-3 flex items-center gap-2 rounded-md border border-emerald-200 bg-white p-2"><code className="min-w-0 flex-1 break-all text-xs text-foreground">{token}</code><button type="button" onClick={() => void navigator.clipboard.writeText(token)} className="shrink-0 rounded p-2 hover:bg-surface-strong" aria-label="Copy MCP token"><Copy className="h-4 w-4" /></button></div>;
}
