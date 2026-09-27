// Probe: reproduce the 'Cannot read properties of undefined (reading rest)' RAG error
import { loadProjectEnv } from "./env-loader.mjs";
import { createClient } from "@supabase/supabase-js";

loadProjectEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
console.log("env present:", Boolean(url && key));
if (!url || !key) process.exit(2);

const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Path A: call client.rpc directly (method invocation keeps `this`)
try {
  const { data, error } = await client.rpc("match_compliance_chunks", {
    query_embedding: "[0.1,0.2,0.3]",
    match_threshold: 0.15,
    match_count: 8,
    source_types: ["eci", "party", "client"],
    organization_scope: null,
    required_tags: null,
  });
  console.log("A direct rpc: data?", Array.isArray(data), "err?", error?.message ?? null);
} catch (e) {
  console.log("A direct rpc THREW:", e.message);
}

// Path B: extracted unbound function (harness style cast)
try {
  const fn = client.rpc;
  const { data, error } = await fn("match_compliance_chunks", {
    query_embedding: "[0.1,0.2,0.3]",
    match_threshold: 0.15,
    match_count: 8,
    source_types: ["eci", "party", "client"],
    organization_scope: null,
    required_tags: null,
  });
  console.log("B extracted rpc: data?", Array.isArray(data), "err?", error?.message ?? null);
} catch (e) {
  console.log("B extracted rpc THREW:", e.message);
  console.log("B stack:", e.stack.split("\n").slice(0, 6).join("\n"));
}

// Path C: direct .from() select as sanity
try {
  const { data, error } = await client.from("knowledge_chunks").select("id").limit(1);
  console.log("C from select: data?", Array.isArray(data), "err?", error?.message ?? null);
} catch (e) {
  console.log("C from select THREW:", e.message);
}
