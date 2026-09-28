import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  IndianRupee,
  PackagePlus,
  UsersRound,
} from "lucide-react";

import { RiskBadge, StatusBadge } from "@/components/badge";
import { AppShell } from "@/components/app-shell";
import { SubmitButton } from "@/components/form-controls";
import { getPlatformAdminState } from "@/lib/platform-admin";
import { formatDate, formatMoney } from "@/lib/utils";
import { PlatformAdminSetupNotice } from "./setup-notice";
import {
  createPackage,
  deletePackage,
  removeAiProviderConfig,
  updateActiveAiEnvironment,
  updatePackage,
  updatePackageStatus,
  upsertAiProviderConfig,
  upsertClientAccount,
} from "./actions";

export const dynamic = "force-dynamic";

type Organization = {
  id: string;
  name: string;
  created_at: string;
};

type ClientAccountRow = {
  id: string;
  organization_id: string;
  client_name: string;
  lifecycle_status: string;
  onboarding_status: string;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  owner_name: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  updated_at: string;
};

type PackageRow = {
  id: string;
  name: string;
  description: string | null;
  monthly_price: number;
  yearly_price: number;
  currency: string;
  max_users: number | null;
  max_creatives: number | null;
  storage_limit_mb: number | null;
  feature_flags: Record<string, unknown>;
  active: boolean;
};

type AiRuntimeEnvironment = "development" | "production";

type AiSettingRow = {
  id: string;
  environment: AiRuntimeEnvironment;
  provider: "openai" | "oaibest" | "airforce" | "xkiro" | "openrouter";
  api_key_hint: string;
  base_url: string | null;
  analysis_model: string | null;
  embedding_model: string | null;
  active: boolean;
  updated_at: string;
};

type RuntimeSettingsRow = {
  active_environment: AiRuntimeEnvironment;
};

type SubscriptionRow = {
  id: string;
  organization_id: string;
  package_id: string | null;
  status: string;
  billing_cycle: string;
  renewal_date: string | null;
  due_date: string | null;
  amount: number;
  discount: number;
};

type PaymentRow = {
  id: string;
  organization_id: string;
  amount: number;
  status: string;
  due_date: string | null;
  paid_date: string | null;
};

export default async function SuperAdminPage() {
  const state = await getPlatformAdminState();

  if (!state.configured) {
    return <PlatformAdminSetupNotice profile={state.profile} />;
  }

  const [
    orgsResult,
    accountsResult,
    packagesResult,
    subscriptionsResult,
    paymentsResult,
    runtimeResult,
    aiSettingsResult,
  ] =
    await Promise.all([
      state.admin.from("organizations").select("id, name, created_at").order("created_at", { ascending: false }),
      state.admin.from("client_accounts").select("*"),
      state.admin.from("subscription_packages").select("*").order("monthly_price", { ascending: true }),
      state.admin.from("client_subscriptions").select("*").order("created_at", { ascending: false }),
      state.admin.from("client_payments").select("*").order("created_at", { ascending: false }),
      state.admin
        .from("platform_runtime_settings")
        .select("active_environment")
        .eq("id", true)
        .maybeSingle<RuntimeSettingsRow>(),
      state.admin
        .from("platform_ai_settings")
        .select("id, environment, provider, api_key_hint, base_url, analysis_model, embedding_model, active, updated_at")
        .order("environment", { ascending: true })
        .order("provider", { ascending: true }),
    ]);

  const organizations = (orgsResult.data ?? []) as Organization[];
  const accounts = (accountsResult.data ?? []) as ClientAccountRow[];
  const packages = (packagesResult.data ?? []) as PackageRow[];
  const subscriptions = (subscriptionsResult.data ?? []) as SubscriptionRow[];
  const payments = (paymentsResult.data ?? []) as PaymentRow[];
  const activeEnvironment =
    runtimeResult.data?.active_environment ??
    (process.env.APP_ENV === "production" ? "production" : "development");
  const aiSettings = (aiSettingsResult.data ?? []) as AiSettingRow[];

  const accountByOrg = new Map(accounts.map((account) => [account.organization_id, account]));
  const packageById = new Map(packages.map((pkg) => [pkg.id, pkg]));
  const latestSubscriptionByOrg = new Map<string, SubscriptionRow>();

  for (const subscription of subscriptions) {
    if (!latestSubscriptionByOrg.has(subscription.organization_id)) {
      latestSubscriptionByOrg.set(subscription.organization_id, subscription);
    }
  }

  const activeSubscriptions = subscriptions.filter((item) => item.status === "active").length;
  const pastDueClients = new Set(
    subscriptions
      .filter((item) => item.status === "past_due")
      .map((item) => item.organization_id),
  ).size;
  const upcomingRenewals = subscriptions.filter((item) => {
    if (!item.renewal_date) return false;
    const renewalDate = new Date(item.renewal_date);
    const now = new Date();
    const inThirtyDays = new Date();
    inThirtyDays.setDate(now.getDate() + 30);
    return renewalDate >= now && renewalDate <= inThirtyDays;
  }).length;
  const monthlyRevenue = subscriptions
    .filter((item) => item.status === "active")
    .reduce((sum, item) => sum + Number(item.amount ?? 0) - Number(item.discount ?? 0), 0);

  return (
    <AppShell
      profile={state.profile}
      isPlatformAdmin={true}
      active="/super-admin"
      topBarControls={<RuntimeEnvironmentSwitch activeEnvironment={activeEnvironment} />}
    >
      <div className="flex flex-col gap-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">
            Platform Super Admin
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Client subscriptions and account health
          </h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Manage client organizations, packages, subscriptions, renewals,
            manual payments, and internal follow-ups across the platform.
          </p>
        </div>

        <section className="grid gap-4 md:grid-cols-5">
          <Metric icon={UsersRound} label="Clients" value={organizations.length} />
          <Metric icon={PackagePlus} label="Active subs" value={activeSubscriptions} />
          <Metric icon={AlertTriangle} label="Past due" value={pastDueClients} />
          <Metric icon={CalendarClock} label="Renewals 30d" value={upcomingRenewals} />
          <Metric icon={IndianRupee} label="Monthly revenue" value={formatMoney(monthlyRevenue)} />
        </section>

        <section className="grid gap-6 xl:grid-cols-[420px_1fr]">
          <div className="rounded-lg border border-border bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">
              AI runtime
            </p>
            <h2 className="mt-2 font-semibold">Provider key setup</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Super Admin controls the platform AI provider. API keys are saved
              server-side and shown back only as a masked hint.
            </p>
            <form action={upsertAiProviderConfig} className="mt-4 space-y-3">
              <Select name="environment" label="Environment" defaultValue={activeEnvironment}>
                <option value="development">Development</option>
                <option value="production">Production</option>
              </Select>
              <Select name="provider" label="Provider" defaultValue="openrouter">
                <option value="openrouter">OpenRouter · Space Bunny Alpha</option>
                <option value="xkiro">Xkiro · Mistral Large</option>
                <option value="oaibest">OAIBEST</option>
                <option value="openai">OpenAI</option>
                <option value="airforce">Airforce</option>
              </Select>
              <Input
                name="api_key"
                label="API key"
                type="password"
                autoComplete="off"
                placeholder="Paste provider API key"
              />
              <Input
                name="base_url"
                label="Base URL"
                placeholder="https://openrouter.ai/api/v1"
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  name="analysis_model"
                  label="Analysis model"
                  placeholder="stealth/space-bunny-alpha"
                />
                <Input
                  name="embedding_model"
                  label="Embedding model"
                  placeholder="text-embedding-3-small"
                />
              </div>
              <input type="hidden" name="active" value="true" />
              <SubmitButton
                pendingLabel="Saving..."
                className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
              >
                Save and activate provider
              </SubmitButton>
            </form>
          </div>

          <div className="rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-semibold">Saved provider configs</h2>
            </div>
            <div className="divide-y divide-border">
              {aiSettings.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">
                  No saved provider keys yet. The app will use server environment
                  variables until a provider is saved and activated here.
                </p>
              ) : (
                aiSettings.map((setting) => (
                  <div key={setting.id} className="p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">
                          {providerLabel(setting.provider)} · {environmentLabel(setting.environment)}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Key {setting.api_key_hint} · Updated {formatDate(setting.updated_at)}
                        </p>
                      </div>
                      <StatusBadge value={setting.active ? "active" : "saved"} />
                    </div>
                    <form action={upsertAiProviderConfig} className="grid gap-3 md:grid-cols-2">
                      <input type="hidden" name="environment" value={setting.environment} />
                      <input type="hidden" name="provider" value={setting.provider} />
                      <Input
                        name="api_key"
                        label="Replace API key"
                        type="password"
                        autoComplete="off"
                        placeholder="Leave blank to keep saved key"
                      />
                      <Input
                        name="base_url"
                        label="Base URL"
                        defaultValue={setting.base_url ?? ""}
                      />
                      <Input
                        name="analysis_model"
                        label="Analysis model"
                        defaultValue={setting.analysis_model ?? ""}
                      />
                      <Input
                        name="embedding_model"
                        label="Embedding model"
                        defaultValue={setting.embedding_model ?? ""}
                      />
                      <input type="hidden" name="active" value="true" />
                      <SubmitButton
                        pendingLabel="Updating..."
                        className="rounded-md border border-border px-4 py-2 text-sm font-semibold"
                      >
                        Update and activate
                      </SubmitButton>
                    </form>
                    <form action={removeAiProviderConfig} className="mt-3">
                      <input type="hidden" name="setting_id" value={setting.id} />
                      <SubmitButton
                        pendingLabel="Removing..."
                        className="text-sm font-medium text-danger"
                      >
                        Remove provider config
                      </SubmitButton>
                    </form>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.3fr_420px]">
          <div className="rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-semibold">Client accounts</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-surface-strong text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Client</th>
                    <th className="px-4 py-3 font-medium">Subscription</th>
                    <th className="px-4 py-3 font-medium">Renewal</th>
                    <th className="px-4 py-3 font-medium">Payment</th>
                    <th className="px-4 py-3 font-medium">Owner</th>
                    <th className="px-4 py-3 font-medium">Priority</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {organizations.map((organization) => {
                    const account = accountByOrg.get(organization.id);
                    const subscription = latestSubscriptionByOrg.get(organization.id);
                    const pkg = subscription?.package_id
                      ? packageById.get(subscription.package_id)
                      : null;
                    const latestPayment = payments.find(
                      (payment) => payment.organization_id === organization.id,
                    );

                    return (
                      <tr key={organization.id}>
                        <td className="px-4 py-3">
                          <Link
                            href={`/super-admin/clients/${organization.id}`}
                            className="font-medium text-accent"
                          >
                            {account?.client_name ?? organization.name}
                          </Link>
                          <p className="mt-1 text-muted-foreground">
                            {account?.primary_contact_email ?? "No contact email"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={subscription?.status ?? "not_set"} />
                          <p className="mt-1 text-muted-foreground">
                            {pkg?.name ?? "No package"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {subscription?.renewal_date
                            ? formatDate(subscription.renewal_date)
                            : "Not set"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={latestPayment?.status ?? "no_payment"} />
                          <p className="mt-1 text-muted-foreground">
                            {latestPayment
                              ? formatMoney(latestPayment.amount)
                              : "No payment records"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {account?.owner_name ?? "Unassigned"}
                        </td>
                        <td className="px-4 py-3">
                          {account?.priority === "urgent" || account?.priority === "high" ? (
                            <RiskBadge level={account.priority === "urgent" ? "high" : "medium"} />
                          ) : (
                            <StatusBadge value={account?.priority ?? "normal"} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-lg border border-border bg-surface p-5">
              <h2 className="font-semibold">Create package</h2>
              <form action={createPackage} className="mt-4 space-y-3">
                <Input name="name" label="Name" required />
                <Input name="description" label="Description" />
                <div className="grid grid-cols-2 gap-3">
                  <Input name="monthly_price" label="Monthly price" type="number" />
                  <Input name="yearly_price" label="Yearly price" type="number" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input name="max_users" label="Max users" type="number" />
                  <Input name="max_creatives" label="Max creatives" type="number" />
                </div>
                <Input name="storage_limit_mb" label="Storage limit MB" type="number" />
                <label className="block">
                  <span className="text-sm font-medium">Feature flags JSON</span>
                  <textarea
                    name="feature_flags"
                    rows={4}
                    defaultValue='{"creative_checker": true}'
                    className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm"
                  />
                </label>
                <SubmitButton
                  pendingLabel="Saving..."
                  className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
                >
                  Save package
                </SubmitButton>
              </form>
            </div>

            <div className="rounded-lg border border-border bg-surface">
              <div className="border-b border-border px-5 py-4">
                <h2 className="font-semibold">Packages</h2>
              </div>
              <div className="divide-y divide-border">
                {packages.map((pkg) => (
                  <div key={pkg.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{pkg.name}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {formatMoney(pkg.monthly_price, pkg.currency)} / month
                        </p>
                      </div>
                      <StatusBadge value={pkg.active ? "active" : "archived"} />
                    </div>
                    <form action={updatePackage} className="mt-4 space-y-3">
                      <input type="hidden" name="package_id" value={pkg.id} />
                      <Input name="name" label="Name" defaultValue={pkg.name} required />
                      <Input
                        name="description"
                        label="Description"
                        defaultValue={pkg.description ?? ""}
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <Input
                          name="monthly_price"
                          label="Monthly price"
                          type="number"
                          defaultValue={pkg.monthly_price}
                        />
                        <Input
                          name="yearly_price"
                          label="Yearly price"
                          type="number"
                          defaultValue={pkg.yearly_price}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <Input
                          name="max_users"
                          label="Max users"
                          type="number"
                          defaultValue={pkg.max_users ?? ""}
                        />
                        <Input
                          name="max_creatives"
                          label="Max creatives"
                          type="number"
                          defaultValue={pkg.max_creatives ?? ""}
                        />
                      </div>
                      <Input
                        name="storage_limit_mb"
                        label="Storage limit MB"
                        type="number"
                        defaultValue={pkg.storage_limit_mb ?? ""}
                      />
                      <label className="block">
                        <span className="text-sm font-medium">Feature flags JSON</span>
                        <textarea
                          name="feature_flags"
                          rows={4}
                          defaultValue={JSON.stringify(pkg.feature_flags ?? {}, null, 2)}
                          className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm"
                        />
                      </label>
                      <SubmitButton
                        pendingLabel="Updating..."
                        className="rounded-md border border-border px-4 py-2 text-sm font-semibold"
                      >
                        Update package
                      </SubmitButton>
                    </form>
                    <div className="mt-3 flex gap-4">
                      <form action={updatePackageStatus}>
                        <input type="hidden" name="package_id" value={pkg.id} />
                        <input
                          type="hidden"
                          name="active"
                          value={pkg.active ? "false" : "true"}
                        />
                        <SubmitButton
                          pendingLabel={pkg.active ? "Archiving..." : "Activating..."}
                          className="text-sm font-medium text-accent"
                        >
                          {pkg.active ? "Archive" : "Activate"}
                        </SubmitButton>
                      </form>
                      <form action={deletePackage}>
                        <input type="hidden" name="package_id" value={pkg.id} />
                        <SubmitButton
                          pendingLabel="Deleting..."
                          className="text-sm font-medium text-danger"
                        >
                          Delete
                        </SubmitButton>
                      </form>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface p-5">
          <h2 className="font-semibold">Quick client setup</h2>
          <form action={upsertClientAccount} className="mt-4 grid gap-3 md:grid-cols-3">
            <label className="block">
              <span className="text-sm font-medium">Organization</span>
              <select
                required
                name="organization_id"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              >
                {organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
            </label>
            <Input name="client_name" label="Client display name" required />
            <Input name="primary_contact_email" label="Contact email" type="email" />
            <Input name="primary_contact_name" label="Contact name" />
            <Input name="owner_name" label="Owner / CSM" />
            <label className="block">
              <span className="text-sm font-medium">Lifecycle</span>
              <select
                name="lifecycle_status"
                defaultValue="active"
                className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
              >
                <option value="lead">Lead</option>
                <option value="onboarding">Onboarding</option>
                <option value="active">Active</option>
                <option value="at_risk">At risk</option>
                <option value="paused">Paused</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <SubmitButton
              pendingLabel="Saving..."
              className="self-end rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
            >
              Save client
            </SubmitButton>
          </form>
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
      <p className="mt-3 text-2xl font-semibold">{value}</p>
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
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <select
        {...props}
        className="mt-2 w-full rounded-md border border-border bg-background px-3 py-2"
      >
        {children}
      </select>
    </label>
  );
}

function RuntimeEnvironmentSwitch({
  activeEnvironment,
}: {
  activeEnvironment: AiRuntimeEnvironment;
}) {
  return (
    <form
      action={updateActiveAiEnvironment}
      className="hidden items-center gap-2 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium md:flex"
    >
      <span className="text-muted-foreground">AI env</span>
      <button
        name="active_environment"
        value="development"
        className={`rounded px-2 py-1 ${
          activeEnvironment === "development"
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        Dev
      </button>
      <button
        name="active_environment"
        value="production"
        className={`rounded px-2 py-1 ${
          activeEnvironment === "production"
            ? "bg-accent text-accent-foreground"
            : "text-muted-foreground hover:text-foreground"
        }`}
      >
        Prod
      </button>
    </form>
  );
}

function providerLabel(provider: AiSettingRow["provider"]) {
  if (provider === "xkiro") return "Xkiro · Mistral Large";
  if (provider === "openrouter") return "OpenRouter · Space Bunny Alpha";
  if (provider === "oaibest") return "OAIBEST";
  if (provider === "airforce") return "Airforce";
  return "OpenAI";
}

function environmentLabel(environment: AiRuntimeEnvironment) {
  return environment === "production" ? "Production" : "Development";
}
