import Link from "next/link";
import { FolderPlus, ListTree } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { createIncident } from "./actions";

export const dynamic = "force-dynamic";

type Incident = { id: string; title: string; summary: string | null; status: string; priority: string; updated_at: string; opened_at: string };

export default async function IncidentsPage() {
  const context = await requireUser();
  if (!context.configured) return <SetupNotice />;
  const { data } = await context.supabase
    .from("monitoring_incidents")
    .select("id, title, summary, status, priority, updated_at, opened_at")
    .is("archived_at", null)
    .order("updated_at", { ascending: false });
  const incidents = (data ?? []) as Incident[];

  return <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/monitoring">
    <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
      <section>
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">Incident cases</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Organize evidence around one issue</h1>
        <p className="mt-3 text-sm text-muted-foreground">A case groups public posts, claims, media checks, and reviewer notes around one reviewable issue.</p>
        <form action={createIncident} className="mt-6 rounded-lg border border-border bg-surface p-4">
          <h2 className="font-semibold">Open incident</h2>
          <label className="mt-4 block"><span className="text-sm font-medium">Title</span><input required name="title" placeholder="Repeated claim about..." className="input mt-1.5" /></label>
          <label className="mt-3 block"><span className="text-sm font-medium">Summary</span><textarea name="summary" rows={4} placeholder="What has been observed and what needs review." className="input mt-1.5" /></label>
          <label className="mt-3 block"><span className="text-sm font-medium">Priority</span><select name="priority" defaultValue="medium" className="input mt-1.5"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          <button className="mt-4 inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"><FolderPlus className="h-4 w-4" /> Open incident</button>
        </form>
      </section>
      <section className="rounded-lg border border-border bg-surface">
        <div className="flex items-center gap-2 border-b border-border px-4 py-4 md:px-5"><ListTree className="h-4 w-4 text-accent" /><h2 className="font-semibold">All incidents</h2></div>
        <div className="divide-y divide-border">
          {incidents.map((incident) => <Link key={incident.id} href={`/monitoring/incidents/${incident.id}`} className="block px-4 py-5 hover:bg-surface-strong md:px-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium">{incident.title}</h3><p className="mt-1 text-xs text-muted-foreground">Opened {formatDate(incident.opened_at)} · Updated {formatDate(incident.updated_at)}</p></div><div className="flex gap-2"><StatusBadge value={incident.priority} /><StatusBadge value={incident.status} /></div></div>
            {incident.summary ? <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{incident.summary}</p> : null}
          </Link>)}
          {!incidents.length ? <p className="px-5 py-12 text-sm text-muted-foreground">No incidents yet. Open one here or from a repeated-content match in Triage.</p> : null}
        </div>
      </section>
    </div>
  </AppShell>;
}
