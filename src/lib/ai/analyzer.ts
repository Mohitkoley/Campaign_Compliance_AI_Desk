import type { SupabaseClient } from "@supabase/supabase-js";
import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
  filePath?: string | null;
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

/**
 * Gemini Option C (Hybrid): Analyze video with Gemini multimodal,
 * then feed visual analysis + existing RAG context into compliance prompt.
 */
async function analyzeGeminiVideo(videoUrl: string): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const response = await fetch(videoUrl);
  if (!response.ok) return null;

  const buffer = Buffer.from(await response.arrayBuffer());
  const ext = videoUrl.split(".").pop()?.split("?")[0] || "mp4";
  const mimeType = response.headers.get("content-type") || `video/${ext}`;
  const tempPath = join(tmpdir(), `gemini-video-${crypto.randomUUID()}.${ext}`);

  try {
    await writeFile(tempPath, buffer);

    const { GoogleAIFileManager } = await import("@google/generative-ai/server");
    const fileManager = new GoogleAIFileManager(apiKey);

    const uploadResult = await fileManager.uploadFile(tempPath, {
      mimeType,
      displayName: "Compliance video",
    });

    let file = await fileManager.getFile(uploadResult.file.name);
    while (file.state === "PROCESSING") {
      await new Promise((r) => setTimeout(r, 1_000));
      file = await fileManager.getFile(uploadResult.file.name);
    }
    if (file.state === "FAILED") return null;

    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const videoAnalysisPrompt = `You are a video analysis assistant for Indian election campaign compliance. Your task is to watch this video and extract structured information for a compliance review.

Extract the following in JSON format:
{
  "scenes": [
    {
      "description": "brief visual scene description",
      "timing": "approximate time segment",
      "spoken_content": "transcribed speech in this segment",
      "visual_text": "any text appearing on screen (posters, banners, chyrons)"
    }
  ],
  "key_persons_or_symbols": ["list recognizable public figures, party symbols, or candidates"],
  "potential_issues": [
    {
      "type": "ai_generated|manipulated|religion_caste_reference|vote_appeal|uncited_claim|hate_speech|misinformation",
      "evidence": "what was seen or heard",
      "severity": "low|medium|high"
    }
  ],
  "audio_transcript_summary": "summary of the main spoken message",
  "overall_context": "what is this video about in 1-2 sentences"
}

Be thorough. Note any compliance-relevant content like appeals for votes, candidate mentions, party symbols, religion/caste references, AI generation artifacts, or manipulated media signs.`;

    const result = await model.generateContent([
      { fileData: { mimeType: uploadResult.file.mimeType, fileUri: uploadResult.file.uri } },
      { text: videoAnalysisPrompt },
    ]);

    const text = result.response.text();
    const cleaned = text.replace(/```(?:json)?\s*/g, "").trim();
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}

export async function analyzeCreative({
  input,
  supabase,
}: {
  input: AnalyzeInput;
  supabase: SupabaseClient;
}) {
  // Gemini video path — analyze video with Gemini multimodal first,
  // then feed the visual analysis into the OpenAI compliance prompt.
  if (input.sourceType === "video" && input.hasFile && input.filePath && process.env.GEMINI_API_KEY) {
    const geminiResult = await analyzeGeminiVideo(input.filePath);
    if (geminiResult) {
      const ragChunks = await retrieveComplianceContext({
        supabase,
        query: input.rawText || "video advertisement compliance review",
        organizationId: input.organizationId,
      });

      const { eciResources, partyResources } = splitRetrievedContext(ragChunks);
      const analysisText = JSON.stringify(geminiResult, null, 2);
      const enrichedInput: AnalyzeInput = {
        ...input,
        rawText: `Video Analysis:\n${analysisText}\n\nTranscript and user notes:\n${input.rawText || "Not provided"}`,
      };

      const coreReport = await analyzeWithOpenAI({
        input: enrichedInput,
        eciResources,
        partyResources,
      });

      if (coreReport) {
        const report: AnalysisReport = {
          ...coreReport,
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
          modelName: process.env.OPENAI_ANALYSIS_MODEL || "gpt-4o-mini",
          promptVersion: "compliance-rag-v1-gemini-video",
          retrievedContext: ragChunks,
        };
      }
    }
    // Fall through to standard flow if Gemini analysis fails
  }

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