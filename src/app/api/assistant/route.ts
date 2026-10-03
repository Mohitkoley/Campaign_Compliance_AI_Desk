import OpenAI from "openai";
import { NextResponse } from "next/server";

import { getEffectiveAiProviderConfig, normalizeOpenAiBaseUrl } from "@/lib/ai/provider-config";
import type { AssistantReply } from "@/lib/ai/workspace-assistant-types";
import { getCurrentUserContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

const routes = [
  ["Dashboard", "/dashboard"],
  ["New creative review", "/creatives/new"],
  ["Bulk creative review", "/creatives/bulk"],
  ["MCMC workspace", "/mcmc"],
  ["MCMC packets", "/mcmc/packets"],
  ["Reports", "/reports"],
  ["Evidence", "/evidence"],
  ["Compare evidence", "/evidence/compare"],
  ["Complaint packets", "/evidence/complaints"],
  ["Public monitor", "/monitoring"],
  ["Triage queue", "/monitoring/triage"],
  ["Incidents", "/monitoring/incidents"],
  ["Response drafts", "/monitoring/responses"],
  ["Verdict library", "/monitoring/verdicts"],
  ["Evidence vault", "/vault"],
  ["Settings", "/settings"],
  ["Team settings", "/settings/team"],
  ["Intake settings", "/settings/intake"],
  ["MCP connections", "/settings/mcp"],
  ["Help", "/help"],
] as const;

function safeHref(value: unknown) {
  if (typeof value !== "string") return undefined;
  return value.startsWith("/") && !value.startsWith("//") ? value : undefined;
}

function sanitizeReply(value: unknown): AssistantReply | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.message !== "string") return null;

  const actions = Array.isArray(candidate.actions)
    ? candidate.actions.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const action = item as Record<string, unknown>;
        const href = safeHref(action.href);
        if (typeof action.label !== "string" || !href) return [];
        return [{
          label: action.label.slice(0, 60),
          href,
          style: action.style === "primary" ? "primary" as const : "secondary" as const,
        }];
      }).slice(0, 4)
    : undefined;

  const suggestedPrompts = Array.isArray(candidate.suggestedPrompts)
    ? candidate.suggestedPrompts.filter((item): item is string => typeof item === "string").slice(0, 3)
    : undefined;

  // UI is generated from trusted workspace data but its links are still constrained
  // to local routes before being sent to the browser.
  let ui = candidate.ui as AssistantReply["ui"];
  if (ui?.type === "record_list") {
    ui = {
      ...ui,
      items: Array.isArray(ui.items)
        ? ui.items.slice(0, 8).map((item) => ({ ...item, href: safeHref(item.href) }))
        : [],
    };
  } else if (ui?.type === "action_grid") {
    ui = {
      ...ui,
      items: Array.isArray(ui.items)
        ? ui.items.flatMap((item) => {
            const href = safeHref(item.href);
            return href ? [{ ...item, href }] : [];
          }).slice(0, 6)
        : [],
    };
  } else if (ui?.type !== "metric_grid" && ui?.type !== "alert") {
    ui = undefined;
  }

  return {
    message: candidate.message.slice(0, 1600),
    ui,
    actions,
    suggestedPrompts,
  };
}

function fallbackReply(prompt: string, snapshot: WorkspaceSnapshot): AssistantReply {
  const query = prompt.toLowerCase();
  if (/dashboard|overview|status|summary|how are we doing|metrics/.test(query)) {
    return {
      message: "Here is the current workspace snapshot. I can take you directly to any queue that needs attention.",
      ui: {
        type: "metric_grid",
        title: "Live workspace",
        items: [
          { label: "Creatives", value: String(snapshot.counts.creatives) },
          { label: "High risk", value: String(snapshot.counts.highRisk) },
          { label: "MCMC items", value: String(snapshot.counts.mcmc) },
          { label: "Open incidents", value: String(snapshot.counts.incidents) },
        ],
      },
      actions: [{ label: "Open dashboard", href: "/dashboard", style: "primary" }],
    };
  }

  if (/new|upload|review|check.*creative|creative.*check/.test(query)) {
    return {
      message: "I’ll open the AI-assisted creative intake. Add copy or media there and the platform will run the compliance review.",
      ui: {
        type: "action_grid",
        title: "Choose an intake",
        items: [
          { label: "Review one creative", href: "/creatives/new", style: "primary" },
          { label: "Review a batch", href: "/creatives/bulk" },
        ],
      },
    };
  }

  if (/incident|triage|monitor/.test(query)) {
    return {
      message: `There are ${snapshot.counts.incidents} open monitoring incidents. Use triage to prioritize them or open the full incident queue.`,
      actions: [
        { label: "Open triage", href: "/monitoring/triage", style: "primary" },
        { label: "View incidents", href: "/monitoring/incidents" },
      ],
    };
  }

  if (/mcmc|certificate|certification/.test(query)) {
    return {
      message: "The MCMC workspace manages review items and submission-ready packets. AI output remains advisory and requires human approval.",
      actions: [
        { label: "Open MCMC", href: "/mcmc", style: "primary" },
        { label: "View packets", href: "/mcmc/packets" },
      ],
    };
  }

  return {
    message: "I can operate the compliance workspace with you—review creatives, surface risk, open monitoring queues, assemble evidence, or prepare MCMC work. Tell me the outcome you want.",
    ui: {
      type: "action_grid",
      title: "Common workflows",
      items: routes.slice(0, 6).map(([label, href], index) => ({
        label,
        href,
        style: index === 1 ? "primary" : "secondary",
      })),
    },
    suggestedPrompts: ["Show my risk overview", "Review a new creative", "Open the incident triage queue"],
  };
}

type WorkspaceSnapshot = {
  counts: { creatives: number; highRisk: number; mcmc: number; incidents: number; evidence: number };
  recentCreatives: Array<{ id: string; title: string; status: string; created_at: string }>;
  highRiskItems: Array<{ creative_id: string; risk_level: string; created_at: string }>;
};

async function getWorkspaceSnapshot(context: Awaited<ReturnType<typeof getCurrentUserContext>>): Promise<WorkspaceSnapshot> {
  if (!context.configured || !context.supabase || !context.user || !context.profile) {
    throw new Error("Unauthorized");
  }

  const [creatives, analyses, mcmc, incidents, evidence] = await Promise.all([
    context.supabase.from("creatives").select("id, title, status, created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(6),
    context.supabase.from("analysis_results").select("creative_id, risk_level, created_at", { count: "exact" }).eq("risk_level", "high").order("created_at", { ascending: false }).limit(6),
    context.supabase.from("mcmc_items").select("id", { count: "exact", head: true }),
    context.supabase.from("monitoring_incidents").select("id", { count: "exact", head: true }).neq("status", "closed").is("archived_at", null),
    context.supabase.from("evidence_items").select("id", { count: "exact", head: true }),
  ]);

  return {
    counts: {
      creatives: creatives.count ?? creatives.data?.length ?? 0,
      highRisk: analyses.count ?? analyses.data?.length ?? 0,
      mcmc: mcmc.count ?? 0,
      incidents: incidents.count ?? 0,
      evidence: evidence.count ?? 0,
    },
    recentCreatives: (creatives.data ?? []).map((item) => ({
      id: String(item.id),
      title: String(item.title ?? "Untitled creative"),
      status: String(item.status ?? "unknown"),
      created_at: String(item.created_at),
    })),
    highRiskItems: (analyses.data ?? []).map((item) => ({
      creative_id: String(item.creative_id),
      risk_level: String(item.risk_level),
      created_at: String(item.created_at),
    })),
  };
}

export async function POST(request: Request) {
  const context = await getCurrentUserContext();
  if (!context.configured || !context.user || !context.profile) {
    return NextResponse.json({ error: "Sign in to use the AI command center." }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as { message?: unknown; pathname?: unknown } | null;
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 3000) : "";
  if (!message) return NextResponse.json({ error: "Enter a request." }, { status: 400 });

  const snapshot = await getWorkspaceSnapshot(context);
  const config = await getEffectiveAiProviderConfig();
  if (!config) return NextResponse.json(fallbackReply(message, snapshot));

  try {
    const client = new OpenAI({ apiKey: config.apiKey, baseURL: normalizeOpenAiBaseUrl(config.baseUrl) });
    const response = await client.chat.completions.create({
      model: config.analysisModel,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are the command center for Campaign Compliance AI Desk. Help authenticated users operate the product and understand their own workspace data. You detect risk; never claim legal approval. Never invent records or counts. Never provide voter manipulation, identity targeting, spam, evasion, or deceptive-media help.\n\nReturn ONLY JSON: {"message": string, "ui"?: {"type":"metric_grid","title"?:string,"items":[{"label":string,"value":string,"detail"?:string}]} | {"type":"record_list","title"?:string,"items":[{"title":string,"subtitle"?:string,"badge"?:string,"href"?:string}]} | {"type":"alert","title":string,"detail":string,"tone"?:"info"|"warning"|"danger"|"success"} | {"type":"action_grid","title"?:string,"items":[{"label":string,"href":string,"style"?:"primary"|"secondary"}]}, "actions"?: [{"label":string,"href":string,"style"?:"primary"|"secondary"}], "suggestedPrompts"?: string[]}. Use only the allowed routes. Prefer a UI when structured information helps. Do not perform mutations; route the user to a workflow where they can review and confirm.\n\nAllowed routes:\n${routes.map(([label, href]) => `${label}: ${href}`).join("\n")}`,
        },
        {
          role: "user",
          content: `Current page: ${typeof body?.pathname === "string" ? body.pathname : "/dashboard"}\nRole: ${context.profile.role}\nWorkspace snapshot: ${JSON.stringify(snapshot)}\n\nRequest: ${message}`,
        },
      ],
    });

    const raw = response.choices[0]?.message?.content;
    const reply = raw ? sanitizeReply(JSON.parse(raw)) : null;
    return NextResponse.json(reply ?? fallbackReply(message, snapshot));
  } catch (error) {
    console.error("Workspace assistant failed; using deterministic fallback.", error);
    return NextResponse.json(fallbackReply(message, snapshot));
  }
}
