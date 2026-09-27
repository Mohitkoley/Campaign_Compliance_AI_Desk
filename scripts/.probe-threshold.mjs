// Probe: check similarity distribution for non-English benchmark inputs
// against match_compliance_chunks at various thresholds. Never prints keys.
import { loadProjectEnv } from "./env-loader.mjs";
import { readFileSync } from "node:fs";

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
  const trimmed = input.trim();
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
  if (!response.ok) throw new Error(`embedding failed (${response.status})`);
  return payload?.data?.[0]?.embedding ?? null;
}

async function callRpc(embedding, threshold) {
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
      match_threshold: threshold,
      match_count: 8,
      source_types: ["eci", "party", "client"],
      organization_scope: null,
      required_tags: null,
    }),
  });
  if (!response.ok) throw new Error(`rpc failed (${response.status})`);
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

async function main() {
  const suite = JSON.parse(
    readFileSync(new URL("../lib/evals/compliance-benchmark-v2.json", import.meta.url), "utf8"),
  );
  const cases = suite.testCases;
  const probeIds = ["TC-017", "TC-059", "TC-106", "TC-156", "TC-001"];
  for (const id of probeIds) {
    const tc = cases.find((c) => c.id === id);
    if (!tc) continue;
    const embedding = await generateEmbedding(tc.input);
    let sims = [];
    for (const t of [0.15, 0.0, -1.0]) {
      const rows = await callRpc(embedding, t);
      if (t === -1.0) sims = rows.map((r) => Number(r.similarity));
      console.log(
        `${id} lang=${tc.expected?.language} ct=${tc.contentType} threshold=${t} -> ${rows.length} chunks` +
          (t === -1.0 && rows.length ? ` sims=[${sims.slice(0, 8).map((s) => s.toFixed(3)).join(",")}]` : ""),
      );
    }
  }
  console.log("PROBE DONE");
}

main().catch((e) => {
  console.log(`PROBE FAIL: ${e.message}`);
  process.exit(7);
});
