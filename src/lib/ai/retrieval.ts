import type { SupabaseClient } from "@supabase/supabase-js";

import { generateEmbedding, vectorLiteral } from "@/lib/ai/embeddings";
import type { RetrievedContextSummary } from "@/lib/types";

export type RetrievedComplianceChunk = RetrievedContextSummary & {
  content: string;
  tags: string[];
  priority: string;
};

type MatchComplianceChunkRow = {
  id: string;
  source_type: "eci" | "party" | "client";
  source_title: string;
  source_path: string;
  section_heading: string;
  subsection_heading: string | null;
  content: string;
  tags: string[];
  priority: string;
  similarity: number;
};

type KeywordChunkRow = {
  id: string;
  section_heading: string;
  subsection_heading: string | null;
  content: string;
  tags: string[];
  priority: string;
  knowledge_sources: {
    title: string;
    source_path: string;
    source_type: "eci" | "party" | "client";
  };
};

type RawKeywordChunkRow = Omit<KeywordChunkRow, "knowledge_sources"> & {
  knowledge_sources:
    | KeywordChunkRow["knowledge_sources"]
    | KeywordChunkRow["knowledge_sources"][];
};

function toQuotedContext(content: string) {
  const compact = content.replace(/\s+/g, " ").trim();
  return compact.length > 520 ? `${compact.slice(0, 517)}...` : compact;
}

function formatRetrievedContext(chunk: RetrievedComplianceChunk) {
  return `[Source: ${chunk.source_title} | Section: ${chunk.section_heading}${
    chunk.subsection_heading ? ` - ${chunk.subsection_heading}` : ""
  } | Similarity: ${chunk.similarity.toFixed(3)}]\n${chunk.quoted_context}`;
}

function keywordScore(query: string, row: KeywordChunkRow) {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((term) => term.length > 3);
  const haystack = `${row.section_heading} ${row.subsection_heading ?? ""} ${
    row.tags?.join(" ") ?? ""
  } ${row.content}`.toLowerCase();

  return terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
}

export async function retrieveComplianceContext({
  supabase,
  query,
  organizationId,
  maxChunks = 8,
}: {
  supabase: SupabaseClient;
  query: string;
  organizationId: string;
  maxChunks?: number;
}) {
  const embedding = await generateEmbedding(query);

  if (embedding) {
    const { data, error } = await supabase.rpc("match_compliance_chunks", {
      query_embedding: vectorLiteral(embedding),
      match_threshold: 0.15,
      match_count: maxChunks,
      source_types: ["eci", "party", "client"],
      organization_scope: organizationId,
      required_tags: null,
    });

    if (!error && data) {
      return (data as MatchComplianceChunkRow[]).map((row, index) => ({
        chunk_id: row.id,
        source_title: row.source_title,
        source_path: row.source_path,
        source_type: row.source_type,
        section_heading: row.section_heading,
        subsection_heading: row.subsection_heading,
        similarity: Number(row.similarity),
        rank: index + 1,
        quoted_context: toQuotedContext(row.content),
        content: row.content,
        tags: row.tags ?? [],
        priority: row.priority,
      }));
    }
  }

  const { data } = await supabase
    .from("knowledge_chunks")
    .select(
      "id, section_heading, subsection_heading, content, tags, priority, knowledge_sources!inner(title, source_path, source_type)",
    )
    .limit(50);

  return ((data ?? []) as unknown as RawKeywordChunkRow[])
    .map((row) => ({
      ...row,
      knowledge_sources: Array.isArray(row.knowledge_sources)
        ? row.knowledge_sources[0]
        : row.knowledge_sources,
    }))
    .filter((row): row is KeywordChunkRow => Boolean(row.knowledge_sources))
    .map((row) => ({ row, score: keywordScore(query, row) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxChunks)
    .map(({ row, score }, index) => ({
      chunk_id: row.id,
      source_title: row.knowledge_sources.title,
      source_path: row.knowledge_sources.source_path,
      source_type: row.knowledge_sources.source_type,
      section_heading: row.section_heading,
      subsection_heading: row.subsection_heading,
      similarity: Math.min(score / 10, 0.99),
      rank: index + 1,
      quoted_context: toQuotedContext(row.content),
      content: row.content,
      tags: row.tags ?? [],
      priority: row.priority,
    }));
}

export function splitRetrievedContext(chunks: RetrievedComplianceChunk[]) {
  return {
    eciResources: chunks
      .filter((chunk) => chunk.source_type === "eci")
      .map(formatRetrievedContext),
    partyResources: chunks
      .filter((chunk) => chunk.source_type !== "eci")
      .map(formatRetrievedContext),
  };
}
