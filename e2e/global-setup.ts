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

async function profileForUser(
  supabase: SupabaseClient,
  userId: string,
) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { data } = await supabase
      .from("profiles")
      .select("id, organization_id")
      .eq("id", userId)
      .maybeSingle<{ id: string; organization_id: string }>();

    if (data) return data;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  return null;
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
  const profile = userId ? await profileForUser(supabase, userId) : null;

  if (profile) {
    await supabase
      .from("profiles")
      .update({ full_name: account.fullName })
      .eq("id", profile.id);
  }

  return {
    ...account,
    userId,
    organizationId: profile?.organization_id ?? null,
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
