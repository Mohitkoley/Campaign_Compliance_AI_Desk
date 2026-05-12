/**
 * Test Gemini video analysis pipeline.
 *
 * Usage: GEMINI_API_KEY=... node scripts/test-gemini-video.mjs
 *
 * Env file (.env.development) is loaded automatically.
 */

import { existsSync, readFileSync } from "node:fs";
import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";

/* ------------------------------------------------------------------ */
/*  1. Load environment (mirrors project env-loader.mjs order)        */
/* ------------------------------------------------------------------ */
const APP_ENV = process.env.APP_ENV || "development";
const ENV_FILES = [".env", `.env.${APP_ENV}`, ".env.local", `.env.${APP_ENV}.local`];

for (const fileName of ENV_FILES) {
  const filePath = join(process.cwd(), fileName);
  if (!existsSync(filePath)) continue;
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const [key, ...rest] = trimmed.split("=");
    const value = rest.join("=").trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  console.error("❌ GEMINI_API_KEY not set. Add it to .env.development or export it.");
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/*  2. Download test video                                             */
/* ------------------------------------------------------------------ */
const VIDEO_URL =
  process.env.TEST_VIDEO_URL || "https://samplelib.com/mp4/sample-5s-360p.mp4";

console.log(`\n📥 Downloading test video from ${VIDEO_URL} ...`);
const downloadResp = await fetch(VIDEO_URL);
if (!downloadResp.ok) throw new Error(`Download failed: ${downloadResp.status}`);
const videoBuffer = Buffer.from(await downloadResp.arrayBuffer());
console.log(`   Downloaded ${(videoBuffer.length / 1024).toFixed(0)} KB`);

/* ------------------------------------------------------------------ */
/*  3. Serve video via local HTTP server                               */
/* ------------------------------------------------------------------ */
const ext = "mp4";
const mimeType = "video/mp4";

const server = createServer((_req, res) => {
  res.writeHead(200, {
    "Content-Type": mimeType,
    "Content-Length": videoBuffer.length,
  });
  res.end(videoBuffer);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const addr = server.address();
const localUrl = `http://127.0.0.1:${addr.port}/test.${ext}`;
console.log(`   Local server at ${localUrl}`);

/* ------------------------------------------------------------------ */
/*  4. Run Gemini video analysis (same logic as analyzeGeminiVideo)   */
/* ------------------------------------------------------------------ */
console.log(`\n🚀 Running Gemini video analysis ...`);

const tempPath = join(tmpdir(), `gemini-test-${crypto.randomUUID()}.${ext}`);

try {
  // Download from local server (same flow as analyzeGeminiVideo)
  const fetchResp = await fetch(localUrl);
  const buffer = Buffer.from(await fetchResp.arrayBuffer());
  await writeFile(tempPath, buffer);

  // Upload to Gemini File API
  const { GoogleAIFileManager } = await import("@google/generative-ai/server");
  const fileManager = new GoogleAIFileManager(GEMINI_API_KEY);

  console.log(`   Uploading to Gemini ...`);
  const uploadResult = await fileManager.uploadFile(tempPath, {
    mimeType: "video/mp4",
    displayName: "Test Compliance Video",
  });
  console.log(`   Uploaded: ${uploadResult.file.uri}`);

  // Wait for processing
  let file = await fileManager.getFile(uploadResult.file.name);
  while (file.state === "PROCESSING") {
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 1_000));
    file = await fileManager.getFile(uploadResult.file.name);
  }
  process.stdout.write("\n");
  console.log(`   File state: ${file.state}`);

  if (file.state === "FAILED") {
    console.error("❌ Gemini file processing failed");
    process.exit(1);
  }

  // Analyze with Gemini
  const { GoogleGenerativeAI } = await import("@google/generative-ai");
  const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

  const prompt = `You are a video analysis assistant for Indian election campaign compliance. Your task is to watch this video and extract structured information for a compliance review.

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

  console.log(`   Calling Gemini generateContent ...`);
  const result = await model.generateContent([
    { fileData: { mimeType: file.mimeType, fileUri: file.uri } },
    { text: prompt },
  ]);

  const text = result.response.text();
  const cleaned = text.replace(/```(?:json)?\s*/g, "").trim();
  const parsed = JSON.parse(cleaned);

  console.log(`\n✅ Gemini Analysis Result:\n`);
  console.log(JSON.stringify(parsed, null, 2));

  /* ------------------------------------------------------------------ */
  /*  5. Summary                                                        */
  /* ------------------------------------------------------------------ */
  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`✅ Gemini video analysis PASSED`);
  console.log(`   Scenes extracted:     ${parsed.scenes?.length || 0}`);
  console.log(`   Key persons/symbols:  ${parsed.key_persons_or_symbols?.length || 0}`);
  console.log(`   Potential issues:     ${parsed.potential_issues?.length || 0}`);
  console.log(`   Overall context:      ${parsed.overall_context || "N/A"}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
} catch (err) {
  console.error(`\n❌ Gemini test failed:`, err);
  process.exit(1);
} finally {
  await unlink(tempPath).catch(() => {});
  server.close();
}
