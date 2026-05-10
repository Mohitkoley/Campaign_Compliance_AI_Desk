import type { SupabaseClient } from "@supabase/supabase-js";

import { analyzeCreativeMock } from "@/lib/ai/mock";
import { createComplianceReviewPrompt, complianceSystemPrompt } from "@/lib/ai/prompts";
import { retrieveComplianceContext, splitRetrievedContext } from "@/lib/ai/retrieval";
import { analysisJsonSchema, validateComplianceAnalysis } from "@/lib/ai/schemas";
import type { AnalysisReport, SourceType } from "@/lib/types";

type AnalyzeInput = {
  title?: string | null;
  rawText?: string | null;
  sourceType: SourceType;
  hasFile: boolean;
  organizationId: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: { message?: string };
};

function creativeText(input: AnalyzeInput) {
  return [input.title, input.rawText, input.hasFile ? `Uploaded ${input.sourceType} file` : null]
    .filter(Boolean)
    .join("\n\n");
}

function getApiConfig() {
  const AIRFORCE_API_KEY = process.env.AIRFORCE_API_KEY;
  const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
  
  const apiKey = AIRFORCE_API_KEY || OPENAI_API_KEY;
  const baseUrl = AIRFORCE_API_KEY 
    ? "https://api.airforce/v1" 
    : "https://api.openai.com/v1";
  
  return { apiKey, baseUrl };
}

async function analyzeWithOpenAI({
  input,
  eciResources,
  partyResources,
}: {
  input: AnalyzeInput;
  eciResources: string[];
  partyResources: string[];
}) {
  const { apiKey, baseUrl } = getApiConfig();

  if (!apiKey) return null;

  const prompt = createComplianceReviewPrompt(creativeText(input), input.sourceType, {
    eciResources,
    partyResources,
  });

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_ANALYSIS_MODEL || "gpt-4o-mini",
      messages: [
        { role: "system", content: complianceSystemPrompt },
        { role: "user", content: prompt },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "compliance_analysis",
          schema: analysisJsonSchema,
          strict: true,
        },
      },
    }),
  });

  const payload = (await response.json()) as ChatCompletionResponse;

  if (!response.ok) {
    throw new Error(payload.error?.message ?? `AI analysis failed: ${response.status}`);
  }

  const text = payload.choices?.[0]?.message?.content;
  if (!text) return null;

  const parsed = validateComplianceAnalysis(JSON.parse(text));

  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  return parsed.data;
}

export async function analyzeCreative({
  input,
  supabase,
}: {
  input: AnalyzeInput;
  supabase: SupabaseClient;
}) {
  const retrievedContext = await retrieveComplianceContext({
    supabase,
    query: creativeText(input),
    organizationId: input.organizationId,
  }).catch(() => []);
  const { eciResources, partyResources } = splitRetrievedContext(retrievedContext);

  let coreReport: AnalysisReport | null = null;
  let modelName = "mock-compliance-analyzer";
  let promptVersion = "mock-v2-rag-aware";
  let analyzerMode: AnalysisReport["analyzer_mode"] = "mock";

  const hasApiKey = process.env.AIRFORCE_API_KEY || process.env.OPENAI_API_KEY;
  
  if (hasApiKey) {
    coreReport = await analyzeWithOpenAI({
      input,
      eciResources,
      partyResources,
    }).catch(() => null);

    if (coreReport) {
      modelName = process.env.OPENAI_ANALYSIS_MODEL || "gpt-4o-mini";
      promptVersion = "compliance-rag-v1";
      analyzerMode = "openai";
    }
  }

  if (!coreReport) {
    coreReport = analyzeCreativeMock(input);
  }

  const report: AnalysisReport = {
    ...coreReport,
    retrieved_context: retrievedContext.map((chunk) => ({
      chunk_id: chunk.chunk_id,
      source_title: chunk.source_title,
      source_path: chunk.source_path,
      source_type: chunk.source_type,
      section_heading: chunk.section_heading,
      subsection_heading: chunk.subsection_heading,
      similarity: chunk.similarity,
      rank: chunk.rank,
      quoted_context: chunk.quoted_context,
    })),
    analyzer_mode: analyzerMode,
  };

  return {
    report,
    modelName,
    promptVersion,
    retrievedContext,
  };
}