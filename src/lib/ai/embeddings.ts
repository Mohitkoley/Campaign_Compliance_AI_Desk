const openAiEmbeddingEndpoint = "https://api.openai.com/v1/embeddings";

export const defaultEmbeddingModel =
  process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";

type EmbeddingResponse = {
  data?: Array<{ embedding?: number[] }>;
  error?: { message?: string };
};

export async function generateEmbedding(input: string) {
  const apiKey = process.env.OPENAI_API_KEY;
  const trimmed = input.trim();

  if (!apiKey || !trimmed) {
    return null;
  }

  const response = await fetch(openAiEmbeddingEndpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: trimmed.slice(0, 24000),
      model: defaultEmbeddingModel,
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
