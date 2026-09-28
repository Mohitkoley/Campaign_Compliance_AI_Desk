import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const productionProjectRefs = new Set(["qyrhwrvllknglrxabcbk"]);

type EnvLoadOptions = {
  cwd?: string;
};

function parseEnvValue(raw: string) {
  const value = raw.trim();

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;

  const contents = readFileSync(path, "utf8");

  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;

    process.env[match[1]] = parseEnvValue(match[2] ?? "");
  }
}

export function loadE2eEnv(options: EnvLoadOptions = {}) {
  const cwd = options.cwd ?? process.cwd();

  for (const file of [
    ".env",
    ".env.development",
    ".env.development.local",
    ".env.e2e",
    ".env.e2e.local",
  ]) {
    loadEnvFile(resolve(cwd, file));
  }
}

export function getSupabaseProjectRef(url = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  if (!url) return null;

  try {
    const hostname = new URL(url).hostname;
    return hostname.endsWith(".supabase.co") ? hostname.split(".")[0] : null;
  } catch {
    return null;
  }
}

export function assertSafeE2eSupabaseTarget() {
  const appEnv = process.env.APP_ENV?.toLowerCase();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const ref = getSupabaseProjectRef(url);

  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is required for E2E tests.");
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required for E2E tests.");
  }

  if (appEnv === "production" || (ref && productionProjectRefs.has(ref))) {
    throw new Error(
      `Refusing to run E2E tests against production Supabase target (${ref ?? url}).`,
    );
  }
}

export function hasUsableServiceRoleKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!key) return false;
  if (key.includes("...")) return false;
  if (/placeholder|replace|todo|your_/i.test(key)) return false;

  return key.startsWith("eyJ") || key.startsWith("sb_secret_");
}

export function ensureE2eDefaults() {
  const runId =
    process.env.E2E_RUN_ID?.replace(/[^a-zA-Z0-9-]/g, "-") ??
    `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const password = process.env.E2E_PASSWORD || `E2e-Test-${runId}!`;
  const userEmail = process.env.E2E_USER_EMAIL || `e2e-user-${runId}@example.com`;
  const platformAdminEmail =
    process.env.E2E_PLATFORM_ADMIN_EMAIL || `e2e-platform-admin-${runId}@example.com`;

  process.env.E2E_RUN_ID = runId;
  process.env.E2E_PASSWORD = password;
  process.env.E2E_USER_EMAIL = userEmail;
  process.env.E2E_PLATFORM_ADMIN_EMAIL = platformAdminEmail;

  const superAdminEmails = new Set(
    (process.env.SUPER_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
  superAdminEmails.add(platformAdminEmail.toLowerCase());
  process.env.SUPER_ADMIN_EMAILS = Array.from(superAdminEmails).join(",");
}

export function forceDeterministicAiForE2e() {
  if (process.env.E2E_USE_REAL_AI === "1") return;

  process.env.AIRFORCE_API_KEY = "";
  process.env.OPENAI_API_KEY = "";
  process.env.OPENROUTER_API_KEY = "";
  process.env.OPENROUTER_BASE_URL = "";
  process.env.GEMINI_API_KEY = "";
  process.env.OAIBEST_API_KEY = "";
  process.env.OAIBEST_BASE_URL = "";
}
