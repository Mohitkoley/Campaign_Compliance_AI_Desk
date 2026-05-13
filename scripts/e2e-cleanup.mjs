import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

function parseEnvValue(raw) {
  const value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function loadEnvFile(path) {
  if (!existsSync(path)) return;

  const contents = readFileSync(path, "utf8");
  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (match) process.env[match[1]] = parseEnvValue(match[2] ?? "");
  }
}

for (const file of [
  ".env",
  ".env.development",
  ".env.development.local",
  ".env.e2e",
  ".env.e2e.local",
]) {
  loadEnvFile(resolve(process.cwd(), file));
}

const statePath = resolve(process.cwd(), "e2e/.auth/state.json");
if (!existsSync(statePath)) {
  console.log("No E2E state file found. Nothing to clean.");
  process.exit(0);
}

const state = JSON.parse(readFileSync(statePath, "utf8"));
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey || serviceRoleKey.includes("...")) {
  console.error("SUPABASE_SERVICE_ROLE_KEY is required for E2E cleanup.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const userIds = [state.user?.userId, state.platformAdmin?.userId].filter(Boolean);
const organizationIds = [
  state.user?.organizationId,
  state.platformAdmin?.organizationId,
].filter(Boolean);
const runId = state.runId;

async function deleteFrom(table, column, values) {
  if (!values.length) return;
  const { error } = await supabase.from(table).delete().in(column, values);
  if (error) console.warn(`Cleanup warning for ${table}: ${error.message}`);
}

async function run() {
  await deleteFrom("analysis_context_links", "organization_id", organizationIds);
  await deleteFrom("human_reviews", "organization_id", organizationIds);
  await deleteFrom("analysis_results", "organization_id", organizationIds);
  await deleteFrom("creatives", "organization_id", organizationIds);
  await deleteFrom("mcmc_items", "organization_id", organizationIds);
  await deleteFrom("evidence_items", "organization_id", organizationIds);
  await deleteFrom("vault_items", "organization_id", organizationIds);
  await deleteFrom("audit_logs", "organization_id", organizationIds);
  await deleteFrom("client_interactions", "organization_id", organizationIds);
  await deleteFrom("client_payments", "organization_id", organizationIds);
  await deleteFrom("client_subscriptions", "organization_id", organizationIds);
  await deleteFrom("client_accounts", "organization_id", organizationIds);
  await deleteFrom("platform_admin_audit_logs", "organization_id", organizationIds);

  if (runId) {
    await supabase
      .from("subscription_packages")
      .delete()
      .ilike("name", `%${runId}%`);
  }

  await deleteFrom("profiles", "organization_id", organizationIds);
  await deleteFrom("organizations", "id", organizationIds);

  for (const userId of userIds) {
    const { error } = await supabase.auth.admin.deleteUser(userId);
    if (error) console.warn(`Cleanup warning for auth user ${userId}: ${error.message}`);
  }

  console.log(
    `E2E cleanup complete for run ${runId}: ${userIds.length} users, ${organizationIds.length} organizations.`,
  );
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
