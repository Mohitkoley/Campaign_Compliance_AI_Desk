const OAIBEST_API_KEY = process.env.OAIBEST_API_KEY;
const OAIBEST_BASE_URL = process.env.OAIBEST_BASE_URL;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const AIRFORCE_API_KEY = process.env.AIRFORCE_API_KEY;

function getEmbeddingEndpoint() {
  if (OAIBEST_API_KEY && OAIBEST_BASE_URL) {
    return `${OAIBEST_BASE_URL}/v1/embeddings`;
  }
  if (OPENAI_API_KEY) {
    return "https://api.openai.com/v1/embeddings";
  }
  if (AIRFORCE_API_KEY) {
    return "https://api.airforce/v1/embeddings";
  }
  return "https://api.openai.com/v1/embeddings";
}

function getEmbeddingApiKey() {
  return OAIBEST_API_KEY || OPENAI_API_KEY || AIRFORCE_API_KEY;
}

type EmbeddingResponse = {
  data?: Array<{ embedding?: number[] }>;
  error?: { message?: string };
};

export const defaultEmbeddingModel =
  process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";

export async function generateEmbedding(input: string) {
  const apiKey = getEmbeddingApiKey();
  const trimmed = input.trim();

  if (!apiKey || !trimmed) {
    return null;
  }

  const response = await fetch(getEmbeddingEndpoint(), {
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
