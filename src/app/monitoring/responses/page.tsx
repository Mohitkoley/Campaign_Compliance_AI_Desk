import Link from "next/link";
import { MessageSquareText } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { approveResponseDraft, archiveResponseDraft, updateResponseDraft } from "../verdicts/actions";

type ResponseDraft = {
  id: string;
  body: string;
  status: string;
  created_at: string;
  monitoring_verdicts: { canonical_claim: string } | null;
  public_content_claims: { claim_text: string } | null;
};

export const dynamic = "force-dynamic";

export default async function ResponseDraftsPage() {
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;
  const { data } = await context.supabase
    .from("monitoring_response_drafts")
    .select("id, body, status, created_at, monitoring_verdicts(canonical_claim), public_content_claims(claim_text)")
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  const drafts = (data ?? []) as unknown as ResponseDraft[];
  const canApprove = context.profile.role === "admin" || context.profile.role === "manager";

  return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/monitoring">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-accent">Response drafts</p><h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Review-safe public responses</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">Drafts are created only from a confirmed claim match and an approved evidence verdict. Approval does not publish anything.</p></div><Link href="/monitoring/verdicts" className="rounded-md border border-border px-3 py-2 text-sm font-medium">Verdict library</Link></div>
    <section className="mt-6 rounded-lg border border-border bg-surface"><div className="flex items-center gap-2 border-b border-border px-4 py-4"><MessageSquareText className="h-4 w-4 text-accent" /><h2 className="font-semibold">Manage drafts</h2></div><div className="divide-y divide-border">{drafts.map((draft) => <article key={draft.id} className="px-4 py-5"><div className="flex flex-wrap items-center gap-2"><StatusBadge value={draft.status} /><span className="text-xs text-muted-foreground">Created {formatDate(draft.created_at)}</span></div><p className="mt-3 text-sm font-medium">Claim: {draft.public_content_claims?.claim_text ?? "Monitored claim"}</p><p className="mt-1 text-xs text-muted-foreground">Verdict: {draft.monitoring_verdicts?.canonical_claim ?? "Evidence verdict"}</p><div className="mt-3 whitespace-pre-wrap rounded-md border border-border bg-background p-3 text-sm">{draft.body}</div><div className="mt-3 flex flex-wrap gap-2">{canApprove && draft.status === "draft" ? <form action={approveResponseDraft}><input type="hidden" name="response_draft_id" value={draft.id} /><button className="rounded-md border border-border px-3 py-2 text-sm font-medium">Approve for use</button></form> : null}<form action={archiveResponseDraft}><input type="hidden" name="response_draft_id" value={draft.id} /><button className="rounded-md border border-border px-3 py-2 text-sm font-medium text-destructive">Archive</button></form></div>{draft.status === "draft" ? <details className="mt-3 rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Edit draft</summary><form action={updateResponseDraft} className="mt-3 space-y-3"><input type="hidden" name="response_draft_id" value={draft.id} /><textarea required name="body" rows={8} defaultValue={draft.body} className="input" /><button className="rounded-md border border-border px-3 py-2 text-sm font-medium">Save draft</button></form></details> : null}</article>)}{!drafts.length ? <p className="px-5 py-12 text-sm text-muted-foreground">No response drafts yet. Confirm a claim-to-verdict match in triage to create one.</p> : null}</div></section>
  </AppShell>;
}
