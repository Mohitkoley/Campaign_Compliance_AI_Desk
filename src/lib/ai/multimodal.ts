import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { detectScriptLanguage, resolveLanguage } from "@/lib/ai/languages";
import type { SourceType } from "@/lib/types";

/**
 * Multimodal extraction.
 *
 * Campaign creatives usually carry their message as text burned into an image
 * or as speech in a video, often in a regional language. Before compliance
 * reasoning can happen, that content has to be pulled out in its original
 * script and glossed into English so the rule engine and the retrieved ECI
 * context can be applied to it.
 */

export type MultimodalExtraction = {
  detected_language: string;
  detected_language_name: string;
  language_confidence: number;
  extracted_text: string;
  transcript: string;
  english_gloss: string;
  visual_summary: string;
  notable_elements: string[];
};

export type VideoSceneAnalysis = Record<string, unknown>;

const geminiModel = process.env.GEMINI_ANALYSIS_MODEL || "gemini-2.5-flash";

function mimeTypeFor(sourceType: SourceType, headerMime: string | null, ext: string) {
  if (headerMime && headerMime !== "application/octet-stream") return headerMime;

  if (sourceType === "video") return `video/${ext || "mp4"}`;
  if (sourceType === "audio") return `audio/${ext || "mpeg"}`;
  if (sourceType === "pdf") return "application/pdf";

  return `image/${ext || "png"}`;
}

type GeminiFileManager = InstanceType<
  typeof import("@google/generative-ai/server").GoogleAIFileManager
>;

/**
 * Downloads a signed media URL and pushes it through the Gemini File API,
 * waiting until Gemini has finished processing it. Returns null when the
 * download or processing failed.
 */
async function uploadToGemini({
  fileManager,
  fileUrl,
  sourceType,
  displayName,
}: {
  fileManager: GeminiFileManager;
  fileUrl: string;
  sourceType: SourceType;
  displayName: string;
}): Promise<{ mimeType: string; fileUri: string } | null> {
  const response = await fetch(fileUrl);
  if (!response.ok) return null;

  const buffer = Buffer.from(await response.arrayBuffer());
  const ext = fileUrl.split(".").pop()?.split("?")[0]?.toLowerCase() || "";
  const mimeType = mimeTypeFor(sourceType, response.headers.get("content-type"), ext);
  const tempPath = join(tmpdir(), `gemini-media-${crypto.randomUUID()}${ext ? `.${ext}` : ""}`);

  try {
    await writeFile(tempPath, buffer);

    const uploadResult = await fileManager.uploadFile(tempPath, { mimeType, displayName });

    let file = await fileManager.getFile(uploadResult.file.name);
    while (file.state === "PROCESSING") {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      file = await fileManager.getFile(uploadResult.file.name);
    }
    if (file.state === "FAILED") return null;

    return { mimeType: uploadResult.file.mimeType, fileUri: uploadResult.file.uri };
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}

/**
 * Runs a single prompt against one or more media files, in the order given.
 * Returns the raw response text, or `null` when Gemini is not configured or
 * any file could not be processed.
 */
async function runGeminiOnFiles({
  files,
  prompt,
}: {
  files: { fileUrl: string; sourceType: SourceType; displayName?: string }[];
  prompt: string;
}): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const { GoogleAIFileManager } = await import("@google/generative-ai/server");
    const fileManager = new GoogleAIFileManager(apiKey);

    const uploaded = await Promise.all(
      files.map((file) =>
        uploadToGemini({
          fileManager,
          fileUrl: file.fileUrl,
          sourceType: file.sourceType,
          displayName: file.displayName ?? "Compliance media",
        }),
      ),
    );
    if (uploaded.some((file) => file === null)) return null;

    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: geminiModel });

    const result = await model.generateContent([
      ...uploaded.map((file) => ({ fileData: file! })),
      { text: prompt },
    ]);

    return result.response.text();
  } catch {
    return null;
  }
}

/** Single-file form of runGeminiOnFiles. */
async function runGeminiOnFile({
  fileUrl,
  sourceType,
  prompt,
}: {
  fileUrl: string;
  sourceType: SourceType;
  prompt: string;
}): Promise<string | null> {
  return runGeminiOnFiles({ files: [{ fileUrl, sourceType }], prompt });
}

function parseJsonResponse<T>(text: string | null): T | null {
  if (!text) return null;

  try {
    const cleaned = text.replace(/```(?:json)?\s*/g, "").replace(/```\s*$/g, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

const extractionPrompt = `You are a multilingual extraction assistant for Indian election campaign compliance review.

Read every piece of language in this media, including text printed inside images, banners, posters, chyrons, watermarks, and spoken audio.

Return ONLY valid JSON in this shape:
{
  "detected_language": "ISO 639-1 code of the dominant language (en, hi, mr, ta, te, bn, kn, ml, gu, pa, or, as, ur) or 'other'",
  "detected_language_name": "English name of that language",
  "language_confidence": 0.0,
  "extracted_text": "all visible on-screen or printed text, transcribed exactly in its original script",
  "transcript": "all spoken content, transcribed in its original script; empty string if there is no audio",
  "english_gloss": "a faithful, literal English translation of the extracted text and transcript; do not soften, summarize, or improve the message",
  "visual_summary": "1-2 sentences describing what is visually shown",
  "notable_elements": ["recognizable public figures, party symbols, flags, logos, QR codes, disclaimers, or existing AI labels"]
}

Rules:
- Transcribe faithfully in the original script. Do not transliterate into Latin script.
- The English gloss must preserve the original meaning exactly, including any allegation, appeal, or claim. A compliance reviewer depends on it.
- Use an empty string for anything genuinely absent. Never invent content.`;

/**
 * Extracts language, on-screen text, speech, and an English gloss from a media
 * file. Returns `null` when Gemini is unavailable or extraction failed, in
 * which case callers fall back to the submitted text.
 */
export async function extractMultimodalContent({
  fileUrl,
  sourceType,
}: {
  fileUrl: string;
  sourceType: SourceType;
}): Promise<MultimodalExtraction | null> {
  if (sourceType === "text") return null;

  const raw = await runGeminiOnFile({ fileUrl, sourceType, prompt: extractionPrompt });
  const parsed = parseJsonResponse<Partial<MultimodalExtraction>>(raw);

  if (!parsed) return null;

  const extractedText = typeof parsed.extracted_text === "string" ? parsed.extracted_text : "";
  const transcript = typeof parsed.transcript === "string" ? parsed.transcript : "";
  const resolved =
    resolveLanguage(parsed.detected_language) ??
    resolveLanguage(parsed.detected_language_name) ??
    resolveLanguage(detectScriptLanguage(`${extractedText}\n${transcript}`));

  const confidence = Number(parsed.language_confidence);

  return {
    detected_language: resolved?.code ?? "other",
    detected_language_name: resolved?.name ?? "Unknown",
    language_confidence: Number.isFinite(confidence)
      ? Math.min(Math.max(confidence, 0), 1)
      : 0.5,
    extracted_text: extractedText,
    transcript,
    english_gloss: typeof parsed.english_gloss === "string" ? parsed.english_gloss : "",
    visual_summary: typeof parsed.visual_summary === "string" ? parsed.visual_summary : "",
    notable_elements: Array.isArray(parsed.notable_elements)
      ? parsed.notable_elements.filter((item): item is string => typeof item === "string")
      : [],
  };
}

const videoScenePrompt = `You are a video analysis assistant for Indian election campaign compliance. Your task is to watch this video and extract structured information for a compliance review.

Extract the following in JSON format:
{
  "scenes": [
    {
      "description": "brief visual scene description",
      "timing": "approximate time segment",
      "spoken_content": "transcribed speech in this segment, in its original script",
      "visual_text": "any text appearing on screen (posters, banners, chyrons), in its original script"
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

Be thorough. Note any compliance-relevant content like appeals for votes, candidate mentions, party symbols, religion/caste references, AI generation artifacts, or manipulated media signs. Transcribe speech and on-screen text in the original language and script rather than translating it.`;

/**
 * Scene-level video analysis used by the Gemini video compliance path.
 */
export async function analyzeVideoScenes(videoUrl: string): Promise<VideoSceneAnalysis | null> {
  const raw = await runGeminiOnFile({
    fileUrl: videoUrl,
    sourceType: "video",
    prompt: videoScenePrompt,
  });

  return parseJsonResponse<VideoSceneAnalysis>(raw);
}

/**
 * Runs an arbitrary JSON-returning prompt against a media file. Used by the
 * media forensics checks, which need their own prompt but the same upload and
 * parse handling.
 */
export async function runMediaJsonPrompt<T>({
  fileUrl,
  sourceType,
  prompt,
}: {
  fileUrl: string;
  sourceType: SourceType;
  prompt: string;
}): Promise<T | null> {
  return parseJsonResponse<T>(await runGeminiOnFile({ fileUrl, sourceType, prompt }));
}

/**
 * Runs a JSON-returning prompt against several media files at once, attached
 * in the order given. Used to compare an original with an edited copy.
 */
export async function runMultiMediaJsonPrompt<T>({
  files,
  prompt,
}: {
  files: { fileUrl: string; sourceType: SourceType; displayName?: string }[];
  prompt: string;
}): Promise<T | null> {
  return parseJsonResponse<T>(await runGeminiOnFiles({ files, prompt }));
}

export function geminiModelName() {
  return geminiModel;
}
