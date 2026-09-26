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
  dashboard: "/dashboard",
  new_creative: "/creatives/new",
  mcmc: "/mcmc",
  reports: "/reports",
  evidence: "/evidence",
  vault: "/vault",
  settings: "/settings",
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
          router.push(target);
          return toolResult(`Opening ${section.replaceAll("_", " ")}.`, {
            section,
            path: target,
          });
        },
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
