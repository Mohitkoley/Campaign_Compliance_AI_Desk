import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

function authorized(request: NextRequest) {
  const configured = process.env.CRON_SECRET;
  const received = request.headers.get("authorization") ?? "";
  if (!configured) return false;
  const expected = Buffer.from(`Bearer ${configured}`);
  const actual = Buffer.from(received);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new NextResponse("Unauthorized.", { status: 401 });
  const admin = createSupabaseAdminClient();
  if (!admin) return new NextResponse("Service role key is not configured.", { status: 503 });

  const { data: organizations, error } = await admin.from("organizations").select("id");
  if (error) return new NextResponse("Unable to load organizations.", { status: 503 });
  const results: Array<Record<string, unknown>> = [];
  for (const organization of organizations ?? []) {
    const { data: run } = await admin.from("monitoring_retention_runs").insert({ organization_id: organization.id }).select("id").single<{ id: string }>();
    try {
      const { data, error: retentionError } = await admin.rpc("run_monitoring_retention", { p_organization_id: organization.id });
      const summary = (data?.[0] ?? {}) as { content_deleted?: number; media_deleted?: number; transcripts_deleted?: number; verdicts_expired?: number; skipped_for_legal_hold?: boolean };
      if (retentionError) throw new Error(retentionError.message);
      if (run) await admin.from("monitoring_retention_runs").update({ ...summary, completed_at: new Date().toISOString() }).eq("id", run.id);
      results.push({ organization_id: organization.id, ...summary });
    } catch (retentionError) {
      const message = retentionError instanceof Error ? retentionError.message : "Retention run failed";
      Sentry.captureException(retentionError, { tags: { subsystem: "monitoring-retention" }, extra: { organization_id: organization.id } });
      if (run) await admin.from("monitoring_retention_runs").update({ error_message: message, completed_at: new Date().toISOString() }).eq("id", run.id);
      results.push({ organization_id: organization.id, error: message });
    }
  }
  return NextResponse.json({ completedAt: new Date().toISOString(), organizations: results.length, results });
}
