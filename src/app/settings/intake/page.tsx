import { BellRing, MessageCircle } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SubmitButton } from "@/components/form-controls";
import { SetupNotice } from "@/components/setup-notice";
import { approvedRiskCategories } from "@/lib/ai/schemas";
import { requireUser } from "@/lib/auth";
import { appBaseUrl } from "@/lib/creatives/risk-card";
import { formatDate, titleCase } from "@/lib/utils";
import {
  addNotificationRule,
  addWhatsAppNumber,
  removeNotificationRule,
  removeWhatsAppNumber,
  setNotificationRuleActive,
  setWhatsAppNumberActive,
} from "./actions";

export const dynamic = "force-dynamic";

type IntakeLinkRow = {
  id: string;
  phone_number: string;
  display_name: string | null;
  active: boolean;
  last_message_at: string | null;
  created_at: string;
};

type AlertRuleRow = {
  id: string;
  label: string;
  event_type: string;
  min_risk_level: string;
  match_categories: string[];
  channel: string;
  destination: string;
  active: boolean;
};

type DeliveryRow = {
  id: string;
  channel: string;
  destination: string;
  subject: string | null;
  status: string;
  error_message: string | null;
  created_at: string;
};

type RecentMessageRow = {
  id: string;
  from_phone: string;
  message_type: string | null;
  status: string;
  creative_id: string | null;
  error_message: string | null;
  created_at: string;
};

export default async function IntakeSettingsPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const [linksResult, messagesResult, rulesResult, deliveriesResult] = await Promise.all([
    context.supabase
      .from("whatsapp_intake_links")
      .select("id, phone_number, display_name, active, last_message_at, created_at")
      .order("created_at", { ascending: false }),
    context.supabase
      .from("whatsapp_messages")
      .select("id, from_phone, message_type, status, creative_id, error_message, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    context.supabase
      .from("notification_rules")
      .select("id, label, event_type, min_risk_level, match_categories, channel, destination, active")
      .order("created_at", { ascending: false }),
    context.supabase
      .from("notification_deliveries")
      .select("id, channel, destination, subject, status, error_message, created_at")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const links = (linksResult.data ?? []) as IntakeLinkRow[];
  const messages = (messagesResult.data ?? []) as RecentMessageRow[];
  const rules = (rulesResult.data ?? []) as AlertRuleRow[];
  const deliveries = (deliveriesResult.data ?? []) as DeliveryRow[];
  const webhookUrl = appBaseUrl()
    ? `${appBaseUrl()}/api/whatsapp/webhook`
    : "https://your-deployment/api/whatsapp/webhook";

  return (
    <AppShell
      profile={context.profile}
      isPlatformAdmin={context.isPlatformAdmin}
      active="/settings"
    >
      <div className="max-w-5xl">
        <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
          Intake
        </p>
        <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
          WhatsApp intake and alerts
        </h1>
        <p className="mt-3 max-w-2xl text-sm md:text-base text-muted-foreground">
          Registered team members can forward a poster, reel, audio clip, PDF, or
          caption to your WhatsApp Business number and get a compliance risk card
          back on the same thread. Every submission is stored, analyzed, and
          audited exactly like a web upload.
        </p>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Registered senders</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Only numbers listed here can submit creatives. Messages from anyone
            else are logged and refused.
          </p>

          <form
            action={addWhatsAppNumber}
            className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <label className="block">
              <span className="text-sm font-medium">Number with country code</span>
              <input
                required
                name="phone_number"
                inputMode="numeric"
                placeholder="919812345678"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Team member</span>
              <input
                name="display_name"
                placeholder="Social media lead"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <SubmitButton
              pendingLabel="Adding..."
              className="h-10 rounded-md bg-accent px-4 font-semibold text-accent-foreground"
            >
              Add sender
            </SubmitButton>
          </form>

          <div className="mt-6 divide-y divide-border border-t border-border">
            {links.length > 0 ? (
              links.map((link) => (
                <div
                  key={link.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <MessageCircle className="h-4 w-4 text-accent" aria-hidden="true" />
                      +{link.phone_number}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {link.display_name ?? "Unnamed sender"} ·{" "}
                      {link.active ? "Active" : "Disabled"} · Last message{" "}
                      {link.last_message_at ? formatDate(link.last_message_at) : "never"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <form action={setWhatsAppNumberActive}>
                      <input type="hidden" name="id" value={link.id} />
                      <input
                        type="hidden"
                        name="active"
                        value={link.active ? "false" : "true"}
                      />
                      <SubmitButton
                        pendingLabel="Saving..."
                        className="rounded-md border border-border px-3 py-2 text-sm font-medium"
                      >
                        {link.active ? "Disable" : "Enable"}
                      </SubmitButton>
                    </form>
                    <form action={removeWhatsAppNumber}>
                      <input type="hidden" name="id" value={link.id} />
                      <SubmitButton
                        pendingLabel="Removing..."
                        className="rounded-md border border-border px-3 py-2 text-sm font-medium text-muted-foreground"
                      >
                        Remove
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-4 text-sm text-muted-foreground">
                No senders registered yet.
              </p>
            )}
          </div>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Connection</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            In the Meta WhatsApp Cloud API dashboard, point the webhook at the
            URL below, subscribe to the <code>messages</code> field, and set the
            matching server-side variables.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-md border border-border bg-background p-3 text-xs">
{`Callback URL: ${webhookUrl}

WHATSAPP_ACCESS_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=...
WHATSAPP_APP_SECRET=...
NEXT_PUBLIC_APP_URL=${appBaseUrl() ?? "https://your-deployment"}`}
          </pre>
          <p className="mt-3 text-xs text-muted-foreground">
            Set <code>WHATSAPP_APP_SECRET</code> in production. Without it the
            webhook cannot verify that a delivery really came from Meta.
          </p>
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">High-risk alerts</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Nobody watches a dashboard mid-campaign. Send the risk card to the
            people who can stop a creative before it is published.
          </p>

          <form action={addNotificationRule} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium">Label</span>
              <input
                name="label"
                placeholder="Alert the compliance lead"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Channel</span>
              <select
                name="channel"
                defaultValue="email"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="webhook">Webhook (https)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Event</span>
              <select
                name="event_type"
                defaultValue="analysis_completed"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              >
                <option value="analysis_completed">Creative analysis completed</option>
                <option value="forensics_completed">Forensics check completed</option>
                <option value="monitoring_match_detected">Repeated public content detected</option>
                <option value="monitoring_incident_opened">Incident opened</option>
                <option value="monitoring_incident_escalated">Incident escalated</option>
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Destination</span>
              <input
                required
                name="destination"
                placeholder="lead@party.org, 919812345678, or https://..."
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Alert from risk level</span>
              <select
                name="min_risk_level"
                defaultValue="high"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              >
                <option value="high">High only</option>
                <option value="medium">Medium and above</option>
                <option value="low">Everything</option>
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-sm font-medium">Always alert on these flags</span>
              <select
                multiple
                name="match_categories"
                size={6}
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              >
                {approvedRiskCategories
                  .filter((category) => category !== "safe")
                  .map((category) => (
                    <option key={category} value={category}>
                      {titleCase(category)}
                    </option>
                  ))}
              </select>
              <span className="mt-1 block text-xs text-muted-foreground">
                Optional. A flag selected here alerts even when the overall risk
                level is below the threshold above.
              </span>
            </label>
            <div className="sm:col-span-2">
              <SubmitButton
                pendingLabel="Adding..."
                className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-foreground"
              >
                Add alert
              </SubmitButton>
            </div>
          </form>

          <div className="mt-6 divide-y divide-border border-t border-border">
            {rules.length > 0 ? (
              rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      <BellRing className="h-4 w-4 text-accent" aria-hidden="true" />
                      {rule.label}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {titleCase(rule.channel)} → {rule.destination} · {rule.min_risk_level} and
                      above · {rule.active ? "Active" : "Paused"}
                    </p>
                    {rule.match_categories.length > 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Always: {rule.match_categories.map(titleCase).join(", ")}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <form action={setNotificationRuleActive}>
                      <input type="hidden" name="id" value={rule.id} />
                      <input type="hidden" name="active" value={rule.active ? "false" : "true"} />
                      <SubmitButton
                        pendingLabel="Saving..."
                        className="rounded-md border border-border px-3 py-2 text-sm font-medium"
                      >
                        {rule.active ? "Pause" : "Resume"}
                      </SubmitButton>
                    </form>
                    <form action={removeNotificationRule}>
                      <input type="hidden" name="id" value={rule.id} />
                      <SubmitButton
                        pendingLabel="Removing..."
                        className="rounded-md border border-border px-3 py-2 text-sm font-medium text-muted-foreground"
                      >
                        Remove
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-4 text-sm text-muted-foreground">
                No alerts configured. High-risk creatives will only be visible in
                the dashboard.
              </p>
            )}
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            Email alerts need <code>RESEND_API_KEY</code> and{" "}
            <code>ALERT_EMAIL_FROM</code>. WhatsApp alerts reuse the Cloud API
            credentials above.
          </p>

          {deliveries.length > 0 ? (
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Recent alert deliveries</h3>
              <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
                {deliveries.map((delivery) => (
                  <li key={delivery.id}>
                    {formatDate(delivery.created_at)} · {delivery.channel} →{" "}
                    {delivery.destination} ·{" "}
                    <span className={delivery.status === "sent" ? "" : "text-foreground"}>
                      {delivery.status}
                    </span>
                    {delivery.error_message ? ` · ${delivery.error_message}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className="mt-6 rounded-lg border border-border bg-surface p-4 md:p-6">
          <h2 className="text-lg font-semibold">Recent messages</h2>
          <div className="mt-4 divide-y divide-border border-t border-border">
            {messages.length > 0 ? (
              messages.map((message) => (
                <div key={message.id} className="py-3 text-sm">
                  <p className="font-medium">
                    +{message.from_phone} · {message.message_type ?? "unknown"} ·{" "}
                    <span className="capitalize text-muted-foreground">
                      {message.status}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDate(message.created_at)}
                    {message.error_message ? ` · ${message.error_message}` : ""}
                  </p>
                </div>
              ))
            ) : (
              <p className="py-4 text-sm text-muted-foreground">
                Nothing received yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
