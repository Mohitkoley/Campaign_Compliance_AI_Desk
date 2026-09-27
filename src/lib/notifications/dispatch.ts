import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { getWhatsAppConfig, sendWhatsAppText } from "@/lib/whatsapp/client";
import type { RiskLevel } from "@/lib/types";

/**
 * Alert dispatch.
 *
 * Nobody watches a dashboard during a campaign. When a high-risk creative is
 * flagged, the people who can stop it being published need to hear about it on
 * a channel they are already looking at.
 *
 * Delivery is best effort and always recorded: a failed send is logged rather
 * than thrown, so an alert outage never blocks the analysis that produced it.
 */

export type NotificationChannel = "email" | "whatsapp" | "webhook";
export type NotificationEvent =
  | "analysis_completed"
  | "forensics_completed"
  | "weekly_digest"
  | "monitoring_match_detected"
  | "monitoring_incident_opened"
  | "monitoring_incident_escalated";

export type NotificationRule = {
  id: string;
  organization_id: string;
  label: string;
  event_type: NotificationEvent;
  min_risk_level: RiskLevel;
  match_categories: string[];
  channel: NotificationChannel;
  destination: string;
  active: boolean;
};

export type DispatchPayload = {
  subject: string;
  body: string;
  entityType?: string | null;
  entityId?: string | null;
  riskLevel?: RiskLevel | null;
  categories?: string[];
  /** Extra fields included in webhook deliveries. */
  data?: Record<string, unknown>;
};

const riskRank: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 };

export function meetsRiskThreshold(riskLevel: RiskLevel | null | undefined, minimum: RiskLevel) {
  if (!riskLevel) return false;
  return riskRank[riskLevel] >= riskRank[minimum];
}

/**
 * A rule fires when the risk threshold is met, or when the report carries one
 * of the categories the rule watches for. Category matches bypass the risk
 * threshold: a team that asks to hear about every impersonation flag means it
 * even when the overall level came back medium.
 */
export function ruleMatches(rule: NotificationRule, payload: DispatchPayload) {
  if (rule.match_categories.length > 0) {
    const categories = payload.categories ?? [];
    if (rule.match_categories.some((category) => categories.includes(category))) {
      return true;
    }
  }

  return meetsRiskThreshold(payload.riskLevel, rule.min_risk_level);
}

export async function sendEmail({
  destination,
  subject,
  body,
}: {
  destination: string;
  subject: string;
  body: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ALERT_EMAIL_FROM;

  if (!apiKey || !from) {
    return { ok: false, error: "Email alerts need RESEND_API_KEY and ALERT_EMAIL_FROM." };
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [destination],
      subject,
      text: body,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return { ok: false, error: `Email send failed (${response.status}): ${detail.slice(0, 300)}` };
  }

  return { ok: true };
}

async function sendWebhook({
  destination,
  payload,
}: {
  destination: string;
  payload: DispatchPayload & { event_type: NotificationEvent };
}) {
  try {
    const response = await fetch(destination, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_type: payload.event_type,
        subject: payload.subject,
        body: payload.body,
        entity_type: payload.entityType ?? null,
        entity_id: payload.entityId ?? null,
        risk_level: payload.riskLevel ?? null,
        risk_categories: payload.categories ?? [],
        ...payload.data,
      }),
    });

    if (!response.ok) {
      return { ok: false, error: `Webhook responded ${response.status}` };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Webhook failed" };
  }
}

async function deliver({
  rule,
  payload,
  eventType,
}: {
  rule: NotificationRule;
  payload: DispatchPayload;
  eventType: NotificationEvent;
}) {
  if (rule.channel === "email") {
    return sendEmail({
      destination: rule.destination,
      subject: payload.subject,
      body: payload.body,
    });
  }

  if (rule.channel === "whatsapp") {
    const config = getWhatsAppConfig();

    if (!config) {
      return { ok: false, error: "WhatsApp alerts need the WhatsApp Cloud API configured." };
    }

    return sendWhatsAppText({
      config,
      to: rule.destination,
      body: `${payload.subject}\n\n${payload.body}`,
    });
  }

  return sendWebhook({ destination: rule.destination, payload: { ...payload, event_type: eventType } });
}

/**
 * Evaluates every active rule for an event and delivers the matching ones.
 * Returns the number of alerts actually sent.
 */
export async function dispatchNotifications({
  supabase,
  organizationId,
  eventType,
  payload,
}: {
  supabase: SupabaseClient;
  organizationId: string;
  eventType: NotificationEvent;
  payload: DispatchPayload;
}) {
  const { data } = await supabase
    .from("notification_rules")
    .select(
      "id, organization_id, label, event_type, min_risk_level, match_categories, channel, destination, active",
    )
    .eq("organization_id", organizationId)
    .eq("event_type", eventType)
    .eq("active", true);

  const rules = (data ?? []) as NotificationRule[];
  let sent = 0;

  for (const rule of rules) {
    if (!ruleMatches(rule, payload)) continue;

    const result = await deliver({ rule, payload, eventType }).catch((error) => ({
      ok: false,
      error: error instanceof Error ? error.message : "Delivery failed",
    }));

    if (result.ok) sent += 1;

    await supabase.from("notification_deliveries").insert({
      organization_id: organizationId,
      rule_id: rule.id,
      event_type: eventType,
      channel: rule.channel,
      destination: rule.destination,
      entity_type: payload.entityType ?? null,
      entity_id: payload.entityId ?? null,
      subject: payload.subject,
      body: payload.body,
      status: result.ok ? "sent" : "failed",
      error_message: result.ok ? null : ("error" in result ? result.error : "Delivery failed"),
    });
  }

  return sent;
}
