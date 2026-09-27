import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const checkedAt = new Date().toISOString();
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ status: "degraded", checkedAt, checks: { supabase: "not_configured" } }, { status: 503 });

  const { error } = await admin.from("monitoring_sources").select("id", { count: "exact", head: true });
  if (error) {
    Sentry.captureException(error, { tags: { subsystem: "health", dependency: "supabase" } });
    return NextResponse.json({ status: "degraded", checkedAt, checks: { supabase: "error" } }, { status: 503 });
  }
  return NextResponse.json({ status: "ok", checkedAt, checks: { supabase: "ok", sentry: "configured", apify: process.env.APIFY_API_TOKEN ? "configured" : "not_configured" } });
}
