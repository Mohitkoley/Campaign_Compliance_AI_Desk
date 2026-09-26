import { NextResponse, type NextRequest } from "next/server";

import {
  fetchApifyDataset,
  isValidMonitoringWebhookSecret,
  normalizeApifyItem,
  type ApifyWebhookPayload,
} from "@/lib/monitoring/apify";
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

  const items = await fetchApifyDataset(resource.defaultDatasetId);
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
  for (const item of items) {
    const normalized = normalizeApifyItem(item);
    if (!normalized) continue;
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

    // A captured caption is a candidate claim, never a verdict. The UI forces
    // a human reviewer to select the final assessment and record sources.
    if (normalized.caption) {
      await admin.from("public_content_claims").upsert(
        {
          organization_id: source.organization_id,
          observed_content_id: content.id,
          claim_text: normalized.caption,
        },
        { onConflict: "observed_content_id,claim_text", ignoreDuplicates: true },
      );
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
      expired_items_deleted: expired ?? 0,
    },
  });

  return NextResponse.json({ received: items.length, stored });
}
