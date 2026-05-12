/**
 * Full pipeline test: analyzeCreative with Gemini video path.
 *
 * Usage: npx tsx scripts/test-gemini-full-pipeline.ts
 *
 * Tests that analyzeCreative correctly routes through the Gemini path when
 * sourceType=video, hasFile=true, filePath is set, and GEMINI_API_KEY is present.
 */

import { createServer } from "node:http";
import { loadProjectEnv } from "./env-loader.mjs";
import { analyzeCreative } from "@/lib/ai/analyzer";
import { createClient } from "@supabase/supabase-js";

// Load env vars before anything else
loadProjectEnv({ appEnv: "development" });

async function main() {
  const GEMINI_KEY = process.env.GEMINI_API_KEY;
  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!GEMINI_KEY) {
    console.error("❌ GEMINI_API_KEY not set");
    process.exit(1);
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error("❌ Supabase credentials not set (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)");
    process.exit(1);
  }

  // Download the test video
  const VIDEO_URL = "https://samplelib.com/mp4/sample-5s-360p.mp4";
  console.log(`📥 Downloading test video from ${VIDEO_URL} ...`);
  const resp = await fetch(VIDEO_URL);
  const buffer = Buffer.from(await resp.arrayBuffer());
  console.log(`   Downloaded ${(buffer.length / 1024).toFixed(0)} KB`);

  // Serve locally so analyzeGeminiVideo can fetch it
  const server = createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": buffer.length });
    res.end(buffer);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const localUrl = `http://127.0.0.1:${addr.port}/test.mp4`;
  console.log(`   Local server at ${localUrl}`);

  // Create Supabase client
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

  // Run analyzeCreative with Gemini video path
  console.log(`\n🚀 Running analyzeCreative with Gemini video path ...`);
  console.log(`   model: gemini-2.5-flash, sourceType: video\n`);

  const result = await analyzeCreative({
    input: {
      title: "Test park video for compliance check",
      rawText: "A short video of a park with a road. No political content expected.",
      sourceType: "video",
      hasFile: true,
      filePath: localUrl,
      organizationId: "test-org",
    },
    supabase,
  });

  console.log(`✅ Full pipeline result:\n`);
  console.log(`   analyzer_mode: ${result.report.analyzer_mode}`);
  console.log(`   modelName:     ${result.modelName}`);
  console.log(`   promptVersion: ${result.promptVersion}`);
  console.log(`\n   --- Report ---`);
  console.log(JSON.stringify(result.report, null, 2));

  // Cleanup
  server.close();
}

main().catch((err) => {
  console.error(`\n❌ Full pipeline test FAILED:`, err);
  process.exit(1);
});
