import Link from "next/link";
import { ArrowLeft, ExternalLink, FileText } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { addIncidentNote, archiveIncident, attachIncidentRecord, updateIncidentDetails, updateIncidentStatus } from "../actions";

export const dynamic = "force-dynamic";

type Incident = { id: string; title: string; summary: string | null; status: string; priority: string; opened_at: string; updated_at: string };
type Item = { id: string; entity_type: string; entity_id: string; created_at: string };
type Note = { id: string; author_name: string | null; author_role: string | null; note: string; evidence_urls: string[]; created_at: string };
type EvidenceOption = { id: string; title: string | null; created_at: string };

export default async function IncidentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;
  const [incidentResult, itemsResult, notesResult, evidenceResult, forensicsResult] = await Promise.all([
    context.supabase.from("monitoring_incidents").select("id, title, summary, status, priority, opened_at, updated_at").eq("id", id).maybeSingle<Incident>(),
    context.supabase.from("monitoring_incident_items").select("id, entity_type, entity_id, created_at").eq("incident_id", id).order("created_at", { ascending: true }),
    context.supabase.from("monitoring_case_notes").select("id, author_name, author_role, note, evidence_urls, created_at").eq("incident_id", id).order("created_at", { ascending: true }),
    context.supabase.from("evidence_items").select("id, title, created_at").order("created_at", { ascending: false }).limit(50),
    context.supabase.from("media_forensics_checks").select("id, created_at, evidence_items(title)").order("created_at", { ascending: false }).limit(50),
  ]);
  const incident = incidentResult.data;
  if (!incident) return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/monitoring"><p className="text-sm text-muted-foreground">Incident not found.</p></AppShell>;
  const items = (itemsResult.data ?? []) as Item[];
  const notes = (notesResult.data ?? []) as Note[];
  const evidence = (evidenceResult.data ?? []) as EvidenceOption[];
  const forensics = (forensicsResult.data ?? []) as Array<{ id: string; created_at: string; evidence_items: { title: string | null }[] | { title: string | null } | null }>;

  return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/monitoring">
    <Link href="/monitoring/incidents" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Incidents</Link>
    <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="rounded-lg border border-border bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-accent">Incident</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">{incident.title}</h1></div><div className="flex gap-2"><StatusBadge value={incident.priority} /><StatusBadge value={incident.status} /></div></div>
        {incident.summary ? <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{incident.summary}</p> : null}
        <p className="mt-4 text-xs text-muted-foreground">Opened {formatDate(incident.opened_at)} · Updated {formatDate(incident.updated_at)}</p>
        <section className="mt-7"><h2 className="font-semibold">Linked records</h2><div className="mt-3 divide-y divide-border rounded-md border border-border">{items.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-3 text-sm"><span className="flex items-center gap-2"><FileText className="h-4 w-4 text-muted-foreground" />{item.entity_type.replaceAll("_", " ")}</span><span className="font-mono text-xs text-muted-foreground">{item.entity_id.slice(0, 8)}</span></div>)}{!items.length ? <p className="px-3 py-5 text-sm text-muted-foreground">No evidence records linked yet.</p> : null}</div></section>
        <section className="mt-7"><h2 className="font-semibold">Case notes</h2><div className="mt-3 space-y-3">{notes.map((note) => <article key={note.id} className="rounded-md border border-border bg-background p-3"><p className="whitespace-pre-wrap text-sm leading-6">{note.note}</p><p className="mt-2 text-xs text-muted-foreground">{note.author_name ?? "Reviewer"}{note.author_role ? ` · ${note.author_role}` : ""} · {formatDate(note.created_at)}</p>{note.evidence_urls?.length ? <div className="mt-2 flex flex-wrap gap-2">{note.evidence_urls.map((url) => <Link key={url} href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">Evidence <ExternalLink className="h-3 w-3" /></Link>)}</div> : null}</article>)}{!notes.length ? <p className="text-sm text-muted-foreground">No notes have been added.</p> : null}</div></section>
      </section>
      <aside className="space-y-6"><form action={updateIncidentDetails} className="rounded-lg border border-border bg-surface p-4"><h2 className="font-semibold">Edit case</h2><input type="hidden" name="incident_id" value={incident.id} /><label className="mt-3 block"><span className="text-sm font-medium">Case title</span><input required name="title" defaultValue={incident.title} className="input mt-1.5" /></label><label className="mt-3 block"><span className="text-sm font-medium">Summary</span><textarea name="summary" defaultValue={incident.summary ?? ""} rows={3} className="input mt-1.5" /></label><label className="mt-3 block"><span className="text-sm font-medium">Priority</span><select name="priority" defaultValue={incident.priority} className="input mt-1.5"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label><button className="mt-3 rounded-md border border-border px-3 py-2 text-sm font-medium">Save case</button></form><form action={updateIncidentStatus} className="rounded-lg border border-border bg-surface p-4"><h2 className="font-semibold">Case status</h2><input type="hidden" name="incident_id" value={incident.id} /><label className="mt-3 block"><span className="text-sm font-medium">Move case to</span><select name="status" defaultValue={incident.status} className="input mt-1.5"><option value="open">Open</option><option value="investigating">Investigating</option><option value="awaiting_evidence">Awaiting evidence</option><option value="legal_review">Legal review</option><option value="closed">Closed</option></select></label><button className="mt-3 rounded-md border border-border px-3 py-2 text-sm font-medium">Save status</button></form><form action={attachIncidentRecord} className="rounded-lg border border-border bg-surface p-4"><h2 className="font-semibold">Attach preserved evidence</h2><input type="hidden" name="incident_id" value={incident.id} /><label className="mt-3 block"><span className="text-sm font-medium">Evidence record</span><select name="entity_ref" required className="input mt-1.5"><option value="">Choose a record</option>{evidence.map((row) => <option key={`e-${row.id}`} value={`evidence_item:${row.id}`}>{row.title ?? "Untitled evidence"} · {formatDate(row.created_at)}</option>)}{forensics.map((row) => { const linked = Array.isArray(row.evidence_items) ? row.evidence_items[0] : row.evidence_items; return <option key={`f-${row.id}`} value={`media_forensics_check:${row.id}`}>Forensics: {linked?.title ?? "Untitled media"} · {formatDate(row.created_at)}</option>; })}</select></label><button className="mt-3 rounded-md border border-border px-3 py-2 text-sm font-medium">Attach record</button></form><form action={addIncidentNote} className="rounded-lg border border-border bg-surface p-4"><h2 className="font-semibold">Add note</h2><input type="hidden" name="incident_id" value={incident.id} /><label className="mt-3 block"><span className="text-sm font-medium">Note</span><textarea required name="note" rows={5} placeholder="What was checked, what was found, and what remains." className="input mt-1.5" /></label><label className="mt-3 block"><span className="text-sm font-medium">Evidence URLs</span><textarea name="evidence_urls" rows={3} placeholder="One URL per line" className="input mt-1.5" /></label><button className="mt-3 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground">Add note</button></form><form action={archiveIncident} className="rounded-lg border border-red-200 bg-surface p-4"><h2 className="font-semibold">Archive case</h2><p className="mt-2 text-xs text-muted-foreground">Closes this case and removes it from active queues. Linked evidence remains preserved.</p><input type="hidden" name="incident_id" value={incident.id} /><button className="mt-3 rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-700">Archive incident</button></form></aside>
    </div>
  </AppShell>;
}
