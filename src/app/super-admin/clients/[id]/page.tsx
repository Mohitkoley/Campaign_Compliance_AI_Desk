import Link from "next/link";
import { ArrowLeft, CalendarClock, FileText, ReceiptText, Users } from "lucide-react";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SubmitButton } from "@/components/form-controls";
import { getPlatformAdminState } from "@/lib/platform-admin";
import { formatDate, formatMoney } from "@/lib/utils";
import { PlatformAdminSetupNotice } from "../../setup-notice";
import {
  createInteraction,
  createPayment,
  upsertClientAccount,
  upsertSubscription,
} from "../../actions";

export const dynamic = "force-dynamic";

type Organization = {
  id: string;
  name: string;
  created_at: string;
};

type ClientAccount = {
  id: string;
  organization_id: string;
  client_name: string;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  primary_contact_phone: string | null;
  lifecycle_status: string;
  onboarding_status: string;
  internal_notes: string | null;
  owner_name: string | null;
  priority: string;
};

type PackageRow = {
  id: string;
  name: string;
  monthly_price: number;
  yearly_price: number;
  currency: string;
  active: boolean;
};

type SubscriptionRow = {
  id: string;
  organization_id: string;
  package_id: string | null;
  status: string;
  billing_cycle: string;
  start_date: string;
  renewal_date: string | null;
  due_date: string | null;
  seat_count: number;
  amount: number;
  discount: number;
  payment_notes: string | null;
};

type PaymentRow = {
  id: string;
  subscription_id: string | null;
  amount: number;
  currency: string;
  due_date: string | null;
  paid_date: string | null;
  method: string | null;
  reference_number: string | null;
  status: string;
  notes: string | null;
  created_at: string;
};

type InteractionRow = {
  id: string;
  interaction_type: string;
  subject: string;
  notes: string | null;
  follow_up_date: string | null;
  created_by_email: string | null;
  created_at: string;
};

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const state = await getPlatformAdminState();

  if (!state.configured) {
    return <PlatformAdminSetupNotice profile={state.profile} />;
  }

  const { id } = await params;
  const [
    organizationResult,
    accountResult,
    packagesResult,
    subscriptionsResult,
    paymentsResult,
    interactionsResult,
    profilesResult,
    creativesResult,
    evidenceResult,
  ] = await Promise.all([
    state.admin
      .from("organizations")
      .select("id, name, created_at")
      .eq("id", id)
      .maybeSingle(),
    state.admin
      .from("client_accounts")
      .select("*")
      .eq("organization_id", id)
      .maybeSingle(),
    state.admin
      .from("subscription_packages")
      .select("id, name, monthly_price, yearly_price, currency, active")
      .order("monthly_price", { ascending: true }),
    state.admin
      .from("client_subscriptions")
      .select("*")
      .eq("organization_id", id)
      .order("created_at", { ascending: false }),
    state.admin
      .from("client_payments")
      .select("*")
      .eq("organization_id", id)
      .order("created_at", { ascending: false }),
    state.admin
      .from("client_interactions")
      .select("*")
      .eq("organization_id", id)
      .order("created_at", { ascending: false }),
    state.admin
      .from("profiles")
      .select("id", { count: "exact" })
      .eq("organization_id", id),
    state.admin
      .from("creatives")
      .select("id", { count: "exact" })
      .eq("organization_id", id),
    state.admin
      .from("evidence_items")
      .select("id", { count: "exact" })
      .eq("organization_id", id),
  ]);

  if (!organizationResult.data) {
    notFound();
  }

  const organization = organizationResult.data as Organization;
  const account = accountResult.data as ClientAccount | null;
  const packages = (packagesResult.data ?? []) as PackageRow[];
  const subscriptions = (subscriptionsResult.data ?? []) as SubscriptionRow[];
  const latestSubscription = subscriptions[0];
  const payments = (paymentsResult.data ?? []) as PaymentRow[];
  const interactions = (interactionsResult.data ?? []) as InteractionRow[];

  const activePackages = packages.filter((pkg) => pkg.active);

  return (
    <AppShell profile={state.profile} isPlatformAdmin={true} active="/super-admin">
      <div className="flex flex-col gap-6">
        <div>
          <Link
            href="/super-admin"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to super admin
          </Link>
          <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-accent">
            Client account
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            {account?.client_name ?? organization.name}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Organization created {formatDate(organization.created_at)}
          </p>
        </div>

        <section className="grid gap-4 md:grid-cols-4">
          <Metric icon={Users} label="Users" value={profilesResult.count ?? 0} />
          <Metric icon={FileText} label="Creatives" value={creativesResult.count ?? 0} />
          <Metric icon={ReceiptText} label="Evidence" value={evidenceResult.count ?? 0} />
          <Metric
            icon={CalendarClock}
            label="Renewal"
            value={
              latestSubscription?.renewal_date
                ? formatDate(latestSubscription.renewal_date)
                : "Not set"
            }
          />
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-semibold">Client details</h2>
            <form action={upsertClientAccount} className="mt-4 grid gap-3 md:grid-cols-2">
              <input type="hidden" name="organization_id" value={organization.id} />
              <Input
                name="client_name"
                label="Client display name"
                defaultValue={account?.client_name ?? organization.name}
                required
              />
              <Input
                name="owner_name"
                label="Owner / CSM"
                defaultValue={account?.owner_name ?? ""}
              />
              <Input
                name="primary_contact_name"
                label="Contact name"
                defaultValue={account?.primary_contact_name ?? ""}
              />
              <Input
                name="primary_contact_email"
                label="Contact email"
                type="email"
                defaultValue={account?.primary_contact_email ?? ""}
              />
              <Input
                name="primary_contact_phone"
                label="Contact phone"
                defaultValue={account?.primary_contact_phone ?? ""}
              />
              <Select
                name="priority"
                label="Priority"
                defaultValue={account?.priority ?? "normal"}
                options={["low", "normal", "high", "urgent"]}
              />
              <Select
                name="lifecycle_status"
                label="Lifecycle"
                defaultValue={account?.lifecycle_status ?? "lead"}
                options={["lead", "onboarding", "active", "at_risk", "paused", "cancelled"]}
              />
              <Select
                name="onboarding_status"
                label="Onboarding"
                defaultValue={account?.onboarding_status ?? "not_started"}
                options={["not_started", "in_progress", "completed", "blocked"]}
              />
              <label className="block md:col-span-2">
                <span className="text-sm font-medium">Internal notes</span>
                <textarea
                  name="internal_notes"
                  rows={4}
                  defaultValue={account?.internal_notes ?? ""}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <SubmitButton
                pendingLabel="Saving..."
                className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
              >
                Save client
              </SubmitButton>
            </form>
          </div>

          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-semibold">Subscription</h2>
            <form action={upsertSubscription} className="mt-4 grid gap-3 md:grid-cols-2">
              <input type="hidden" name="organization_id" value={organization.id} />
              <input
                type="hidden"
                name="subscription_id"
                value={latestSubscription?.id ?? ""}
              />
              <label className="block md:col-span-2">
                <span className="text-sm font-medium">Package</span>
                <select
                  name="package_id"
                  defaultValue={latestSubscription?.package_id ?? ""}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                >
                  <option value="">No package</option>
                  {activePackages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} · {formatMoney(pkg.monthly_price, pkg.currency)} / month
                    </option>
                  ))}
                </select>
              </label>
              <Select
                name="status"
                label="Status"
                defaultValue={latestSubscription?.status ?? "trialing"}
                options={["trialing", "active", "past_due", "paused", "cancelled", "expired"]}
              />
              <Select
                name="billing_cycle"
                label="Billing cycle"
                defaultValue={latestSubscription?.billing_cycle ?? "monthly"}
                options={["monthly", "yearly", "custom"]}
              />
              <Input
                name="start_date"
                label="Start date"
                type="date"
                defaultValue={latestSubscription?.start_date ?? new Date().toISOString().slice(0, 10)}
              />
              <Input
                name="renewal_date"
                label="Renewal date"
                type="date"
                defaultValue={latestSubscription?.renewal_date ?? ""}
              />
              <Input
                name="due_date"
                label="Payment due date"
                type="date"
                defaultValue={latestSubscription?.due_date ?? ""}
              />
              <Input
                name="seat_count"
                label="Seats"
                type="number"
                defaultValue={latestSubscription?.seat_count ?? 1}
              />
              <Input
                name="amount"
                label="Amount"
                type="number"
                defaultValue={latestSubscription?.amount ?? 0}
              />
              <Input
                name="discount"
                label="Discount"
                type="number"
                defaultValue={latestSubscription?.discount ?? 0}
              />
              <label className="block md:col-span-2">
                <span className="text-sm font-medium">Payment notes</span>
                <textarea
                  name="payment_notes"
                  rows={3}
                  defaultValue={latestSubscription?.payment_notes ?? ""}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <SubmitButton
                pendingLabel="Saving..."
                className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
              >
                Save subscription
              </SubmitButton>
            </form>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-semibold">Record payment</h2>
            <form action={createPayment} className="mt-4 grid gap-3 md:grid-cols-2">
              <input type="hidden" name="organization_id" value={organization.id} />
              <input
                type="hidden"
                name="subscription_id"
                value={latestSubscription?.id ?? ""}
              />
              <Input name="amount" label="Amount" type="number" required />
              <Input name="currency" label="Currency" defaultValue="INR" />
              <Input name="due_date" label="Due date" type="date" />
              <Input name="paid_date" label="Paid date" type="date" />
              <Select
                name="status"
                label="Status"
                defaultValue="paid"
                options={["unpaid", "partial", "paid", "overdue", "waived"]}
              />
              <Input name="method" label="Method" />
              <Input name="reference_number" label="Reference number" />
              <label className="block md:col-span-2">
                <span className="text-sm font-medium">Notes</span>
                <textarea
                  name="notes"
                  rows={3}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <SubmitButton
                pendingLabel="Saving..."
                className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
              >
                Save payment
              </SubmitButton>
            </form>
          </div>

          <div className="rounded-lg border border-border bg-surface p-5">
            <h2 className="font-semibold">Add follow-up note</h2>
            <form action={createInteraction} className="mt-4 grid gap-3">
              <input type="hidden" name="organization_id" value={organization.id} />
              <Select
                name="interaction_type"
                label="Type"
                defaultValue="note"
                options={[
                  "call",
                  "email",
                  "meeting",
                  "support_note",
                  "renewal_follow_up",
                  "escalation",
                  "note",
                ]}
              />
              <Input name="subject" label="Subject" required />
              <Input name="follow_up_date" label="Follow-up date" type="date" />
              <label className="block">
                <span className="text-sm font-medium">Notes</span>
                <textarea
                  name="notes"
                  rows={5}
                  className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
                />
              </label>
              <SubmitButton
                pendingLabel="Saving..."
                className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
              >
                Save note
              </SubmitButton>
            </form>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <History title="Payment history">
            {payments.length > 0 ? (
              payments.map((payment) => (
                <div key={payment.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">
                        {formatMoney(payment.amount, payment.currency)}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Due {payment.due_date ? formatDate(payment.due_date) : "not set"} ·
                        Paid {payment.paid_date ? formatDate(payment.paid_date) : "not set"}
                      </p>
                      {payment.notes ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {payment.notes}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge value={payment.status} />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-sm text-muted-foreground">No payment records.</p>
            )}
          </History>

          <History title="Interaction history">
            {interactions.length > 0 ? (
              interactions.map((interaction) => (
                <div key={interaction.id} className="py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{interaction.subject}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {interaction.created_by_email ?? "Platform admin"} ·{" "}
                        {formatDate(interaction.created_at)}
                      </p>
                      {interaction.notes ? (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {interaction.notes}
                        </p>
                      ) : null}
                    </div>
                    <StatusBadge value={interaction.interaction_type} />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-6 text-sm text-muted-foreground">
                No CRM notes yet.
              </p>
            )}
          </History>
        </section>
      </div>
    </AppShell>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-accent" aria-hidden={true} />
      </div>
      <p className="mt-3 text-xl font-semibold">{value}</p>
    </div>
  );
}

function History({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-semibold">{title}</h2>
      </div>
      <div className="divide-y divide-border px-5">{children}</div>
    </div>
  );
}

function Input({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        {...props}
        className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
      />
    </label>
  );
}

function Select({
  label,
  options,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: string[];
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <select
        {...props}
        className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}
