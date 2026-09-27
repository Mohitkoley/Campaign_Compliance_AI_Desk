import { NextResponse, type NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";

import {
  fetchApifyDataset,
  isValidMonitoringWebhookSecret,
  normalizeApifyItem,
  type ApifyWebhookPayload,
} from "@/lib/monitoring/apify";
import { captionHash, normalizeCaption, recordRepeatCandidates } from "@/lib/monitoring/repeat-detection";
import { extractClaimIntelligence, suggestVerdictMatches } from "@/lib/monitoring/claim-intelligence";
import { dispatchNotifications } from "@/lib/notifications/dispatch";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type MonitoringSource = { id: string; organization_id: string; platform: string; apify_task_id: string };

/**
 * Receives an Apify run completion webhook. Configure the webhook with an
 * Authorization header of `Bearer <APIFY_WEBHOOK_SECRET>`. The handler only
 * accepts datasets belonging to a configured, active organization source.
 */
export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  const secret = authorization?.replace(/^Bearer\s+/i, "") ?? request.headers.get("x-monitoring-webhook-secret");
  if (!isValidMonitoringWebhookSecret(secret)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let payload: ApifyWebhookPayload;
  try {
    payload = (await request.json()) as ApifyWebhookPayload;
  } catch {
    return new NextResponse("Malformed payload", { status: 400 });
  }

  const resource: NonNullable<ApifyWebhookPayload["resource"]> = payload.resource ?? {
    actorTaskId: payload.actorTaskId,
    defaultDatasetId: payload.defaultDatasetId,
  };
  if (resource.status && resource.status !== "SUCCEEDED") {
    return NextResponse.json({ ignored: "run_not_succeeded" });
  }
  if (!resource.actorTaskId || !resource.defaultDatasetId) {
    return new NextResponse("Expected actorTaskId and defaultDatasetId", { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return new NextResponse("Service role key is not configured.", { status: 503 });

  const { data: source } = await admin
    .from("monitoring_sources")
    .select("id, organization_id, platform, apify_task_id")
    .eq("apify_task_id", resource.actorTaskId)
    .eq("active", true)
    .maybeSingle<MonitoringSource>();
  if (!source) return NextResponse.json({ ignored: "unregistered_task" });

  const { data: existingRun } = await admin
    .from("monitoring_ingestion_runs")
    .select("id, status")
    .eq("organization_id", source.organization_id)
    .eq("dataset_id", resource.defaultDatasetId)
    .maybeSingle<{ id: string; status: string }>();
  if (existingRun) return NextResponse.json({ ignored: "duplicate_dataset", status: existingRun.status });

  const { data: ingestionRun, error: ingestionRunError } = await admin
    .from("monitoring_ingestion_runs")
    .insert({
      organization_id: source.organization_id,
      monitoring_source_id: source.id,
      actor_task_id: resource.actorTaskId,
      dataset_id: resource.defaultDatasetId,
    })
    .select("id")
    .single<{ id: string }>();
  if (ingestionRunError || !ingestionRun) {
    if (ingestionRunError?.code === "23505") return NextResponse.json({ ignored: "duplicate_dataset" });
    Sentry.captureException(ingestionRunError ?? new Error("Unable to create monitoring ingestion run"));
    return new NextResponse("Unable to create ingestion run.", { status: 503 });
  }

  let items: unknown[];
  try {
    items = await fetchApifyDataset(resource.defaultDatasetId);
  } catch (error) {
    Sentry.captureException(error, { tags: { subsystem: "apify-monitoring", operation: "fetch_dataset" } });
    await admin.from("monitoring_ingestion_runs").update({ status: "failed", error_message: error instanceof Error ? error.message : "Dataset fetch failed", completed_at: new Date().toISOString() }).eq("id", ingestionRun.id);
    return new NextResponse("Unable to fetch Apify dataset.", { status: 502 });
  }
  // Retention is enforced on every successful import. Only the minimized
  // observation records are removed; the append-only audit event remains as a
  // record that the scheduled retention policy ran.
  const { data: sourceRetention } = await admin
    .from("monitoring_sources")
    .select("retention_days")
    .eq("id", source.id)
    .single<{ retention_days: number }>();
  const cutoff = new Date(
    Date.now() - (sourceRetention?.retention_days ?? 30) * 24 * 60 * 60 * 1000,
  ).toISOString();
  const { count: expired } = await admin
    .from("observed_public_content")
    .delete({ count: "exact" })
    .eq("monitoring_source_id", source.id)
    .lt("observed_at", cutoff);
  let stored = 0;
  let claimsExtracted = 0;
  let matchesFound = 0;
  let verdictSuggestions = 0;
  for (const item of items) {
    const normalized = normalizeApifyItem(item);
    if (!normalized) continue;
    const normalizedCaption = normalizeCaption(normalized.caption);
    const normalizedCaptionHash = captionHash(normalizedCaption);
    const { data: content, error } = await admin
      .from("observed_public_content")
      .upsert(
        {
          organization_id: source.organization_id,
          monitoring_source_id: source.id,
          external_key: normalized.externalKey,
          platform: source.platform,
          source_url: normalized.sourceUrl,
          public_handle: normalized.publicHandle,
          content_type: normalized.contentType,
          caption: normalized.caption,
          caption_normalized: normalizedCaption,
          caption_hash: normalizedCaptionHash,
          media_urls: normalized.mediaUrls,
          engagement_summary: normalized.engagementSummary,
          source_metadata: normalized.sourceMetadata,
          published_at: normalized.publishedAt,
          observed_at: new Date().toISOString(),
        },
        { onConflict: "monitoring_source_id,external_key" },
      )
      .select("id")
      .single();
    if (error || !content) continue;

    const matches = await recordRepeatCandidates({
      supabase: admin,
      organizationId: source.organization_id,
      contentId: content.id,
      normalizedCaption,
      normalizedCaptionHash,
      sourceUrl: normalized.sourceUrl,
    }).catch(() => []);
    matchesFound += matches.length;

    for (const match of matches) {
      await dispatchNotifications({
        supabase: admin,
        organizationId: source.organization_id,
        eventType: "monitoring_match_detected",
        payload: {
          subject: `Repeated public content detected: ${source.platform}`,
          body: [
            `Method: ${match.match_method.replaceAll("_", " ")}`,
            `Similarity: ${Math.round(match.score * 100)}%`,
            "A reviewer must confirm the relationship before adding it to an incident.",
          ].join("\n"),
          entityType: "observed_public_content",
          entityId: content.id,
          riskLevel: match.match_method.startsWith("exact") ? "high" : "medium",
          categories: ["public_content_repeat"],
        },
      });
    }

    // Extraction identifies a potentially checkable statement and priority; it
    // does not assess truth, intent, or who is responsible for publishing it.
    const intelligence = normalized.caption ? extractClaimIntelligence(normalized.caption) : null;
    if (intelligence) {
      claimsExtracted += 1;
      const { data: claim } = await admin.from("public_content_claims").upsert(
        {
          organization_id: source.organization_id,
          observed_content_id: content.id,
          claim_text: intelligence.claimText,
          claim_subject: intelligence.claimSubject,
          claim_type: intelligence.claimType,
          checkworthiness_score: intelligence.checkworthinessScore,
          claim_extraction: intelligence.explanation,
        },
        { onConflict: "observed_content_id,claim_text" },
      ).select("id").maybeSingle<{ id: string }>();
      if (claim) {
        const suggestions = await suggestVerdictMatches({
          supabase: admin, organizationId: source.organization_id, claimId: claim.id, intelligence,
        }).catch(() => []);
        verdictSuggestions += suggestions.length;
      }
    }
    stored += 1;
  }

  await admin.from("audit_logs").insert({
    organization_id: source.organization_id,
    actor_name: "Apify webhook",
    actor_role: "system",
    action: "monitoring.apify_dataset_imported",
    entity_type: "monitoring_source",
    entity_id: source.id,
    metadata: {
      dataset_id: resource.defaultDatasetId,
      items_received: items.length,
      items_stored: stored,
      repeat_matches_found: matchesFound,
      verdict_match_suggestions: verdictSuggestions,
      expired_items_deleted: expired ?? 0,
    },
  });

  await admin.from("monitoring_ingestion_runs").update({
    status: "completed", items_received: items.length, items_stored: stored,
    claims_extracted: claimsExtracted, repeat_matches_found: matchesFound,
    verdict_suggestions: verdictSuggestions, completed_at: new Date().toISOString(),
  }).eq("id", ingestionRun.id);

  return NextResponse.json({ received: items.length, stored, verdictSuggestions });
}
