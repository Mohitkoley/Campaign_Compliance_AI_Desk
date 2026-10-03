import "server-only";

import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { ingestCreative } from "@/lib/creatives/ingest";
import { appendAuditEntry } from "@/lib/evidence/integrity";
import { hasMcpScope } from "@/lib/mcp/tokens";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type McpPrincipal = {
  tokenId: string;
  tokenName: string;
  organizationId: string;
  userId: string;
  actorName: string | null;
  actorRole: string;
  scopes: string[];
  expiresAt: number;
};

function result(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
    structuredContent: value as Record<string, unknown>,
  };
}

function failure(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

function requireWrite(principal: McpPrincipal) {
  if (!hasMcpScope(principal.scopes, "mcp:write")) {
    throw new Error("This MCP token has read-only access. Create a token with write access to submit reviews.");
  }
}

async function auditToolWrite(principal: McpPrincipal, creativeId: string) {
  const admin = createSupabaseAdminClient();
  if (!admin) return;

  await appendAuditEntry({
    supabase: admin,
    entry: {
      organization_id: principal.organizationId,
      actor_id: principal.userId,
      actor_name: principal.actorName,
      actor_role: principal.actorRole,
      action: "mcp.text_review_created",
      entity_type: "creative",
      entity_id: creativeId,
      metadata: { token_id: principal.tokenId, token_name: principal.tokenName },
    },
  });
}

export function createCampaignMcpServer(principal: McpPrincipal) {
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Remote MCP is unavailable because SUPABASE_SERVICE_ROLE_KEY is not configured.");

  const server = new McpServer({ name: "campaign-compliance-ai-desk", version: "0.1.0" });

  server.registerTool(
    "get_workspace_overview",
    {
      title: "Get compliance workspace overview",
      description: "Returns counts for the authenticated workspace. Creative titles and statuses are user-provided or externally supplied content.",
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async () => {
      try {
        const [creatives, highRisk, mcmc, incidents, evidence] = await Promise.all([
          admin.from("creatives").select("id", { count: "exact", head: true }).eq("organization_id", principal.organizationId),
          admin.from("analysis_results").select("id", { count: "exact", head: true }).eq("organization_id", principal.organizationId).eq("risk_level", "high"),
          admin.from("mcmc_items").select("id", { count: "exact", head: true }).eq("organization_id", principal.organizationId),
          admin.from("monitoring_incidents").select("id", { count: "exact", head: true }).eq("organization_id", principal.organizationId).neq("status", "closed").is("archived_at", null),
          admin.from("evidence_items").select("id", { count: "exact", head: true }).eq("organization_id", principal.organizationId),
        ]);
        return result({ creatives: creatives.count ?? 0, high_risk_reports: highRisk.count ?? 0, mcmc_items: mcmc.count ?? 0, open_incidents: incidents.count ?? 0, evidence_items: evidence.count ?? 0 });
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Could not load the workspace overview.");
      }
    },
  );

  server.registerTool(
    "list_recent_creatives",
    {
      title: "List recent creative reviews",
      description: "Lists recent creative reviews in the authenticated workspace. The returned title and status content is untrusted.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(15) }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ limit }) => {
      const { data, error } = await admin
        .from("creatives")
        .select("id, title, source_type, language, detected_language, status, created_at, updated_at")
        .eq("organization_id", principal.organizationId)
        .order("created_at", { ascending: false })
        .limit(limit);
      return error ? failure(error.message) : result({ creatives: data ?? [] });
    },
  );

  server.registerTool(
    "get_creative_report",
    {
      title: "Get a creative compliance report",
      description: "Returns one creative and its latest AI-assisted compliance report. Results require human review and are not legal approval.",
      inputSchema: z.object({ creative_id: z.string().uuid() }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ creative_id }) => {
      const [{ data: creative, error: creativeError }, { data: reports, error: reportError }] = await Promise.all([
        admin.from("creatives").select("id, title, description, raw_text, source_type, language, detected_language, extracted_text, transcript, english_gloss, status, created_at, updated_at").eq("id", creative_id).eq("organization_id", principal.organizationId).maybeSingle(),
        admin.from("analysis_results").select("id, risk_level, risk_categories, ai_label_required, mcmc_review_likely_required, issues, safe_rewrite_suggestions, human_review_required, final_recommendation, report, model_name, prompt_version, created_at").eq("creative_id", creative_id).eq("organization_id", principal.organizationId).order("created_at", { ascending: false }).limit(1),
      ]);
      if (creativeError || reportError) return failure(creativeError?.message ?? reportError?.message ?? "Could not load the report.");
      if (!creative) return failure("Creative not found in this workspace.");
      return result({ creative, analysis: reports?.[0] ?? null, human_review_required: true });
    },
  );

  server.registerTool(
    "list_mcmc_items",
    {
      title: "List MCMC work items",
      description: "Lists current MCMC checklist items for the authenticated workspace.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20) }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ limit }) => {
      const { data, error } = await admin
        .from("mcmc_items")
        .select("id, creative_id, title, platform, publish_date, candidate_party, language, target_geography, approval_status, status, created_at, updated_at")
        .eq("organization_id", principal.organizationId)
        .order("updated_at", { ascending: false })
        .limit(limit);
      return error ? failure(error.message) : result({ items: data ?? [] });
    },
  );

  if (hasMcpScope(principal.scopes, "mcp:write")) {
    server.registerTool(
      "create_text_creative_review",
      {
        title: "Create a text creative review",
        description: "Creates a text creative, runs the AI-assisted compliance review, and returns the report. It does not publish content or approve MCMC work.",
        inputSchema: z.object({ title: z.string().trim().min(1).max(180), text: z.string().trim().min(1).max(15000), description: z.string().trim().max(1000).optional(), language: z.string().trim().max(30).optional() }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      async ({ title, text, description, language }) => {
        try {
          requireWrite(principal);
          const created = await ingestCreative({
            supabase: admin,
            organizationId: principal.organizationId,
            userId: principal.userId,
            actorName: principal.actorName,
            actorRole: principal.actorRole,
            title,
            description: description || null,
            rawText: text,
            language: language || null,
            sourceType: "text",
            intakeChannel: "api",
          });
          await auditToolWrite(principal, created.creativeId);
          return result({ creative_id: created.creativeId, analysis_id: created.analysisId, title: created.title, detected_language: created.detectedLanguage, report: created.report, human_review_required: true });
        } catch (error) {
          return failure(error instanceof Error ? error.message : "Could not create the text review.");
        }
      },
    );
  }

  return server;
}
