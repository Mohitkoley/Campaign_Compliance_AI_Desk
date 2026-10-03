"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

type DashboardOverview = {
  metrics: {
    creatives: number;
    highRiskReports: number;
    mcmcItems: number;
    evidenceReports: number;
  };
  recentCreatives: Array<{
    title: string;
    status: string;
  }>;
};

const workspaceSections = {
  copilot: "/copilot",
  dashboard: "/dashboard",
  new_creative: "/creatives/new",
  bulk_review: "/creatives/bulk",
  mcmc: "/mcmc",
  mcmc_packets: "/mcmc/packets",
  reports: "/reports",
  evidence: "/evidence",
  evidence_compare: "/evidence/compare",
  complaint_packets: "/evidence/complaints",
  public_monitor: "/monitoring",
  monitoring_triage: "/monitoring/triage",
  monitoring_incidents: "/monitoring/incidents",
  response_drafts: "/monitoring/responses",
  verdict_library: "/monitoring/verdicts",
  vault: "/vault",
  settings: "/settings",
  team_settings: "/settings/team",
  intake_settings: "/settings/intake",
  mcp_settings: "/settings/mcp",
  help: "/help",
  super_admin: "/super-admin",
} as const;

type WorkspaceSection = keyof typeof workspaceSections;

function toolResult(message: string, structuredContent?: Record<string, unknown>) {
  return {
    content: [{ type: "text", text: message }],
    ...(structuredContent ? { structuredContent } : {}),
  };
}

/**
 * Registers only tools that are safe for the signed-in user's current page.
 * Browsers without the experimental WebMCP API simply skip registration.
 */
export function WebMcpTools({
  dashboard,
  isPlatformAdmin,
}: {
  dashboard?: DashboardOverview;
  isPlatformAdmin: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const modelContext = document.modelContext;
    if (!modelContext) return;

    const controller = new AbortController();
    const availableSections = isPlatformAdmin
      ? Object.keys(workspaceSections)
      : Object.keys(workspaceSections).filter(
          (section) => section !== "super_admin",
        );

    const tools: WebMcpTool[] = [
      {
        name: "open_compliance_section",
        title: "Open a workspace section",
        description:
          "Navigate the signed-in compliance workspace to a named section. This does not create, change, or delete any data.",
        inputSchema: {
          type: "object",
          properties: {
            section: {
              type: "string",
              enum: availableSections,
              description: "The workspace section to open.",
            },
          },
          required: ["section"],
          additionalProperties: false,
        },
        annotations: {
          readOnlyHint: false,
          untrustedContentHint: false,
          consequentialHint: false,
        },
        execute: ({ section }) => {
          if (typeof section !== "string" || !availableSections.includes(section)) {
            throw new Error("Choose a section available to the signed-in user.");
          }

          const target = workspaceSections[section as WorkspaceSection];
          const detail = { path: target, label: section.replaceAll("_", " ") };
          if (pathname === "/copilot") {
            window.dispatchEvent(new CustomEvent("compliance-workspace-open", { detail }));
          } else {
            router.push(`/copilot?workflow=${encodeURIComponent(target)}`);
          }
          return toolResult(`Opening ${section.replaceAll("_", " ")} inside the compliance copilot.`, {
            section,
            path: target,
            surface: "copilot_workspace",
          });
        },
      },
      {
        name: "ask_compliance_copilot",
        title: "Ask the compliance copilot",
        description:
          "Open the platform's central AI command center with a request. Use this to inspect workspace data, choose the right workflow, or present a dynamic interface for the user's goal.",
        inputSchema: {
          type: "object",
          properties: {
            prompt: {
              type: "string",
              description: "The task or question to send to the compliance copilot.",
            },
          },
          required: ["prompt"],
          additionalProperties: false,
        },
        annotations: {
          readOnlyHint: false,
          untrustedContentHint: false,
          consequentialHint: false,
        },
        execute: ({ prompt }) => {
          if (typeof prompt !== "string" || !prompt.trim()) {
            throw new Error("Provide a request for the compliance copilot.");
          }
          window.dispatchEvent(new CustomEvent("compliance-ai-command", {
            detail: { prompt: prompt.trim().slice(0, 3000) },
          }));
          return toolResult("Sent the requested task to the compliance copilot.", {
            prompt: prompt.trim().slice(0, 3000),
            page: pathname,
          });
        },
      },
      {
        name: "get_compliance_workspace_capabilities",
        title: "Get workspace capabilities",
        description:
          "List the workflows and destinations available in this signed-in compliance workspace.",
        inputSchema: { type: "object", additionalProperties: false },
        annotations: {
          readOnlyHint: true,
          untrustedContentHint: false,
          consequentialHint: false,
        },
        execute: () => toolResult("Available compliance workflows retrieved.", {
          currentPage: pathname,
          sections: availableSections.map((section) => ({
            id: section,
            path: workspaceSections[section as WorkspaceSection],
          })),
          operationModel: "Workflows open inside the Copilot workspace instead of replacing the conversation.",
          safetyBoundary: "AI output is risk-detection assistance, not legal approval. Mutating workflows require user review and confirmation inside the embedded product workflow.",
        }),
      },
    ];

    if (dashboard) {
      tools.push({
        name: "get_dashboard_overview",
        title: "Get dashboard overview",
        description:
          "Return counts and recent creative statuses visible on this signed-in dashboard. This is risk-detection workflow data, not legal approval.",
        inputSchema: {
          type: "object",
          additionalProperties: false,
        },
        annotations: {
          readOnlyHint: true,
          // Creative titles and statuses can originate from users or external sources.
          untrustedContentHint: true,
          consequentialHint: false,
        },
        execute: () =>
          toolResult("Dashboard overview retrieved.", {
            page: pathname,
            ...dashboard,
          }),
      });
    }

    void Promise.all(
      tools.map((tool) =>
        modelContext.registerTool(tool, { signal: controller.signal }),
      ),
    ).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        console.warn("WebMCP tool registration failed.", error);
      }
    });

    return () => controller.abort();
  }, [dashboard, isPlatformAdmin, pathname, router]);

  return null;
}
