"use server";

import { revalidatePath } from "next/cache";

import { requirePlatformAdmin } from "@/lib/platform-admin";

function getString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function getNumber(formData: FormData, key: string) {
  const value = getString(formData, key);
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function maskApiKey(apiKey: string) {
  if (apiKey.length <= 8) return "saved";
  return `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`;
}

function parseFeatureFlags(formData: FormData) {
  const featureFlagsText = getString(formData, "feature_flags");
  if (!featureFlagsText) return {};

  try {
    return JSON.parse(featureFlagsText) as Record<string, unknown>;
  } catch {
    throw new Error("Feature flags must be valid JSON.");
  }
}

async function writeAudit({
  action,
  entityType,
  entityId,
  organizationId,
  metadata,
}: {
  action: string;
  entityType: string;
  entityId?: string | null;
  organizationId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const context = await requirePlatformAdmin();

  await context.admin.from("platform_admin_audit_logs").insert({
    actor_email: context.email,
    action,
    entity_type: entityType,
    entity_id: entityId || null,
    organization_id: organizationId || null,
    metadata: metadata ?? {},
  });
}

export async function upsertClientAccount(formData: FormData) {
  const context = await requirePlatformAdmin();
  const organizationId = getString(formData, "organization_id");
  const clientName = getString(formData, "client_name");

  if (!organizationId || !clientName) {
    throw new Error("Organization and client name are required.");
  }

  const payload = {
    organization_id: organizationId,
    client_name: clientName,
    primary_contact_name: getString(formData, "primary_contact_name") || null,
    primary_contact_email: getString(formData, "primary_contact_email") || null,
    primary_contact_phone: getString(formData, "primary_contact_phone") || null,
    lifecycle_status: getString(formData, "lifecycle_status") || "lead",
    onboarding_status: getString(formData, "onboarding_status") || "not_started",
    internal_notes: getString(formData, "internal_notes") || null,
    owner_name: getString(formData, "owner_name") || null,
    priority: getString(formData, "priority") || "normal",
  };

  const { data, error } = await context.admin
    .from("client_accounts")
    .upsert(payload, { onConflict: "organization_id" })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "client_account.upserted",
    entityType: "client_account",
    entityId: data?.id,
    organizationId,
    metadata: payload,
  });

  revalidatePath("/super-admin");
  revalidatePath(`/super-admin/clients/${organizationId}`);
}

export async function createPackage(formData: FormData) {
  const context = await requirePlatformAdmin();
  const name = getString(formData, "name");

  if (!name) {
    throw new Error("Package name is required.");
  }

  const payload = {
    name,
    description: getString(formData, "description") || null,
    monthly_price: getNumber(formData, "monthly_price") ?? 0,
    yearly_price: getNumber(formData, "yearly_price") ?? 0,
    currency: getString(formData, "currency") || "INR",
    max_users: getNumber(formData, "max_users"),
    max_creatives: getNumber(formData, "max_creatives"),
    storage_limit_mb: getNumber(formData, "storage_limit_mb"),
    feature_flags: parseFeatureFlags(formData),
    active: getString(formData, "active") !== "false",
  };

  const { data, error } = await context.admin
    .from("subscription_packages")
    .insert(payload)
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "subscription_package.created",
    entityType: "subscription_package",
    entityId: data?.id,
    metadata: payload,
  });

  revalidatePath("/super-admin");
}

export async function updatePackage(formData: FormData) {
  const context = await requirePlatformAdmin();
  const packageId = getString(formData, "package_id");
  const name = getString(formData, "name");

  if (!packageId || !name) {
    throw new Error("Package id and name are required.");
  }

  const payload = {
    name,
    description: getString(formData, "description") || null,
    monthly_price: getNumber(formData, "monthly_price") ?? 0,
    yearly_price: getNumber(formData, "yearly_price") ?? 0,
    currency: getString(formData, "currency") || "INR",
    max_users: getNumber(formData, "max_users"),
    max_creatives: getNumber(formData, "max_creatives"),
    storage_limit_mb: getNumber(formData, "storage_limit_mb"),
    feature_flags: parseFeatureFlags(formData),
  };

  const { error } = await context.admin
    .from("subscription_packages")
    .update(payload)
    .eq("id", packageId);

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "subscription_package.updated",
    entityType: "subscription_package",
    entityId: packageId,
    metadata: payload,
  });

  revalidatePath("/super-admin");
}

export async function updatePackageStatus(formData: FormData) {
  const context = await requirePlatformAdmin();
  const packageId = getString(formData, "package_id");
  const active = getString(formData, "active") === "true";

  if (!packageId) throw new Error("Package id is required.");

  const { error } = await context.admin
    .from("subscription_packages")
    .update({ active })
    .eq("id", packageId);

  if (error) throw new Error(error.message);

  await writeAudit({
    action: active
      ? "subscription_package.activated"
      : "subscription_package.archived",
    entityType: "subscription_package",
    entityId: packageId,
    metadata: { active },
  });

  revalidatePath("/super-admin");
}

export async function deletePackage(formData: FormData) {
  const context = await requirePlatformAdmin();
  const packageId = getString(formData, "package_id");

  if (!packageId) throw new Error("Package id is required.");

  const { error } = await context.admin
    .from("subscription_packages")
    .delete()
    .eq("id", packageId);

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "subscription_package.deleted",
    entityType: "subscription_package",
    entityId: packageId,
  });

  revalidatePath("/super-admin");
}

export async function updateActiveAiEnvironment(formData: FormData) {
  const context = await requirePlatformAdmin();
  const environment = getString(formData, "active_environment");

  if (environment !== "development" && environment !== "production") {
    throw new Error("Choose development or production.");
  }

  const { error } = await context.admin
    .from("platform_runtime_settings")
    .upsert({ id: true, active_environment: environment }, { onConflict: "id" });

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "platform_ai_runtime.updated",
    entityType: "platform_runtime_settings",
    metadata: { active_environment: environment },
  });

  revalidatePath("/super-admin");
}

export async function upsertAiProviderConfig(formData: FormData) {
  const context = await requirePlatformAdmin();
  const environment = getString(formData, "environment");
  const provider = getString(formData, "provider");
  const apiKey = getString(formData, "api_key");

  if (environment !== "development" && environment !== "production") {
    throw new Error("Choose development or production.");
  }

  if (provider !== "openai" && provider !== "oaibest" && provider !== "airforce" && provider !== "xkiro" && provider !== "openrouter") {
    throw new Error("Choose a supported provider.");
  }

  const { data: existing, error: existingError } = await context.admin
    .from("platform_ai_settings")
    .select("api_key, api_key_hint")
    .eq("environment", environment)
    .eq("provider", provider)
    .maybeSingle<{ api_key: string; api_key_hint: string }>();

  if (existingError) throw new Error(existingError.message);
  if (!apiKey && !existing?.api_key) {
    throw new Error("API key is required the first time you save a provider.");
  }

  const shouldActivate = getString(formData, "active") === "true";
  const payload = {
    environment,
    provider,
    api_key: apiKey || existing?.api_key,
    api_key_hint: apiKey ? maskApiKey(apiKey) : existing?.api_key_hint,
    base_url: getString(formData, "base_url") || null,
    analysis_model: getString(formData, "analysis_model") || null,
    embedding_model: getString(formData, "embedding_model") || null,
    active: shouldActivate,
  };

  if (shouldActivate) {
    const { error } = await context.admin
      .from("platform_ai_settings")
      .update({ active: false })
      .eq("environment", environment)
      .neq("provider", provider);

    if (error) throw new Error(error.message);
  }

  const { data, error } = await context.admin
    .from("platform_ai_settings")
    .upsert(payload, { onConflict: "environment,provider" })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "platform_ai_provider.upserted",
    entityType: "platform_ai_settings",
    entityId: data?.id,
    metadata: {
      environment,
      provider,
      api_key_hint: payload.api_key_hint,
      base_url: payload.base_url,
      analysis_model: payload.analysis_model,
      embedding_model: payload.embedding_model,
      active: payload.active,
    },
  });

  revalidatePath("/super-admin");
}

export async function removeAiProviderConfig(formData: FormData) {
  const context = await requirePlatformAdmin();
  const settingId = getString(formData, "setting_id");

  if (!settingId) throw new Error("Provider setting id is required.");

  const { error } = await context.admin
    .from("platform_ai_settings")
    .delete()
    .eq("id", settingId);

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "platform_ai_provider.removed",
    entityType: "platform_ai_settings",
    entityId: settingId,
  });

  revalidatePath("/super-admin");
}

export async function upsertSubscription(formData: FormData) {
  const context = await requirePlatformAdmin();
  const organizationId = getString(formData, "organization_id");
  const subscriptionId = getString(formData, "subscription_id");

  if (!organizationId) throw new Error("Organization id is required.");

  const payload = {
    organization_id: organizationId,
    package_id: getString(formData, "package_id") || null,
    status: getString(formData, "status") || "trialing",
    billing_cycle: getString(formData, "billing_cycle") || "monthly",
    start_date: getString(formData, "start_date") || new Date().toISOString().slice(0, 10),
    renewal_date: getString(formData, "renewal_date") || null,
    due_date: getString(formData, "due_date") || null,
    seat_count: getNumber(formData, "seat_count") ?? 1,
    amount: getNumber(formData, "amount") ?? 0,
    discount: getNumber(formData, "discount") ?? 0,
    payment_notes: getString(formData, "payment_notes") || null,
  };

  const query = subscriptionId
    ? context.admin
        .from("client_subscriptions")
        .update(payload)
        .eq("id", subscriptionId)
        .select("id")
        .single()
    : context.admin
        .from("client_subscriptions")
        .insert(payload)
        .select("id")
        .single();

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  await writeAudit({
    action: subscriptionId
      ? "client_subscription.updated"
      : "client_subscription.created",
    entityType: "client_subscription",
    entityId: data?.id,
    organizationId,
    metadata: payload,
  });

  revalidatePath("/super-admin");
  revalidatePath(`/super-admin/clients/${organizationId}`);
}

export async function createPayment(formData: FormData) {
  const context = await requirePlatformAdmin();
  const organizationId = getString(formData, "organization_id");

  if (!organizationId) throw new Error("Organization id is required.");

  const payload = {
    organization_id: organizationId,
    subscription_id: getString(formData, "subscription_id") || null,
    amount: getNumber(formData, "amount") ?? 0,
    currency: getString(formData, "currency") || "INR",
    due_date: getString(formData, "due_date") || null,
    paid_date: getString(formData, "paid_date") || null,
    method: getString(formData, "method") || null,
    reference_number: getString(formData, "reference_number") || null,
    status: getString(formData, "status") || "unpaid",
    notes: getString(formData, "notes") || null,
  };

  const { data, error } = await context.admin
    .from("client_payments")
    .insert(payload)
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "client_payment.created",
    entityType: "client_payment",
    entityId: data?.id,
    organizationId,
    metadata: payload,
  });

  revalidatePath("/super-admin");
  revalidatePath(`/super-admin/clients/${organizationId}`);
}

export async function createInteraction(formData: FormData) {
  const context = await requirePlatformAdmin();
  const organizationId = getString(formData, "organization_id");
  const subject = getString(formData, "subject");

  if (!organizationId || !subject) {
    throw new Error("Organization id and subject are required.");
  }

  const payload = {
    organization_id: organizationId,
    interaction_type: getString(formData, "interaction_type") || "note",
    subject,
    notes: getString(formData, "notes") || null,
    follow_up_date: getString(formData, "follow_up_date") || null,
    created_by_email: context.email,
  };

  const { data, error } = await context.admin
    .from("client_interactions")
    .insert(payload)
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  await writeAudit({
    action: "client_interaction.created",
    entityType: "client_interaction",
    entityId: data?.id,
    organizationId,
    metadata: payload,
  });

  revalidatePath(`/super-admin/clients/${organizationId}`);
}
