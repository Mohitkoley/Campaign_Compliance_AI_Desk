import type { SupabaseClient } from "@supabase/supabase-js";
import OpenAI from "openai";

import { detectScriptLanguage, resolveLanguage } from "@/lib/ai/languages";
import { analyzeCreativeMock } from "@/lib/ai/mock";
import {
  analyzeVideoScenes,
  extractMultimodalContent,
  type MultimodalExtraction,
} from "@/lib/ai/multimodal";
import {
  getEffectiveAiProviderConfig,
  normalizeOpenAiBaseUrl,
} from "@/lib/ai/provider-config";
import {
  createComplianceReviewPrompt,
  complianceSystemPrompt,
  type CompliancePromptContext,
} from "@/lib/ai/prompts";
import { retrieveComplianceContext, splitRetrievedContext } from "@/lib/ai/retrieval";
import {
  analysisJsonSchema,
  approvedRiskCategories,
  validateComplianceAnalysis,
} from "@/lib/ai/schemas";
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

function normalizeOpenRouterAnalysis(value: unknown) {
  if (!value || typeof value !== "object") return value;

  const source = value as Record<string, unknown>;
  const riskLevel = typeof source.risk_level === "string"
    ? source.risk_level.toLowerCase()
    : source.risk_level;
  const rawRiskCategories = Array.isArray(source.risk_categories)
    ? source.risk_categories
    : Array.isArray(source.risk_flags)
      ? source.risk_flags
      : [];
  const categoryNames = rawRiskCategories.map((category) => {
    if (typeof category === "string") return category.toLowerCase();
    if (!category || typeof category !== "object") return null;

    const name = (category as Record<string, unknown>).category;
    if (typeof name !== "string") return null;

    const categoryMap: Record<string, string[]> = {
      political_advertisement: ["mcmc_review_likely_required"],
      mcmc_pre_certification: ["mcmc_review_likely_required"],
      uncited_defamatory_allegation: ["uncited_claim", "personal_attack", "needs_legal_review"],
      polling_information: ["voting_process_confusion"],
      hate_or_abuse: ["hate_or_abuse_risk"],
      misinformation: ["misinformation_risk"],
      manipulated_media: ["manipulated_media_risk"],
      religion_or_caste: ["religion_or_caste_sensitive"],
    };
    return categoryMap[name.toLowerCase()] ?? [name.toLowerCase()];
  }).flat().filter((category): category is string => Boolean(category));
  const riskCategories = [...new Set(categoryNames)].filter((category) =>
    (approvedRiskCategories as readonly string[]).includes(category),
  );
  const issueExplanations = Array.isArray(source.issues)
    ? source.issues
    : Array.isArray(source.issue_explanations)
      ? source.issue_explanations
      : rawRiskCategories.filter((category) => category && typeof category === "object");
  const booleanCategoryMap: Array<[string, string]> = [
    ["ai_label_required", "ai_label_missing"],
    ["ai_label_missing", "ai_label_missing"],
    ["mcmc_review_likely_required", "mcmc_review_likely_required"],
    ["needs_mcmc_review", "mcmc_review_likely_required"],
    ["misinformation_risk", "misinformation_risk"],
    ["manipulated_media_risk", "manipulated_media_risk"],
    ["personal_attack", "personal_attack"],
    ["uncited_claim", "uncited_claim"],
    ["voting_process_confusion", "voting_process_confusion"],
    ["religion_or_caste_sensitive", "religion_or_caste_sensitive"],
    ["hate_or_abuse_risk", "hate_or_abuse_risk"],
    ["official_account_disclosure_needed", "official_account_disclosure_needed"],
  ];
  for (const [sourceKey, category] of booleanCategoryMap) {
    if (source[sourceKey] === true && !riskCategories.includes(category)) {
      riskCategories.push(category);
    }
  }
  const issueTexts = issueExplanations.map((issue) => {
    if (!issue || typeof issue !== "object") return "";
    const item = issue as Record<string, unknown>;
    return [item.rule_title, item.issue, item.category]
      .filter((value): value is string => typeof value === "string")
      .join(" ")
      .toLowerCase();
  });
  const inferredCategories = [
    [/(political|mcmc|advertisement)/, "mcmc_review_likely_required"],
    [/(defamatory|serious allegation|personal attack|corrupt)/, "uncited_claim"],
    [/(defamatory|serious allegation|personal attack)/, "personal_attack"],
    [/(defamatory|serious allegation|personal attack)/, "needs_legal_review"],
    [/(polling|voting)/, "voting_process_confusion"],
    [/(ai|synthetic|deepfake)/, "ai_label_missing"],
    [/(source|attribution|uncited)/, "uncited_claim"],
  ] as const;
  for (const [pattern, category] of inferredCategories) {
    if (issueTexts.some((text) => pattern.test(text)) && !riskCategories.includes(category)) {
      riskCategories.push(category);
    }
  }
  const issues = issueExplanations.map((issue) => {
    if (!issue || typeof issue !== "object") return issue;

    const item = issue as Record<string, unknown>;
    const evidence = Array.isArray(item.evidence)
      ? item.evidence.filter((entry): entry is string => typeof entry === "string").join("\n")
      : typeof item.evidence === "string"
        ? item.evidence
        : "";

    return {
      rule_source: typeof item.rule_source === "string"
        ? item.rule_source
        : typeof item.source_reference === "string"
          ? item.source_reference
          : "OpenRouter analysis",
      rule_title: typeof item.rule_title === "string"
        ? item.rule_title
        : typeof item.issue === "string"
          ? item.issue
          : typeof item.category === "string"
            ? item.category
          : "Potential compliance issue",
      evidence,
      explanation: typeof item.explanation === "string" ? item.explanation : "",
      suggested_fix: typeof item.suggested_fix === "string"
        ? item.suggested_fix
        : "Review and address this issue before publication.",
      severity: typeof item.severity === "string" &&
        ["high", "medium", "low"].includes(item.severity.toLowerCase())
        ? item.severity.toLowerCase() as "high" | "medium" | "low"
        : riskLevel === "high"
          ? "high"
          : riskLevel === "medium"
            ? "medium"
            : "low",
    };
  });

  const booleanValue = (key: string, fallback = false) =>
    typeof source[key] === "boolean" ? source[key] : fallback;

  return {
    ...source,
    risk_level: riskLevel,
    risk_categories: riskCategories,
    issues,
    ai_label_required: booleanValue(
      "ai_label_required",
      booleanValue("ai_label_missing") || booleanValue("synthetic_content_disclosure_needed"),
    ),
    mcmc_review_likely_required: booleanValue(
      "mcmc_review_likely_required",
      booleanValue("needs_mcmc_review"),
    ),
    human_review_required: booleanValue(
      "human_review_required",
      booleanValue("needs_legal_review", true),
    ),
    safe_rewrite_suggestions: Array.isArray(source.safe_rewrite_suggestions)
      ? source.safe_rewrite_suggestions
      : [],
    original_language_rewrites: Array.isArray(source.original_language_rewrites)
      ? source.original_language_rewrites
      : [],
    final_recommendation: typeof source.final_recommendation === "string"
      ? source.final_recommendation
      : typeof source.overall_assessment === "string"
        ? source.overall_assessment
        : "AI-assisted risk review completed. Human review is recommended.",
  };
}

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

  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: normalizeOpenAiBaseUrl(config.baseUrl),
  });

  // xKiro documents JSON-object mode for its OpenAI-compatible gateway. The
  // application still validates the returned object against the full schema.
  const responseFormat = config.provider === "xkiro" || config.provider === "openrouter"
    ? { type: "json_object" as const }
    : {
        type: "json_schema" as const,
        json_schema: {
          name: "compliance_analysis",
          schema: analysisJsonSchema,
          strict: true,
        },
      };

  const response = await client.chat.completions.create({
      model: config.analysisModel,
      messages: [
        { role: "system", content: complianceSystemPrompt },
        { role: "user", content: prompt },
      ],
      response_format: responseFormat,
      ...(config.provider === "openrouter"
        ? {
            max_tokens: Number(process.env.OPENROUTER_MAX_TOKENS || 8000),
            reasoning_effort: (process.env.OPENROUTER_REASONING_EFFORT || "low") as "low" | "minimal" | "medium" | "high" | "xhigh" | "max",
          }
        : {}),
  });

  const text = response.choices[0]?.message?.content;
  if (!text) return null;

  const parsed = validateComplianceAnalysis(
    config.provider === "openrouter"
      ? normalizeOpenRouterAnalysis(JSON.parse(text))
      : JSON.parse(text),
  );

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
