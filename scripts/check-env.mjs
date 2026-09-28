import { loadProjectEnv, resolveAppEnv } from "./env-loader.mjs";

const appEnvArg = process.argv.find((arg) => arg.startsWith("--env="));
const appEnv = appEnvArg ? appEnvArg.slice("--env=".length) : resolveAppEnv();
const strictServer = process.argv.includes("--strict-server") || appEnv === "production";
const { loadedFiles } = loadProjectEnv({ appEnv });

const requiredPublic = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];
const requiredServer = ["SUPABASE_SERVICE_ROLE_KEY", "SUPER_ADMIN_EMAILS"];
const optionalAi = ["OPENAI_API_KEY", "OPENAI_EMBEDDING_MODEL", "OPENAI_ANALYSIS_MODEL", "OPENROUTER_API_KEY", "OPENROUTER_BASE_URL", "GEMINI_API_KEY"];
const productionSupabaseRef = "qyrhwrvllknglrxabcbk";
const developmentSupabaseRef = "lijlorazufnrezzgkrig";

function hasValue(key) {
  return Boolean(process.env[key]?.trim());
}

function validateSupabaseUrl() {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return "NEXT_PUBLIC_SUPABASE_URL must use https.";
    if (!url.hostname.endsWith(".supabase.co")) {
      return "NEXT_PUBLIC_SUPABASE_URL should point at a Supabase project URL.";
    }
  } catch {
    return "NEXT_PUBLIC_SUPABASE_URL must be a valid URL.";
  }

  return null;
}

function validatePublishableKey() {
  const value = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!value) return null;

  if (value.startsWith("sb_publishable_")) return null;
  if (value.split(".").length === 3) return null;

  return "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key or legacy anon JWT.";
}

const errors = [
  ...requiredPublic.filter((key) => !hasValue(key)).map((key) => `${key} is required.`),
  validateSupabaseUrl(),
  validatePublishableKey(),
].filter(Boolean);

const warnings = [
  ...(!strictServer
    ? requiredServer.filter((key) => !hasValue(key)).map((key) => `${key} is missing; super-admin/RAG writes will be disabled.`)
    : []),
  ...optionalAi.filter((key) => !hasValue(key)).map((key) => `${key} is missing; AI-backed RAG may fall back or fail.`),
];

if (strictServer) {
  errors.push(
    ...requiredServer.filter((key) => !hasValue(key)).map((key) => `${key} is required for ${appEnv}.`),
  );
}

if (process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) {
  errors.push("SUPABASE_SERVICE_ROLE_KEY must never be exposed as NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY.");
}

if (appEnv === "development") {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  if (supabaseUrl.includes(productionSupabaseRef)) {
    errors.push("Development is pointing at the production Supabase project.");
  }

  if (serviceRoleKey.includes(productionSupabaseRef)) {
    errors.push("Development has the production Supabase service-role key loaded.");
  }

  if (!supabaseUrl.includes(developmentSupabaseRef)) {
    warnings.push("Development is not pointing at campaign-compliance-dev.");
  }
}

console.log(`Environment: ${appEnv}`);
console.log(`Loaded files: ${loadedFiles.length ? loadedFiles.join(", ") : "none"}`);

if (warnings.length) {
  console.warn(`Warnings:\n${warnings.map((warning) => `- ${warning}`).join("\n")}`);
}

if (errors.length) {
  console.error(`Errors:\n${errors.map((error) => `- ${error}`).join("\n")}`);
  process.exit(1);
}

console.log("Environment check passed.");
