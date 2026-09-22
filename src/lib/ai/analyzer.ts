import type { SupabaseClient } from "@supabase/supabase-js";

import { detectScriptLanguage, resolveLanguage } from "@/lib/ai/languages";
import { analyzeCreativeMock } from "@/lib/ai/mock";
import {
  analyzeVideoScenes,
  extractMultimodalContent,
  type MultimodalExtraction,
} from "@/lib/ai/multimodal";
import {
  getEffectiveAiProviderConfig,
  openAiCompatibleEndpoint,
} from "@/lib/ai/provider-config";
import {
  createComplianceReviewPrompt,
  complianceSystemPrompt,
  type CompliancePromptContext,
} from "@/lib/ai/prompts";
import { retrieveComplianceContext, splitRetrievedContext } from "@/lib/ai/retrieval";
import { analysisJsonSchema, validateComplianceAnalysis } from "@/lib/ai/schemas";
import type { AnalysisReport, SourceType } from "@/lib/types";

type AnalyzeInput = {
  title?: string | null;
  rawText?: string | null;
  sourceType: SourceType;
  hasFile: boolean;
  filePath?: string | null;
  organizationId: string;
  /** Language declared by the submitter, if any. */
  language?: string | null;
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

/**
 * Text used to retrieve compliance context. The English gloss is preferred for
 * vernacular content because the ECI knowledge base is indexed in English.
 */
function retrievalQuery(input: AnalyzeInput, extraction: MultimodalExtraction | null) {
  const gloss = extraction?.english_gloss?.trim();
  const base = creativeText(input);

  if (!gloss) return base;

  return [base, gloss, extraction?.visual_summary].filter(Boolean).join("\n\n");
}

async function analyzeWithOpenAI({
  input,
  eciResources,
  partyResources,
  extraction,
  detectedLanguage,
}: {
  input: AnalyzeInput;
  eciResources: string[];
  partyResources: string[];
  extraction: MultimodalExtraction | null;
  detectedLanguage: string | null;
}) {
  const config = await getEffectiveAiProviderConfig();

  if (!config) return null;

  const promptContext: CompliancePromptContext = {
    eciResources,
    partyResources,
    declaredLanguage: resolveLanguage(input.language)?.name ?? input.language ?? null,
    detectedLanguage: resolveLanguage(detectedLanguage)?.name ?? detectedLanguage,
    extractedText: extraction?.extracted_text,
    transcript: extraction?.transcript,
    englishGloss: extraction?.english_gloss,
    visualSummary: extraction?.visual_summary,
    notableElements: extraction?.notable_elements,
  };

  const prompt = createComplianceReviewPrompt(
    creativeText(input),
    input.sourceType,
    promptContext,
  );

  const response = await fetch(openAiCompatibleEndpoint(config.baseUrl, "chat/completions"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.analysisModel,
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

  return {
    report: parsed.data,
    modelName: config.analysisModel,
  };
}

/**
 * Resolves the language of a creative from, in order of trust: the language
 * detected during media extraction, the script of the pasted text, and the
 * language declared by the submitter.
 */
function resolveDetectedLanguage(
  input: AnalyzeInput,
  extraction: MultimodalExtraction | null,
): string | null {
  if (extraction?.detected_language && extraction.detected_language !== "other") {
    return extraction.detected_language;
  }

  const fromText = detectScriptLanguage(
    [input.title, input.rawText].filter(Boolean).join("\n"),
  );
  if (fromText) return fromText;

  return resolveLanguage(input.language)?.code ?? extraction?.detected_language ?? null;
}

export async function analyzeCreative({
  input,
  supabase,
}: {
  input: AnalyzeInput;
  supabase: SupabaseClient;
}) {
  const isAnalyzableMedia =
    input.hasFile && Boolean(input.filePath) && input.sourceType !== "text";

  // Pull language, on-screen text, and speech out of the media before any
  // compliance reasoning, so vernacular creatives are judged on their own words
  // rather than on a filename.
  const extraction = isAnalyzableMedia
    ? await extractMultimodalContent({
        fileUrl: input.filePath as string,
        sourceType: input.sourceType,
      }).catch(() => null)
    : null;

  const detectedLanguage = resolveDetectedLanguage(input, extraction);

  // Gemini video path — scene-level analysis first, then the extracted context
  // is fed into the compliance prompt.
  if (input.sourceType === "video" && isAnalyzableMedia && process.env.GEMINI_API_KEY) {
    const sceneAnalysis = await analyzeVideoScenes(input.filePath as string).catch(() => null);

    if (sceneAnalysis) {
      const ragChunks = await retrieveComplianceContext({
        supabase,
        query: retrievalQuery(input, extraction) || "video advertisement compliance review",
        organizationId: input.organizationId,
      }).catch(() => []);

      const { eciResources, partyResources } = splitRetrievedContext(ragChunks);
      const analysisText = JSON.stringify(sceneAnalysis, null, 2);
      const enrichedInput: AnalyzeInput = {
        ...input,
        rawText: `Video Analysis:\n${analysisText}\n\nTranscript and user notes:\n${input.rawText || "Not provided"}`,
      };

      const coreAnalysis = await analyzeWithOpenAI({
        input: enrichedInput,
        eciResources,
        partyResources,
        extraction,
        detectedLanguage,
      }).catch(() => null);

      if (coreAnalysis) {
        const report: AnalysisReport = {
          ...coreAnalysis.report,
          detected_language: coreAnalysis.report.detected_language || detectedLanguage || undefined,
          retrieved_context: ragChunks.map((chunk) => ({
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
          analyzer_mode: "gemini-video",
        };

        return {
          report,
          modelName: coreAnalysis.modelName,
          promptVersion: "compliance-rag-v2-gemini-video",
          retrievedContext: ragChunks,
          extraction,
          detectedLanguage,
        };
      }
    }
    // Fall through to standard flow if Gemini analysis fails
  }

  const retrievedContext = await retrieveComplianceContext({
    supabase,
    query: retrievalQuery(input, extraction),
    organizationId: input.organizationId,
  }).catch(() => []);
  const { eciResources, partyResources } = splitRetrievedContext(retrievedContext);

  let coreReport: AnalysisReport | null = null;
  let modelName = "mock-compliance-analyzer";
  let promptVersion = "mock-v2-rag-aware";
  let analyzerMode: AnalysisReport["analyzer_mode"] = "mock";

  const coreAnalysis = await analyzeWithOpenAI({
    input,
    eciResources,
    partyResources,
    extraction,
    detectedLanguage,
  }).catch(() => null);

  if (coreAnalysis) {
    coreReport = coreAnalysis.report;
    modelName = coreAnalysis.modelName;
    promptVersion = "compliance-rag-v2";
    analyzerMode = "openai";
  }

  if (!coreReport) {
    coreReport = analyzeCreativeMock({
      ...input,
      rawText: [input.rawText, extraction?.english_gloss, extraction?.extracted_text]
        .filter(Boolean)
        .join("\n\n"),
    });
  }

  const report: AnalysisReport = {
    ...coreReport,
    detected_language: coreReport.detected_language || detectedLanguage || undefined,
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
    extraction,
    detectedLanguage,
  };
}
