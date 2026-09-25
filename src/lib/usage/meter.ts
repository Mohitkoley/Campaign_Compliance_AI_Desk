import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Usage metering.
 *
 * Recording only — nothing here blocks an upload. Quota enforcement is
 * deliberately not wired up: there is no paying customer to enforce against,
 * and blocking a campaign mid-election is a worse outcome than an unbilled
 * overage.
 *
 * What this is for is pricing. Seats are the wrong unit for a campaign (fifty
 * volunteers, three reviewers), so the plan is to meter per creative checked
 * and per video-minute — video being the real cost of goods, since multimodal
 * analysis bills by duration. Those numbers have to be observed before a price
 * can be set against them.
 */

export type UsageEventType =
  | "creative_analyzed"
  | "forensics_check"
  | "video_minutes"
  | "storage_bytes"
  | "packet_generated"
  | "video_comparison";

export type UsageEvent = {
  eventType: UsageEventType;
  quantity?: number;
  unit?: string;
  entityType?: string | null;
  entityId?: string | null;
  intakeChannel?: string | null;
  sourceType?: string | null;
  modelName?: string | null;
  metadata?: Record<string, unknown>;
};

/** Billing period key: the first day of the current month, in UTC. */
export function currentBillingPeriod(reference = new Date()) {
  return new Date(
    Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), 1),
  )
    .toISOString()
    .slice(0, 10);
}

/**
 * Records usage. Never throws.
 *
 * A metering failure must not fail the work it describes — an un-billed
 * creative is a far smaller problem than a creative that failed to analyze
 * because a counter could not be written.
 */
export async function recordUsage({
  supabase,
  organizationId,
  userId,
  events,
}: {
  supabase: SupabaseClient;
  organizationId: string;
  userId?: string | null;
  events: UsageEvent[];
}): Promise<void> {
  if (events.length === 0) return;

  const billingPeriod = currentBillingPeriod();

  try {
    await supabase.from("usage_events").insert(
      events.map((event) => ({
        organization_id: organizationId,
        user_id: userId ?? null,
        event_type: event.eventType,
        quantity: event.quantity ?? 1,
        unit: event.unit ?? "count",
        entity_type: event.entityType ?? null,
        entity_id: event.entityId ?? null,
        intake_channel: event.intakeChannel ?? null,
        source_type: event.sourceType ?? null,
        model_name: event.modelName ?? null,
        billing_period: billingPeriod,
        metadata: event.metadata ?? {},
      })),
    );
  } catch {
    // Intentionally swallowed. See the doc comment above.
  }
}

export type UsageSummary = {
  billing_period: string;
  creatives_analyzed: number;
  forensics_checks: number;
  video_minutes: number;
  storage_bytes: number;
  packets_generated: number;
};

type UsageRow = { event_type: string; quantity: number | string };

/**
 * Totals a period's usage. Quantities come back from Postgres `numeric` as
 * strings, so they are coerced rather than assumed numeric.
 */
export function summariseUsage(rows: UsageRow[], billingPeriod: string): UsageSummary {
  const total = (type: string) =>
    rows
      .filter((row) => row.event_type === type)
      .reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);

  return {
    billing_period: billingPeriod,
    creatives_analyzed: total("creative_analyzed"),
    forensics_checks: total("forensics_check"),
    video_minutes: Number(total("video_minutes").toFixed(2)),
    storage_bytes: total("storage_bytes"),
    packets_generated: total("packet_generated"),
  };
}

export async function getUsageSummary({
  supabase,
  organizationId,
  billingPeriod = currentBillingPeriod(),
}: {
  supabase: SupabaseClient;
  organizationId: string;
  billingPeriod?: string;
}): Promise<UsageSummary> {
  const { data } = await supabase
    .from("usage_events")
    .select("event_type, quantity")
    .eq("organization_id", organizationId)
    .eq("billing_period", billingPeriod);

  return summariseUsage((data ?? []) as UsageRow[], billingPeriod);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;

  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}
