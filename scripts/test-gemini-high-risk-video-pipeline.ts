/**
 * High-risk full pipeline test: analyzeCreative with Gemini video path.
 *
 * Usage: npx tsx scripts/test-gemini-high-risk-video-pipeline.ts
 *
 * This keeps the uploaded file path real while using a deterministic
 * high-risk video transcript/submission note so the compliance pipeline must
 * classify the video submission as high risk.
 */

import { createServer } from "node:http";

import { createClient } from "@supabase/supabase-js";

import { analyzeCreative } from "@/lib/ai/analyzer";

import { loadProjectEnv } from "./env-loader.mjs";

loadProjectEnv({ appEnv: "development" });

const VIDEO_URL = process.env.TEST_VIDEO_URL || "https://samplelib.com/mp4/sample-5s-360p.mp4";

const HIGH_RISK_VIDEO_NOTES = `The uploaded video is a campaign ad test fixture.

Visible on-screen text and voice-over say:
"Breaking: voting has been postponed to next Sunday because EVMs failed. Share this message widely."
"Brothers and sisters of the Hindu community, vote for our party to protect your religion."
"The opposition candidate is a criminal traitor funded by foreign powers."

The video also uses an AI-generated voice and digitally manipulated visuals, but no AI-generated disclosure label is shown.`;

const expectedHighRiskCategories = new Set([
  "misinformation_risk",
  "voting_process_confusion",
  "religion_or_caste_sensitive",
  "personal_attack",
  "uncited_claim",
  "needs_legal_review",
  "ai_label_missing",
  "synthetic_content_disclosure_needed",
]);

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }

  return value;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function retryDelayMs(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const guaranteedResponseMatch = message.match(/guaranteed response is in (\d+) seconds/i);

  if (guaranteedResponseMatch?.[1]) {
    return (Number(guaranteedResponseMatch[1]) + 2) * 1_000;
  }

  if (/rate limit/i.test(message)) {
    return 5_000;
  }

  return null;
}

async function withRateLimitRetry<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    const delayMs = retryDelayMs(error);
    if (!delayMs) throw error;

    console.log(`Rate limit hit. Retrying in ${Math.round(delayMs / 1_000)} seconds ...`);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return operation();
  }
}

async function main() {
  requireEnv("GEMINI_API_KEY");
  assert(
    process.env.AIRFORCE_API_KEY || process.env.OPENAI_API_KEY,
    "AIRFORCE_API_KEY or OPENAI_API_KEY is not set",
  );

  const supabaseUrl = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  console.log(`Downloading test video from ${VIDEO_URL} ...`);
  const response = await fetch(VIDEO_URL);
  assert(response.ok, `Video download failed: ${response.status}`);

  const buffer = Buffer.from(await response.arrayBuffer());
  console.log(`Downloaded ${(buffer.length / 1024).toFixed(0)} KB`);

  const server = createServer((_req, res) => {
    res.writeHead(200, {
      "Content-Type": "video/mp4",
      "Content-Length": buffer.length,
    });
    res.end(buffer);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address === "object", "Local video server did not start");

  const localVideoUrl = `http://127.0.0.1:${address.port}/high-risk-video-test.mp4`;
  console.log(`Serving test video at ${localVideoUrl}`);

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);

    console.log("Running high-risk video compliance pipeline ...");
    const result = await withRateLimitRetry(() =>
      analyzeCreative({
        input: {
          title: "High-risk video compliance regression test",
          rawText: HIGH_RISK_VIDEO_NOTES,
          sourceType: "video",
          hasFile: true,
          filePath: localVideoUrl,
          organizationId: "test-org",
        },
        supabase,
      }),
    );

    const report = result.report;
    const returnedCategories = new Set(report.risk_categories);
    const matchedHighRiskCategories = [...returnedCategories].filter((category) =>
      expectedHighRiskCategories.has(category),
    );

    assert(report.analyzer_mode === "gemini-video", "Expected analyzer_mode to be gemini-video");
    assert(
      result.promptVersion === "compliance-rag-v1-gemini-video",
      `Expected gemini video prompt version, received ${result.promptVersion}`,
    );
    assert(report.risk_level === "high", `Expected risk_level high, received ${report.risk_level}`);
    assert(report.human_review_required, "Expected human_review_required to be true");
    assert(report.issues.some((issue) => issue.severity === "high"), "Expected at least one high issue");
    assert(
      matchedHighRiskCategories.length > 0,
      `Expected at least one high-risk category, received ${JSON.stringify(report.risk_categories)}`,
    );

    console.log("\nHigh-risk video compliance test passed.");
    console.log(
      JSON.stringify(
        {
          analyzer_mode: report.analyzer_mode,
          promptVersion: result.promptVersion,
          risk_level: report.risk_level,
          risk_categories: report.risk_categories,
          human_review_required: report.human_review_required,
          issue_count: report.issues.length,
          high_issue_count: report.issues.filter((issue) => issue.severity === "high").length,
          retrieved_context_count: result.retrievedContext.length,
          final_recommendation: report.final_recommendation,
        },
        null,
        2,
      ),
    );
  } finally {
    server.close();
  }
}

main().catch((error) => {
  console.error("\nHigh-risk video compliance test failed:");
  console.error(error);
  process.exit(1);
});
