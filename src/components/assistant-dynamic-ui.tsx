"use client";

import { ArrowRight, BarChart3, Layers3 } from "lucide-react";

import type { AssistantAction, AssistantUi } from "@/lib/ai/workspace-assistant-types";
import { cn } from "@/lib/utils";

type OpenWorkflow = (href: string, label: string) => void;

export function AssistantActions({ actions, onOpen }: { actions: AssistantAction[]; onOpen?: OpenWorkflow }) {
  return <div className="flex flex-wrap gap-2">{actions.map((action) => <button type="button" key={`${action.href}-${action.label}`} onClick={() => onOpen ? onOpen(action.href, action.label) : window.location.assign(action.href)} className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition hover:-translate-y-0.5", action.style === "primary" ? "bg-accent text-accent-foreground shadow-sm" : "border border-border bg-surface hover:border-accent/40")}>{action.label}<ArrowRight className="h-3.5 w-3.5" /></button>)}</div>;
}

export function AssistantDynamicUi({ ui, onOpen }: { ui: AssistantUi; onOpen?: OpenWorkflow }) {
  if (ui.type === "metric_grid") return <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm"><div className="mb-4 flex items-center gap-2"><BarChart3 className="h-4 w-4 text-accent" /><h3 className="text-sm font-semibold">{ui.title ?? "Live overview"}</h3></div><div className="grid grid-cols-2 gap-3">{ui.items.slice(0, 8).map((item) => <div key={item.label} className="rounded-xl border border-border/70 bg-background p-4"><p className="text-2xl font-semibold tracking-tight">{item.value}</p><p className="mt-1 text-xs font-medium text-muted-foreground">{item.label}</p>{item.detail && <p className="mt-2 text-[11px] leading-4 text-muted-foreground">{item.detail}</p>}</div>)}</div></section>;

  if (ui.type === "record_list") return <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm"><div className="flex items-center gap-2 border-b border-border px-4 py-3.5"><Layers3 className="h-4 w-4 text-accent" /><h3 className="text-sm font-semibold">{ui.title ?? "Results"}</h3></div><div className="divide-y divide-border">{ui.items.map((item, index) => { const content = <><div className="min-w-0"><p className="truncate text-sm font-medium">{item.title}</p>{item.subtitle && <p className="mt-1 truncate text-xs text-muted-foreground">{item.subtitle}</p>}</div>{item.badge && <span className="shrink-0 rounded-full bg-surface-strong px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide">{item.badge}</span>}</>; return item.href ? <button type="button" key={`${item.title}-${index}`} onClick={() => onOpen ? onOpen(item.href!, item.title) : window.location.assign(item.href!)} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-surface-strong">{content}</button> : <div key={`${item.title}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3.5">{content}</div>; })}</div></section>;

  if (ui.type === "alert") return <section className={cn("rounded-2xl border p-4 shadow-sm", ui.tone === "danger" ? "border-red-200 bg-red-50 text-red-950" : ui.tone === "warning" ? "border-amber-200 bg-amber-50 text-amber-950" : ui.tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-blue-200 bg-blue-50 text-blue-950")}><p className="text-sm font-semibold">{ui.title}</p><p className="mt-1.5 text-xs leading-5 opacity-80">{ui.detail}</p></section>;

  return <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm"><h3 className="mb-3 text-sm font-semibold">{ui.title ?? "Next actions"}</h3><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{ui.items.map((item) => <button type="button" key={`${item.href}-${item.label}`} onClick={() => onOpen ? onOpen(item.href, item.label) : window.location.assign(item.href)} className={cn("group rounded-xl border p-3 text-left text-sm font-medium transition hover:-translate-y-0.5 hover:shadow-sm", item.style === "primary" ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background hover:border-accent/40")}>{item.label}<ArrowRight className="mt-4 h-4 w-4 transition group-hover:translate-x-0.5" /></button>)}</div></section>;
}
