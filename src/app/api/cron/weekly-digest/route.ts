import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { startCronCheckIn } from "@/lib/monitoring/cron-check-in";

import { appBaseUrl } from "@/lib/creatives/risk-card";
import { dispatchNotifications } from "@/lib/notifications/dispatch";
import { buildWeeklyDigest, digestPlainText, saveWeeklyDigest } from "@/lib/reports/weekly";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Builds and sends each organization's weekly digest.
 *
 * Scheduled with a Vercel cron entry. It runs with the service role because it
 * crosses organizations, so it is gated on a shared secret: without
 * CRON_SECRET set, the route refuses rather than running unauthenticated.
 */
function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (!secret) return false;

  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  const headerBytes = Buffer.from(header);
  const expectedBytes = Buffer.from(expected);

  if (headerBytes.length !== expectedBytes.length) return false;

  return timingSafeEqual(headerBytes, expectedBytes);
}

export async function GET(request: NextRequest) {
  const finishCheckIn = startCronCheckIn("vercel-cron-weekly-digest");
  let status: "ok" | "error" = "ok";

  try {
    if (!isAuthorized(request)) {
      status = "error";
      return new NextResponse("Unauthorized.", { status: 401 });
    }

    const admin = createSupabaseAdminClient();

    if (!admin) {
      status = "error";
      return new NextResponse("Service role key is not configured.", { status: 503 });
    }

    // Only organizations with an active digest rule are worth computing.
    const { data: rules } = await admin
      .from("notification_rules")
      .select("organization_id")
      .eq("event_type", "weekly_digest")
      .eq("active", true);

    const organizationIds = [
      ...new Set((rules ?? []).map((rule) => rule.organization_id as string)),
    ];

    const base = appBaseUrl();
    const results: Array<{ organization_id: string; sent: number; error?: string }> = [];

    for (const organizationId of organizationIds) {
      try {
        const digest = await buildWeeklyDigest({ supabase: admin, organizationId });

        await saveWeeklyDigest({ supabase: admin, organizationId, digest });

        const body = [
          digestPlainText(digest),
          base ? `\nFull summary: ${base}/reports` : "",
        ].join("\n");

        const sent = await dispatchNotifications({
          supabase: admin,
          organizationId,
          eventType: "weekly_digest",
          payload: {
            subject: `Compliance desk summary: ${digest.period_start} to ${digest.period_end}`,
            body,
            entityType: "weekly_digest",
            // A digest covers a period rather than one record, so the risk level
            // is set to the level of the week's worst finding. Rules with a
            // threshold above it are skipped.
            riskLevel: digest.metrics.high_risk > 0 ? "high" : "low",
            data: { metrics: digest.metrics, highlights: digest.highlights },
          },
        });

        results.push({ organization_id: organizationId, sent });
      } catch (error) {
        status = "error";
        results.push({
          organization_id: organizationId,
          sent: 0,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    return NextResponse.json({ organizations: results.length, results });
  } catch (error) {
    status = "error";
    Sentry.captureException(error);
    throw error;
  } finally {
    finishCheckIn(status);
  }
}
