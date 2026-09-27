// Probe: verify the direct PostgREST fetch path for match_compliance_chunks
// (bypasses broken supabase-js .rpc()). Never prints API keys.
import { loadProjectEnv } from "./env-loader.mjs";

loadProjectEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log("PROBE FAIL: missing SUPABASE env");
  process.exit(2);
}

function resolveProvider() {
  const candidates = [
    { provider: "oaibest", key: process.env.OAIBEST_API_KEY || "", baseUrl: process.env.OAIBEST_BASE_URL || "https://api.oaibest.com" },
    { provider: "openai", key: process.env.OPENAI_API_KEY || "", baseUrl: "https://api.openai.com" },
    { provider: "airforce", key: process.env.AIRFORCE_API_KEY || "", baseUrl: "https://api.airforce" },
  ];
  for (const c of candidates) {
    if (c.key) return c;
  }
  return null;
}

async function generateEmbedding(input) {
  const cfg = resolveProvider();
  if (!cfg) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const base = cfg.baseUrl.replace(/\/+$/, "");
  const endpoint = (base.endsWith("/v1") ? base : `${base}/v1`) + "/embeddings";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      input: trimmed.slice(0, 24000),
      model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small",
      encoding_format: "float",
    }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    console.log(`PROBE FAIL: embedding request failed (${response.status}): ${payload?.error?.message ?? ""}`);
    return null;
  }
  return payload?.data?.[0]?.embedding ?? null;
}

async function main() {
  const query = "Election Commission of India guidelines on AI-generated content in campaign advertisements during elections";
  const embedding = await generateEmbedding(query);
  if (!embedding) {
    console.log("PROBE FAIL: no embedding returned");
    process.exit(2);
  }
  console.log(`PROBE: embedding dim=${embedding.length}`);

  const endpoint = `${url.replace(/\/+$/, "")}/rest/v1/rpc/match_compliance_chunks`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      query_embedding: `[${embedding.join(",")}]`,
      match_threshold: 0.15,
      match_count: 8,
      source_types: ["eci", "party", "client"],
      organization_scope: null,
      required_tags: null,
    }),
  });

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    console.log(`PROBE FAIL: RPC HTTP ${response.status}: ${text.slice(0, 300)}`);
    process.exit(3);
  }
  let rows = null;
  try {
    rows = JSON.parse(text);
  } catch {
    console.log(`PROBE FAIL: non-JSON response: ${text.slice(0, 200)}`);
    process.exit(4);
  }
  if (!Array.isArray(rows)) {
    console.log(`PROBE FAIL: unexpected response shape: ${text.slice(0, 200)}`);
    process.exit(5);
  }
  console.log(`PROBE OK: retrieved ${rows.length} chunks`);
  for (const r of rows) {
    console.log(
      `  - ${r.source_type} | ${r.source_title} | ${r.section_heading} | sim=${Number(r.similarity).toFixed(4)} | contentLen=${String(r.content ?? "").length}`,
    );
  }
  if (rows.length === 0) {
    console.log("PROBE WARN: 0 chunks retrieved (check threshold / DB contents)");
    process.exit(6);
  }
  console.log("PROBE PASS: direct PostgREST fetch path works");
}

main().catch((e) => {
  console.log(`PROBE FAIL: ${e.message}`);
  process.exit(7);
});
