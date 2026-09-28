import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type AiProvider = "openai" | "oaibest" | "airforce" | "xkiro" | "openrouter";
export type AiRuntimeEnvironment = "development" | "production";

export type EffectiveAiProviderConfig = {
  provider: AiProvider;
  environment: AiRuntimeEnvironment;
  apiKey: string;
  baseUrl: string;
  analysisModel: string;
  embeddingModel: string;
  source: "platform" | "env";
};

type PlatformRuntimeRow = {
  active_environment: AiRuntimeEnvironment;
};

type PlatformAiSettingRow = {
  environment: AiRuntimeEnvironment;
  provider: AiProvider;
  api_key: string;
  base_url: string | null;
  analysis_model: string | null;
  embedding_model: string | null;
};

const defaultAnalysisModel = process.env.OPENAI_ANALYSIS_MODEL || "gpt-4o-mini";
const defaultEmbeddingModel = process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
const xkiroAnalysisModel = process.env.XKIRO_ANALYSIS_MODEL || "mistralai/mistral-large-2512";
const xkiroEmbeddingModel = process.env.XKIRO_EMBEDDING_MODEL || defaultEmbeddingModel;
const openrouterAnalysisModel = process.env.OPENROUTER_ANALYSIS_MODEL || "stealth/space-bunny-alpha";
const openrouterEmbeddingModel = process.env.OPENROUTER_EMBEDDING_MODEL || defaultEmbeddingModel;

export function normalizeOpenAiBaseUrl(baseUrl: string) {
  const trimmed = baseUrl.replace(/\/+$/, "");
  return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
}

export function openAiCompatibleEndpoint(baseUrl: string, path: "chat/completions" | "embeddings") {
  return `${normalizeOpenAiBaseUrl(baseUrl)}/${path}`;
}

function currentProcessEnvironment(): AiRuntimeEnvironment {
  if (process.env.AI_RUNTIME_ENV === "production" || process.env.APP_ENV === "production") {
    return "production";
  }

  return "development";
}

function envFallbackConfig(): EffectiveAiProviderConfig | null {
  if (process.env.OPENROUTER_API_KEY) {
    return {
      provider: "openrouter",
      environment: currentProcessEnvironment(),
      apiKey: process.env.OPENROUTER_API_KEY,
      baseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
      analysisModel: openrouterAnalysisModel,
      embeddingModel: openrouterEmbeddingModel,
      source: "env",
    };
  }

  if (process.env.XKIRO_API_KEY) {
    return {
      provider: "xkiro",
      environment: currentProcessEnvironment(),
      apiKey: process.env.XKIRO_API_KEY,
      baseUrl: process.env.XKIRO_BASE_URL || "https://api.xkiro.com/v1",
      analysisModel: xkiroAnalysisModel,
      embeddingModel: xkiroEmbeddingModel,
      source: "env",
    };
  }

  if (process.env.OAIBEST_API_KEY) {
    return {
      provider: "oaibest",
      environment: currentProcessEnvironment(),
      apiKey: process.env.OAIBEST_API_KEY,
      baseUrl: process.env.OAIBEST_BASE_URL || "https://api.oaibest.com",
      analysisModel: defaultAnalysisModel,
      embeddingModel: defaultEmbeddingModel,
      source: "env",
    };
  }

  if (process.env.OPENAI_API_KEY) {
    return {
      provider: "openai",
      environment: currentProcessEnvironment(),
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: "https://api.openai.com",
      analysisModel: defaultAnalysisModel,
      embeddingModel: defaultEmbeddingModel,
      source: "env",
    };
  }

  if (process.env.AIRFORCE_API_KEY) {
    return {
      provider: "airforce",
      environment: currentProcessEnvironment(),
      apiKey: process.env.AIRFORCE_API_KEY,
      baseUrl: "https://api.airforce",
      analysisModel: defaultAnalysisModel,
      embeddingModel: defaultEmbeddingModel,
      source: "env",
    };
  }

  return null;
}

function defaultBaseUrl(provider: AiProvider) {
  if (provider === "openrouter") return process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";
  if (provider === "xkiro") return process.env.XKIRO_BASE_URL || "https://api.xkiro.com/v1";
  if (provider === "oaibest") return process.env.OAIBEST_BASE_URL || "https://api.oaibest.com";
  if (provider === "airforce") return "https://api.airforce";
  return "https://api.openai.com";
}

export async function getActiveAiRuntimeEnvironment() {
  const admin = createSupabaseAdminClient();

  if (!admin) return currentProcessEnvironment();

  const { data } = await admin
    .from("platform_runtime_settings")
    .select("active_environment")
    .eq("id", true)
    .maybeSingle<PlatformRuntimeRow>();

  return data?.active_environment ?? currentProcessEnvironment();
}

export async function getEffectiveAiProviderConfig(): Promise<EffectiveAiProviderConfig | null> {
  const admin = createSupabaseAdminClient();
  const fallback = envFallbackConfig();

  if (!admin) return fallback;

  const environment = await getActiveAiRuntimeEnvironment().catch(() => currentProcessEnvironment());
  const { data, error } = await admin
    .from("platform_ai_settings")
    .select("environment, provider, api_key, base_url, analysis_model, embedding_model")
    .eq("environment", environment)
    .eq("active", true)
    .maybeSingle<PlatformAiSettingRow>();

  if (error || !data?.api_key) return fallback;

  return {
    provider: data.provider,
    environment: data.environment,
    apiKey: data.api_key,
    baseUrl: data.base_url || defaultBaseUrl(data.provider),
    analysisModel: data.analysis_model || (
      data.provider === "xkiro"
        ? xkiroAnalysisModel
        : data.provider === "openrouter"
          ? openrouterAnalysisModel
          : defaultAnalysisModel
    ),
    embeddingModel: data.embedding_model || (
      data.provider === "xkiro"
        ? xkiroEmbeddingModel
        : data.provider === "openrouter"
          ? openrouterEmbeddingModel
          : defaultEmbeddingModel
    ),
    source: "platform",
  };
}
