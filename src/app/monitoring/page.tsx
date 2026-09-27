import Link from "next/link";
import { ExternalLink, ListTree, MessageSquareText, Radio, ShieldAlert } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { addMonitoringSource, archiveMonitoringSource, archivePublicContentClaim, reviewPublicContentClaim, toggleMonitoringSource, updateMonitoringRetention, updateMonitoringSource, updatePublicContentClaim } from "./actions";
import { createIncident } from "./incidents/actions";

export const dynamic = "force-dynamic";

type Source = { id: string; name: string; platform: string; apify_task_id: string; active: boolean; retention_days: number; query_description: string | null };
type Claim = {
  id: string;
  claim_text: string;
  claim_subject: string | null;
  claim_type: string | null;
  checkworthiness_score: number | null;
  assessment: string;
  review_status: string;
  created_at: string;
  observed_public_content: {
    source_url: string | null;
    public_handle: string | null;
    platform: string;
    content_type: string;
    published_at: string | null;
  }[] | null;
};
type RetentionSettings = { organization_id: string; observed_content_days: number; captured_media_days: number; transcript_days: number; legal_hold: boolean };

export default async function MonitoringPage() {
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;

  const [sourcesResult, claimsResult, retentionResult] = await Promise.all([
    context.supabase.from("monitoring_sources").select("id, name, platform, apify_task_id, active, retention_days, query_description").is("archived_at", null).order("created_at", { ascending: false }),
    context.supabase
      .from("public_content_claims")
      .select("id, claim_text, claim_subject, claim_type, checkworthiness_score, assessment, review_status, created_at, observed_public_content(source_url, public_handle, platform, content_type, published_at)")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(50),
    context.supabase.from("monitoring_retention_settings").select("organization_id, observed_content_days, captured_media_days, transcript_days, legal_hold").eq("organization_id", context.profile.organization_id).maybeSingle<RetentionSettings>(),
  ]);
  const sources = (sourcesResult.data ?? []) as Source[];
  const claims = (claimsResult.data ?? []) as Claim[];
  const canManageSources = context.profile.role === "admin" || context.profile.role === "manager";
  const retention = retentionResult.data as RetentionSettings | null;

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/monitoring">
      <div className="grid gap-6 xl:grid-cols-[390px_minmax(0,1fr)]">
        <section>
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Public Content Integrity Monitor</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Review public content with evidence</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Import public posts from configured Apify tasks, preserve their provenance, and review claims with sources. This desk records observations and assessments; it does not identify people, infer intent, or automate reports.
          </p>
          <div className="mt-4 rounded-md border border-border bg-surface-strong p-4 text-sm leading-6 text-foreground">
            A post is not “false” until a reviewer compares a specific claim with evidence. “Contradicted” means the submitted review records contrary evidence—not that this app has established intent or legal liability.
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/monitoring/triage" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-surface-strong"><Radio className="h-4 w-4" /> Open triage</Link>
            <Link href="/monitoring/incidents" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-surface-strong"><ListTree className="h-4 w-4" /> Incident cases</Link>
            <Link href="/monitoring/verdicts" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-surface-strong"><ShieldAlert className="h-4 w-4" /> Verdict library</Link>
            <Link href="/monitoring/responses" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-surface-strong"><MessageSquareText className="h-4 w-4" /> Response drafts</Link>
          </div>

          {canManageSources ? (
            <form action={addMonitoringSource} className="mt-6 rounded-lg border border-border bg-surface p-4">
              <h2 className="font-semibold">Add public source</h2>
              <div className="mt-4 space-y-3">
                <Field label="Source name"><input required name="name" placeholder="Public Facebook watch" className="input" /></Field>
                <Field label="Platform"><input required name="platform" placeholder="Facebook, YouTube, X" className="input" /></Field>
                <Field label="Apify task ID"><input required name="apify_task_id" placeholder="Task ID from Apify" className="input" /></Field>
                <Field label="Public query description"><textarea name="query_description" rows={3} placeholder="Public keywords, pages, or hashtags being observed" className="input" /></Field>
                <Field label="Retention (days)"><input required name="retention_days" type="number" min="7" max="90" defaultValue="30" className="input" /></Field>
              </div>
              <button className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground">Add source</button>
            </form>
          ) : null}

          <div className="mt-6 rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-4 py-3"><h2 className="font-semibold">Configured sources</h2></div>
            <div className="divide-y divide-border">
              {sources.map((source) => (
                <div key={source.id} className="px-4 py-4 text-sm">
                  <div className="flex items-start justify-between gap-2"><div><p className="font-medium">{source.name}</p><p className="mt-1 text-xs text-muted-foreground">{source.platform} · {source.retention_days}-day retention</p></div><StatusBadge value={source.active ? "active" : "paused"} /></div>
                  {source.query_description ? <p className="mt-2 text-xs text-muted-foreground">{source.query_description}</p> : null}
                  {canManageSources ? <div className="mt-3 flex flex-wrap gap-3"><form action={toggleMonitoringSource}><input type="hidden" name="source_id" value={source.id} /><input type="hidden" name="active" value={String(!source.active)} /><button className="text-xs font-medium text-accent">{source.active ? "Pause source" : "Activate source"}</button></form><details className="text-xs"><summary className="cursor-pointer font-medium text-accent">Edit</summary><form action={updateMonitoringSource} className="mt-2 space-y-2 rounded-md border border-border bg-background p-2"><input type="hidden" name="source_id" value={source.id} /><input required name="name" defaultValue={source.name} className="input" /><input required name="platform" defaultValue={source.platform} className="input" /><textarea name="query_description" defaultValue={source.query_description ?? ""} className="input" rows={2} /><input required name="retention_days" type="number" min="7" max="90" defaultValue={source.retention_days} className="input" /><button className="rounded border border-border px-2 py-1 font-medium">Save</button></form></details><form action={archiveMonitoringSource}><input type="hidden" name="source_id" value={source.id} /><ConfirmSubmit message="Archive this monitoring source? It will stop appearing in active queues." className="text-xs font-medium text-red-600">Archive</ConfirmSubmit></form></div> : null}
                </div>
              ))}
              {sources.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">No source has been configured yet.</p> : null}
            </div>
          </div>
          {canManageSources ? <form action={updateMonitoringRetention} className="mt-6 rounded-lg border border-border bg-surface p-4"><h2 className="font-semibold">Data retention</h2><p className="mt-1 text-xs leading-5 text-muted-foreground">Incident-linked content is preserved. Audit records are retained separately.</p><div className="mt-4 grid gap-3 sm:grid-cols-3"><Field label="Public content (days)"><input required name="observed_content_days" type="number" min="7" max="365" defaultValue={retention?.observed_content_days ?? 30} className="input" /></Field><Field label="Captured media (days)"><input required name="captured_media_days" type="number" min="7" max="365" defaultValue={retention?.captured_media_days ?? 30} className="input" /></Field><Field label="Transcripts (days)"><input required name="transcript_days" type="number" min="7" max="730" defaultValue={retention?.transcript_days ?? 90} className="input" /></Field></div><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="legal_hold" value="true" defaultChecked={retention?.legal_hold ?? false} /> Pause automated deletion for this workspace</label><button className="mt-4 rounded-md border border-border px-3 py-2 text-sm font-medium">Save retention settings</button></form> : null}
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 py-4 md:px-5"><div className="flex items-center gap-2"><Radio className="h-4 w-4 text-accent" /><h2 className="font-semibold">Public claims</h2></div><p className="mt-1 text-xs text-muted-foreground">Review status is shown on each claim; checkworthiness is only a queueing signal, not a verdict.</p></div>
          <div className="divide-y divide-border">
            {claims.map((claim) => {
              const content = claim.observed_public_content?.[0] ?? null;
              return <article key={claim.id} className="px-4 py-5 md:px-5">
                <div className="flex flex-wrap items-center gap-2"><StatusBadge value={claim.assessment.replaceAll("_", " ")} /><StatusBadge value={claim.review_status.replaceAll("_", " ")} />{typeof claim.checkworthiness_score === "number" ? <StatusBadge value={`${Math.round(claim.checkworthiness_score * 100)}% checkworthiness`} /> : null}</div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{claim.claim_text}</p>
                {claim.claim_subject || claim.claim_type ? <p className="mt-2 text-xs text-muted-foreground">{claim.claim_subject ?? "Unspecified subject"}{claim.claim_type ? ` · ${claim.claim_type.replaceAll("_", " ")}` : ""}</p> : null}
                <p className="mt-3 text-xs text-muted-foreground">{content?.platform ?? "Public source"}{content?.public_handle ? ` · @${content.public_handle}` : ""} · observed {formatDate(claim.created_at)}</p>
                {content?.source_url ? <Link href={content.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent">Open public source <ExternalLink className="h-3 w-3" /></Link> : null}
                {claim.review_status === "pending_review" ? <form action={reviewPublicContentClaim} className="mt-4 rounded-md border border-border bg-background p-3"><input type="hidden" name="claim_id" value={claim.id} /><div className="grid gap-3 sm:grid-cols-2"><Field label="Evidence assessment"><select required name="assessment" defaultValue="insufficient_evidence" className="input"><option value="supported">Supported by evidence</option><option value="contradicted">Contradicted by evidence</option><option value="insufficient_evidence">Insufficient evidence</option><option value="not_checkable">Not a checkable claim</option></select></Field><Field label="Review outcome"><select required name="review_status" defaultValue="reviewed" className="input"><option value="reviewed">Reviewed</option><option value="escalated">Escalate for legal review</option><option value="closed">Close</option></select></Field></div><textarea required name="notes" rows={3} placeholder="What was checked and why this assessment is appropriate." className="input mt-3" /><textarea name="evidence_urls" rows={2} placeholder="Evidence URLs, one per line" className="input mt-3" /><button className="mt-3 inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium"><ShieldAlert className="h-4 w-4" /> Record human review</button></form> : null}
                <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-accent">Edit claim</summary><form action={updatePublicContentClaim} className="mt-2 space-y-2 rounded-md border border-border bg-background p-3"><input type="hidden" name="claim_id" value={claim.id} /><textarea required name="claim_text" defaultValue={claim.claim_text} rows={3} className="input" /><input name="claim_subject" defaultValue={claim.claim_subject ?? ""} placeholder="Claim subject" className="input" /><select name="claim_type" defaultValue={claim.claim_type ?? ""} className="input"><option value="">Unspecified type</option><option value="statistical">Statistical</option><option value="policy_or_programme">Policy or programme</option><option value="event_or_process">Event or process</option><option value="quote_or_attribution">Quote or attribution</option><option value="media_authenticity">Media authenticity</option><option value="other">Other</option></select><button className="rounded-md border border-border px-3 py-2 text-sm font-medium">Save claim</button></form></details>
                <form action={createIncident} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="claim_id" value={claim.id} /><input type="hidden" name="priority" value="medium" /><Field label="Incident title"><input required name="title" defaultValue={`Review: ${claim.claim_text.slice(0, 70)}`} className="w-72 rounded-md border border-border bg-background px-3 py-2 text-sm" /></Field><button className="rounded-md border border-border px-3 py-2 text-sm font-medium">Open incident from claim</button></form>
                <form action={archivePublicContentClaim} className="mt-3"><input type="hidden" name="claim_id" value={claim.id} /><ConfirmSubmit message="Archive this claim? It will leave active review queues but remain in the audit history." className="text-xs font-medium text-red-600">Archive claim</ConfirmSubmit></form>
              </article>;
            })}
            {claims.length === 0 ? <p className="px-5 py-12 text-sm text-muted-foreground">No public-content claims have been imported. Configure a source, then configure its Apify task webhook to call this workspace.</p> : null}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="text-sm font-medium">{label}</span><div className="mt-1.5">{children}</div></label>;
}
