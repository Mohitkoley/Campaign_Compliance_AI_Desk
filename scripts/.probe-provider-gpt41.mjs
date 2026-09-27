// Temp probe: check model access on any provider with a minimal call.
// Usage: node scripts/.probe-provider-gpt41.mjs <provider> [model] [max_tokens]
import { loadProjectEnv } from "./env-loader.mjs";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
loadProjectEnv({ rootDir });

const provider = process.argv[2] || "openai";
const model = process.argv[3] || "gpt-4.1-mini";
const maxTokens = parseInt(process.argv[4] || "10", 10);
const providers = {
  openai: { key: process.env.OPENAI_API_KEY || "", baseUrl: "https://api.openai.com" },
  airforce: { key: process.env.AIRFORCE_API_KEY || "", baseUrl: "https://api.airforce" },
  oaibest: { key: process.env.OAIBEST_API_KEY || "", baseUrl: process.env.OAIBEST_BASE_URL || "https://api.oaibest.com" },
};
const cfg = providers[provider];
if (!cfg || !cfg.key) {
  console.log(`${provider}: NO KEY`);
  process.exit(0);
}
console.log(`${provider}: key present (len=${cfg.key.length}), base=${cfg.baseUrl}, model=${model}, max_tokens=${maxTokens}`);

const url = `${cfg.baseUrl}/v1/chat/completions`;
const body = {
  model,
  messages: [{ role: "user", content: "Reply with the single word: ok" }],
  max_tokens: maxTokens,
  temperature: 0,
};
try {
  const t0 = Date.now();
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify(body),
  });
  const ms = Date.now() - t0;
  const text = await resp.text();
  console.log(`status=${resp.status} ms=${ms}`);
  console.log(`body=${text.slice(0, 600)}`);
} catch (e) {
  console.log(`FETCH ERROR: ${e.message}`);
}
