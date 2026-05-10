import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const rootDir = process.cwd();
const eciDir = path.join(rootDir, "resources", "eci");

loadEnv(".env.local");
loadEnv(".env");

const embeddingModel = process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";

function loadEnv(fileName) {
  const filePath = path.join(rootDir, fileName);
  if (!existsSync(filePath)) return;

  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...rest] = trimmed.split("=");
    if (!process.env[key]) {
      process.env[key] = rest.join("=").replace(/^["']|["']$/g, "");
    }
  }
}

function requiredEnv(key) {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required.`);
  return value;
}

function checksum(value) {
  return createHash("sha256").update(value).digest("hex");
}

function titleFromFile(fileName) {
  return fileName
    .replace(/\.md$/, "")
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function tagsForText(text) {
  const lower = text.toLowerCase();
  const tags = new Set(["eci"]);

  for (const [tag, words] of [
    ["ai-labelling", ["ai", "synthetic", "label", "deepfake"]],
    ["mcmc", ["mcmc", "pre-certification", "advertisement"]],
    ["social-media", ["social media", "fake news", "impersonation"]],
    ["mcc", ["model code", "mcc", "communal", "caste", "religion"]],
    ["voting-process", ["voting", "polling", "evm"]],
  ]) {
    if (words.some((word) => lower.includes(word))) tags.add(tag);
  }

  return [...tags];
}

function priorityForText(text) {
  const lower = text.toLowerCase();
  if (
    ["caste", "religion", "ai-generated", "synthetic", "fake news", "voting"].some(
      (word) => lower.includes(word),
    )
  ) {
    return "critical";
  }
  if (["mcmc", "advertisement", "pre-certification"].some((word) => lower.includes(word))) {
    return "high";
  }
  return "medium";
}

function chunkMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const sections = [];
  let current = { heading: "Overview", body: [] };

  for (const line of lines) {
    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (match && current.body.join("\n").trim()) {
      sections.push(current);
      current = { heading: match[2].trim(), body: [] };
    } else if (match) {
      current.heading = match[2].trim();
    } else {
      current.body.push(line);
    }
  }

  if (current.body.join("\n").trim()) sections.push(current);

  return sections.flatMap((section) => {
    const words = section.body.join("\n").trim().split(/\s+/).filter(Boolean);
    if (words.length <= 900) {
      return [{ section_heading: section.heading, content: section.body.join("\n").trim() }];
    }

    const chunks = [];
    for (let start = 0; start < words.length; start += 750) {
      chunks.push({
        section_heading: section.heading,
        content: words.slice(start, start + 900).join(" "),
      });
    }
    return chunks;
  });
}

function getEmbeddingConfig() {
  const oaibestKey = process.env.OAIBEST_API_KEY;
  const oaibestUrl = process.env.OAIBEST_BASE_URL;
  if (oaibestKey && oaibestUrl) {
    return { 
      apiKey: oaibestKey, 
      endpoint: `${oaibestUrl}/v1/embeddings` 
    };
  }
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    return { 
      apiKey: openaiKey, 
      endpoint: "https://api.openai.com/v1/embeddings" 
    };
  }
  return { 
    apiKey: null, 
    endpoint: "https://api.openai.com/v1/embeddings" 
  };
}

async function embed(content) {
  const { apiKey, endpoint } = getEmbeddingConfig();
  if (!apiKey) throw new Error("No API key configured");
  
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: content.slice(0, 24000),
      model: embeddingModel,
      encoding_format: "float",
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `Embedding failed: ${response.status}`);
  }
  return `[${payload.data[0].embedding.join(",")}]`;
}

const supabase = createClient(
  requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
  requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const files = (await readdir(eciDir)).filter((file) => file.endsWith(".md")).sort();
let sourceCount = 0;
let chunkCount = 0;

for (const file of files) {
  const sourcePath = `resources/eci/${file}`;
  const markdown = readFileSync(path.join(eciDir, file), "utf8");
  const sourceChecksum = checksum(markdown);
  const title = titleFromFile(file);

  const { data: existingSource, error: selectError } = await supabase
    .from("knowledge_sources")
    .select("id")
    .eq("source_type", "eci")
    .eq("source_path", sourcePath)
    .eq("version", "v1")
    .is("organization_id", null)
    .maybeSingle();

  if (selectError) throw new Error(selectError.message);

  const sourcePayload = {
    organization_id: null,
    source_type: "eci",
    title,
    source_path: sourcePath,
    version: "v1",
    checksum: sourceChecksum,
    metadata: { imported_from: "rag-ingest", file },
    active: true,
  };

  const sourceResult = existingSource
    ? await supabase.from("knowledge_sources").update(sourcePayload).eq("id", existingSource.id).select("id").single()
    : await supabase.from("knowledge_sources").insert(sourcePayload).select("id").single();

  if (sourceResult.error) throw new Error(sourceResult.error.message);

  const sourceId = sourceResult.data.id;
  const { error: deleteError } = await supabase
    .from("knowledge_chunks")
    .delete()
    .eq("source_id", sourceId);
  if (deleteError) throw new Error(deleteError.message);

  const chunks = chunkMarkdown(markdown);
  for (const [index, chunk] of chunks.entries()) {
    const tags = tagsForText(`${title}\n${chunk.section_heading}\n${chunk.content}`);
    const payload = {
      source_id: sourceId,
      organization_id: null,
      chunk_index: index,
      section_heading: chunk.section_heading,
      subsection_heading: null,
      content: chunk.content,
      metadata: { source_file: file },
      tags,
      priority: priorityForText(chunk.content),
      token_count: chunk.content.split(/\s+/).filter(Boolean).length,
      checksum: checksum(chunk.content),
      embedding: await embed(chunk.content),
      embedding_model: embeddingModel,
    };

    const { error } = await supabase.from("knowledge_chunks").insert(payload);
    if (error) throw new Error(error.message);
    chunkCount += 1;
  }

  sourceCount += 1;
}

console.log(`Ingested ${sourceCount} ECI sources and ${chunkCount} chunks.`);
