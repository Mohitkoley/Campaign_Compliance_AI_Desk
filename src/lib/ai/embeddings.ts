import {
  getEffectiveAiProviderConfig,
  openAiCompatibleEndpoint,
} from "@/lib/ai/provider-config";

type EmbeddingResponse = {
  data?: Array<{ embedding?: number[] }>;
  error?: { message?: string };
};

export async function generateEmbedding(input: string) {
  const config = await getEffectiveAiProviderConfig();
  const trimmed = input.trim();

  if (!config || !trimmed) {
    return null;
  }

  const response = await fetch(openAiCompatibleEndpoint(config.baseUrl, "embeddings"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: trimmed.slice(0, 24000),
      model: config.embeddingModel,
      encoding_format: "float",
    }),
  });

  const payload = (await response.json()) as EmbeddingResponse;

  if (!response.ok) {
    throw new Error(
      payload.error?.message ?? `OpenAI embedding request failed: ${response.status}`,
    );
  }

  return payload.data?.[0]?.embedding ?? null;
}

export function vectorLiteral(embedding: number[]) {
  return `[${embedding.join(",")}]`;
}
