import Link from "next/link";
import { BellRing, GitCompareArrows, LayoutList, MessageSquareText, PlusCircle, TrendingUp } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { createIncident, reviewMonitoringMatch } from "../incidents/actions";
import { createResponseDraft } from "../verdicts/actions";

export const dynamic = "force-dynamic";

type Match = { id: string; content_one_id: string; content_two_id: string; match_method: string; score: number; created_at: string };
type Content = { id: string; caption: string | null; source_url: string | null; public_handle: string | null; platform: string; observed_at: string };
type VerdictMatch = { verdict_id: string; claim_id: string; monitoring_verdicts: { canonical_claim: string; verdict: string }[] | { canonical_claim: string; verdict: string } | null };
type NarrativeClaim = { id: string; observed_public_content: { platform: string; public_handle: string | null; observed_at: string }[] | null };

export default async function MonitoringTriagePage() {
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;
  const [metricsResult, matchesResult, verdictMatchesResult] = await Promise.all([
    context.supabase.rpc("monitoring_triage_counts", { p_organization_id: context.profile.organization_id }),
    context.supabase.from("monitoring_matches").select("id, content_one_id, content_two_id, match_method, score, created_at").eq("match_status", "suggested").order("created_at", { ascending: false }).limit(30),
    context.supabase.from("monitoring_verdict_matches").select("verdict_id, claim_id, monitoring_verdicts(canonical_claim, verdict)").eq("match_status", "confirmed").order("created_at", { ascending: false }).limit(150),
  ]);
  const matches = (matchesResult.data ?? []) as Match[];
  const metricsRow = (metricsResult.data?.[0] ?? {
    new_public_posts: 0,
    pending_claims: 0,
    suggested_matches: 0,
    open_incidents: 0,
  }) as { new_public_posts: number; pending_claims: number; suggested_matches: number; open_incidents: number };
  const contentIds = Array.from(new Set(matches.flatMap((match) => [match.content_one_id, match.content_two_id])));
  const { data: contentRows } = contentIds.length ? await context.supabase.from("observed_public_content").select("id, caption, source_url, public_handle, platform, observed_at").in("id", contentIds) : { data: [] };
  const contentById = new Map(((contentRows ?? []) as Content[]).map((content) => [content.id, content]));
  const metrics = [
    { label: "New public posts", value: metricsRow.new_public_posts }, { label: "Claims awaiting review", value: metricsRow.pending_claims }, { label: "Repeat suggestions", value: metricsRow.suggested_matches }, { label: "Open incidents", value: metricsRow.open_incidents },
  ];
  const verdictMatches = (verdictMatchesResult.data ?? []) as VerdictMatch[];
  const verdictClaimIds = verdictMatches.map((match) => match.claim_id);
  const { data: narrativeClaimRows } = verdictClaimIds.length ? await context.supabase.from("public_content_claims").select("id, observed_public_content(platform, public_handle, observed_at)").in("id", verdictClaimIds) : { data: [] };
  const narrativeClaims = new Map(((narrativeClaimRows ?? []) as NarrativeClaim[]).map((claim) => [claim.id, claim]));
  const narratives = Array.from(new Map(verdictMatches.map((match) => {
    const verdict = Array.isArray(match.monitoring_verdicts) ? match.monitoring_verdicts[0] : match.monitoring_verdicts;
    return [match.verdict_id, { verdictId: match.verdict_id, claim: verdict?.canonical_claim ?? "Reviewed narrative", verdict: verdict?.verdict ?? "unverified", matches: verdictMatches.filter((candidate) => candidate.verdict_id === match.verdict_id) }];
  })).values()).slice(0, 8);

  return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/monitoring">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-accent">Triage</p><h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Review what needs attention first</h1></div><div className="flex flex-wrap gap-2"><Link href="/monitoring/incidents" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium"><LayoutList className="h-4 w-4" /> Incidents</Link><Link href="/monitoring/responses" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium"><MessageSquareText className="h-4 w-4" /> Response drafts</Link><Link href="/settings/intake" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium"><BellRing className="h-4 w-4" /> Alerts</Link></div></div>
    <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((metric) => <div key={metric.label} className="rounded-lg border border-border bg-surface p-4"><p className="text-sm text-muted-foreground">{metric.label}</p><p className="mt-2 text-3xl font-semibold">{metric.value}</p></div>)}</div>
    <section className="mt-6 rounded-lg border border-border bg-surface"><div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4"><div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-accent" /><h2 className="font-semibold">Narrative spread</h2></div><Link href="/monitoring/verdicts" className="text-sm font-medium text-accent">Verdict library</Link></div><div className="divide-y divide-border">{narratives.map((narrative) => { const claims = narrative.matches.map((match) => narrativeClaims.get(match.claim_id)).filter(Boolean) as NarrativeClaim[]; const platforms = Array.from(new Set(claims.flatMap((claim) => claim.observed_public_content?.map((content) => content.platform) ?? []))); const accounts = new Set(claims.flatMap((claim) => claim.observed_public_content?.map((content) => content.public_handle).filter(Boolean) ?? [])).size; const latest = claims.flatMap((claim) => claim.observed_public_content?.map((content) => content.observed_at) ?? []).sort().at(-1); const firstMatch = narrative.matches[0]; return <article key={narrative.verdictId} className="px-4 py-4"><div className="flex flex-wrap items-center gap-2"><StatusBadge value={narrative.verdict.replaceAll("_", " ")} /><StatusBadge value={`${claims.length} confirmed public instance${claims.length === 1 ? "" : "s"}`} /></div><p className="mt-2 text-sm font-medium">{narrative.claim}</p><p className="mt-2 text-xs text-muted-foreground">Platforms: {platforms.join(", ") || "not recorded"} · Public accounts observed: {accounts} · Latest observed: {latest ? formatDate(latest) : "not recorded"}</p><form action={createResponseDraft} className="mt-3"><input type="hidden" name="verdict_id" value={narrative.verdictId} /><input type="hidden" name="claim_id" value={firstMatch.claim_id} /><button className="rounded-md border border-border px-3 py-2 text-sm font-medium">Create cited response draft</button></form></article>; })}{!narratives.length ? <p className="px-5 py-10 text-sm text-muted-foreground">Confirmed verdict matches will appear here as a reviewer-approved narrative timeline. Suggested matches are not counted as spread.</p> : null}</div></section>
    <section className="mt-6 rounded-lg border border-border bg-surface"><div className="flex items-center gap-2 border-b border-border px-4 py-4"><GitCompareArrows className="h-4 w-4 text-accent" /><h2 className="font-semibold">Suggested repeat matches</h2></div><div className="divide-y divide-border">{matches.map((match) => { const first = contentById.get(match.content_one_id); const second = contentById.get(match.content_two_id); return <article key={match.id} className="px-4 py-5"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><StatusBadge value={match.match_method.replaceAll("_", " ")} /><StatusBadge value={`${Math.round(match.score * 100)}% match`} /></div><span className="text-xs text-muted-foreground">{formatDate(match.created_at)}</span></div><div className="mt-3 grid gap-3 md:grid-cols-2"><ContentCard content={first} /><ContentCard content={second} /></div><div className="mt-4 flex flex-wrap gap-2"><form action={reviewMonitoringMatch}><input type="hidden" name="match_id" value={match.id} /><input type="hidden" name="match_status" value="confirmed" /><button className="rounded-md border border-border px-3 py-2 text-sm font-medium">Confirm relationship</button></form><form action={reviewMonitoringMatch}><input type="hidden" name="match_id" value={match.id} /><input type="hidden" name="match_status" value="rejected" /><button className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground">Reject</button></form><form action={createIncident} className="flex gap-2"><input type="hidden" name="match_id" value={match.id} /><input type="hidden" name="priority" value="medium" /><input required name="title" defaultValue="Repeated public content requires review" className="w-64 rounded-md border border-border bg-background px-3 py-2 text-sm" /><button className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground"><PlusCircle className="h-4 w-4" /> Open incident</button></form></div></article>; })}{!matches.length ? <p className="px-5 py-12 text-sm text-muted-foreground">No repeat suggestions yet. New imports are checked against prior public content automatically.</p> : null}</div></section>
  </AppShell>;
}

function ContentCard({ content }: { content?: Content }) {
  if (!content) return <div className="rounded-md border border-border bg-background p-3 text-sm text-muted-foreground">Content record unavailable.</div>;
  return <div className="rounded-md border border-border bg-background p-3"><p className="line-clamp-4 whitespace-pre-wrap text-sm">{content.caption ?? "No caption captured"}</p><p className="mt-2 text-xs text-muted-foreground">{content.platform}{content.public_handle ? ` · @${content.public_handle}` : ""} · {formatDate(content.observed_at)}</p>{content.source_url ? <Link href={content.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium text-accent">Open source</Link> : null}</div>;
}
