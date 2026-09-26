import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  assertSafeE2eSupabaseTarget,
  ensureE2eDefaults,
  forceDeterministicAiForE2e,
  getSupabaseProjectRef,
  hasUsableServiceRoleKey,
  loadE2eEnv,
} from "./helpers/env";
import { authDir, e2eStatePath, type E2eAccount, type E2eState } from "./helpers/state";

/**
 * Sign-up no longer creates a workspace (see migration 0009), so each seeded
 * user gets one here, with the user as its admin, as the welcome screen would.
 */
async function createWorkspaceFor(
  supabase: SupabaseClient,
  userId: string,
  account: E2eAccount,
) {
  const { data: organization, error } = await supabase
    .from("organizations")
    .insert({ name: `${account.fullName} workspace`, organization_type: "other", created_by: userId })
    .select("id")
    .single<{ id: string }>();

  if (error || !organization) {
    throw new Error(`Unable to create E2E workspace for ${account.email}: ${error?.message}`);
  }

  const { error: profileError } = await supabase.from("profiles").insert({
    id: userId,
    organization_id: organization.id,
    full_name: account.fullName,
    role: "admin",
  });

  if (profileError) {
    throw new Error(`Unable to create E2E profile for ${account.email}: ${profileError.message}`);
  }

  return organization.id;
}

async function createConfirmedUser(account: E2eAccount) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) return account;

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await supabase.auth.admin.createUser({
    email: account.email,
    password: account.password,
    email_confirm: true,
    user_metadata: { full_name: account.fullName },
  });

  if (error) {
    throw new Error(`Unable to create E2E user ${account.email}: ${error.message}`);
  }

  const userId = data.user?.id ?? null;
  const organizationId = userId ? await createWorkspaceFor(supabase, userId, account) : null;

  return {
    ...account,
    userId,
    organizationId,
  };
}

async function globalSetup() {
  loadE2eEnv();
  ensureE2eDefaults();
  forceDeterministicAiForE2e();
  assertSafeE2eSupabaseTarget();

  mkdirSync(authDir, { recursive: true });

  const runId = process.env.E2E_RUN_ID!;
  const password = process.env.E2E_PASSWORD!;
  const hasServiceRole = hasUsableServiceRoleKey();
  const user: E2eAccount = {
    email: process.env.E2E_USER_EMAIL!,
    password,
    fullName: `E2E User ${runId}`,
  };
  const platformAdmin: E2eAccount = {
    email: process.env.E2E_PLATFORM_ADMIN_EMAIL!,
    password,
    fullName: `E2E Platform Admin ${runId}`,
  };

  const seededUser = hasServiceRole ? await createConfirmedUser(user) : user;
  const seededPlatformAdmin = hasServiceRole
    ? await createConfirmedUser(platformAdmin)
    : platformAdmin;

  const state: E2eState = {
    runId,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    supabaseRef: getSupabaseProjectRef(),
    hasServiceRole,
    user: seededUser,
    platformAdmin: seededPlatformAdmin,
    platformAdminAvailable: hasServiceRole,
  };

  writeFileSync(e2eStatePath, `${JSON.stringify(state, null, 2)}\n`);
}

export default globalSetup;
