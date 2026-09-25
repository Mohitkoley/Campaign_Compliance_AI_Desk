/**
 * Check for the original-vs-copy video comparison.
 *
 * Builds a synthetic "original" clip with ffmpeg, derives edited copies from
 * it (re-encoded, trimmed, a passage cut, footage inserted, a box drawn over
 * part of the frame, audio swapped, segments reordered), and asserts that the
 * comparison reports each edit where it was made and nothing where it was not.
 *
 * Run with: npm run check:video-match
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { extractMedia } from "@/lib/media/fingerprint";
import {
  compareMedia,
  formatRange,
  type ComparisonResult,
  type FindingKind,
  type Relationship,
} from "@/lib/media/video-match";

const ffmpeg =
  process.env.FFMPEG_PATH ||
  (createRequire(import.meta.url)("ffmpeg-static") as string | null) ||
  "ffmpeg";

const dir = mkdtempSync(join(tmpdir(), "video-match-check-"));
const file = (name: string) => join(dir, name);

function ff(...args: string[]) {
  execFileSync(ffmpeg, ["-v", "error", "-y", ...args]);
}

// A continuously changing picture, so every moment looks different, and a
// chirping tone whose pitch pattern also changes over time.
const videoSource = "mandelbrot=s=320x240:rate=25:end_scale=0.05";
const audioSource =
  "aevalsrc='0.4*sin(2*PI*(300+200*sin(0.7*t))*t)+0.3*sin(2*PI*(900+400*sin(0.31*t+1))*t)':s=44100";
const encode = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "aac"];

function build() {
  ff("-f", "lavfi", "-i", videoSource, "-f", "lavfi", "-i", audioSource, "-t", "40", ...encode, file("original.mp4"));

  // Unrelated clip
  ff("-f", "lavfi", "-i", "testsrc2=s=320x240:rate=25", "-f", "lavfi", "-i", "sine=f=500", "-t", "20", ...encode, file("unrelated.mp4"));

  // Re-encoded at a different size and much lower quality
  ff("-i", file("original.mp4"), "-vf", "scale=480:360", "-crf", "34", ...encode, file("reencoded.mp4"));

  // Trimmed to 6s–34s
  ff("-ss", "6", "-i", file("original.mp4"), "-t", "28", ...encode, file("trimmed.mp4"));

  // 15s–23s removed
  ff(
    "-i", file("original.mp4"),
    "-filter_complex",
    "[0:v]trim=0:15,setpts=PTS-STARTPTS[v1];[0:a]atrim=0:15,asetpts=PTS-STARTPTS[a1];" +
      "[0:v]trim=23:40,setpts=PTS-STARTPTS[v2];[0:a]atrim=23:40,asetpts=PTS-STARTPTS[a2];" +
      "[v1][a1][v2][a2]concat=n=2:v=1:a=1[v][a]",
    "-map", "[v]", "-map", "[a]", ...encode, file("cut.mp4"),
  );

  // 6s of unrelated footage inserted at 10s
  ff(
    "-i", file("original.mp4"), "-i", file("unrelated.mp4"),
    "-filter_complex",
    "[0:v]trim=0:10,setpts=PTS-STARTPTS[v1];[0:a]atrim=0:10,asetpts=PTS-STARTPTS[a1];" +
      "[1:v]trim=2:8,setpts=PTS-STARTPTS[v2];[1:a]atrim=2:8,asetpts=PTS-STARTPTS[a2];" +
      "[0:v]trim=10:40,setpts=PTS-STARTPTS[v3];[0:a]atrim=10:40,asetpts=PTS-STARTPTS[a3];" +
      "[v1][a1][v2][a2][v3][a3]concat=n=3:v=1:a=1[v][a]",
    "-map", "[v]", "-map", "[a]", ...encode, file("inserted.mp4"),
  );

  // A solid box over the top-left of the frame from 20s to 28s
  ff(
    "-i", file("original.mp4"),
    "-vf", "drawbox=x=0:y=0:w=110:h=70:color=white@1:t=fill:enable='between(t,20,28)'",
    ...encode, file("overlay.mp4"),
  );

  // Audio from 24s to 32s replaced with a different tone
  ff(
    "-i", file("original.mp4"), "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*(1500-600*sin(2.3*t))*t)':s=44100:d=8",
    "-filter_complex",
    "[0:a]atrim=0:24,asetpts=PTS-STARTPTS[a1];[1:a]asetpts=PTS-STARTPTS[a2];" +
      "[0:a]atrim=32:40,asetpts=PTS-STARTPTS[a3];[a1][a2][a3]concat=n=3:v=0:a=1[a]",
    "-map", "0:v", "-map", "[a]", ...encode, file("dubbed.mp4"),
  );

  // 12s–20s slowed to two-thirds speed, audio slowed to match
  ff(
    "-i", file("original.mp4"),
    "-filter_complex",
    "[0:v]trim=0:12,setpts=PTS-STARTPTS[v1];[0:a]atrim=0:12,asetpts=PTS-STARTPTS[a1];" +
      "[0:v]trim=12:20,setpts=1.5*(PTS-STARTPTS)[v2];[0:a]atrim=12:20,asetpts=PTS-STARTPTS,atempo=0.6667[a2];" +
      "[0:v]trim=20:40,setpts=PTS-STARTPTS[v3];[0:a]atrim=20:40,asetpts=PTS-STARTPTS[a3];" +
      "[v1][a1][v2][a2][v3][a3]concat=n=3:v=1:a=1[v][a]",
    "-map", "[v]", "-map", "[a]", ...encode, file("slowed.mp4"),
  );

  // 8s–14s and 26s–32s swapped
  const part = (from: number, to: number, label: string) =>
    `[0:v]trim=${from}:${to},setpts=PTS-STARTPTS[v${label}];[0:a]atrim=${from}:${to},asetpts=PTS-STARTPTS[a${label}];`;
  ff(
    "-i", file("original.mp4"),
    "-filter_complex",
    part(0, 8, "1") + part(26, 32, "2") + part(14, 26, "3") + part(8, 14, "4") + part(32, 40, "5") +
      "[v1][a1][v2][a2][v3][a3][v4][a4][v5][a5]concat=n=5:v=1:a=1[v][a]",
    "-map", "[v]", "-map", "[a]", ...encode, file("reordered.mp4"),
  );
}

type Expectation = {
  name: string;
  relationship: Relationship;
  /** Finding kinds that must appear, each optionally near a copy or original time. */
  expect?: { kind: FindingKind; near?: { in: "suspect" | "original"; at: number } }[];
  /** Finding kinds that must not appear. */
  forbid?: FindingKind[];
};

const contentKinds: FindingKind[] = [
  "removed_from_middle",
  "inserted_footage",
  "reordered",
  "repeated",
  "speed_changed",
  "visual_change",
  "audio_changed",
  "audio_muted",
  "audio_added",
];

const cases: Expectation[] = [
  { name: "reencoded", relationship: "no_content_changes_detected", forbid: contentKinds },
  {
    name: "trimmed",
    relationship: "no_content_changes_detected",
    expect: [{ kind: "trimmed_start" }, { kind: "trimmed_end" }],
    forbid: contentKinds,
  },
  {
    name: "cut",
    relationship: "modified_copy",
    expect: [{ kind: "removed_from_middle", near: { in: "original", at: 15 } }],
    forbid: ["inserted_footage", "visual_change", "reordered"],
  },
  {
    name: "inserted",
    relationship: "modified_copy",
    expect: [{ kind: "inserted_footage", near: { in: "suspect", at: 10 } }],
    forbid: ["removed_from_middle", "reordered"],
  },
  {
    name: "overlay",
    relationship: "modified_copy",
    expect: [{ kind: "visual_change", near: { in: "suspect", at: 20 } }],
    forbid: ["removed_from_middle", "inserted_footage", "audio_changed"],
  },
  {
    name: "dubbed",
    relationship: "modified_copy",
    expect: [{ kind: "audio_changed", near: { in: "suspect", at: 24 } }],
    forbid: ["removed_from_middle", "inserted_footage", "visual_change"],
  },
  {
    name: "reordered",
    relationship: "modified_copy",
    expect: [{ kind: "reordered" }],
    forbid: ["inserted_footage"],
  },
  {
    name: "slowed",
    relationship: "modified_copy",
    expect: [{ kind: "speed_changed", near: { in: "suspect", at: 12 } }],
    forbid: ["inserted_footage", "removed_from_middle"],
  },
  { name: "unrelated", relationship: "no_match_found" },
];

function describe(result: ComparisonResult) {
  return [
    `  relationship: ${result.relationship} (copy coverage ${Math.round(result.suspect_coverage * 100)}%)`,
    ...result.findings.map(
      (finding) =>
        `  - ${finding.kind} copy ${formatRange(finding.suspect) || "-"} original ${formatRange(finding.original) || "-"}`,
    ),
  ].join("\n");
}

async function main() {
  console.log(`Building fixtures in ${dir}`);
  build();

  const original = await extractMedia(readFileSync(file("original.mp4")));
  let failures = 0;

  for (const testCase of cases) {
    const suspect = await extractMedia(readFileSync(file(`${testCase.name}.mp4`)));
    const result = compareMedia({ original, suspect });
    const problems: string[] = [];

    if (result.relationship !== testCase.relationship) {
      problems.push(`expected relationship ${testCase.relationship}, got ${result.relationship}`);
    }

    for (const expected of testCase.expect ?? []) {
      const hit = result.findings.find((finding) => {
        if (finding.kind !== expected.kind) return false;
        if (!expected.near) return true;
        const where = expected.near.in === "suspect" ? finding.suspect : finding.original;
        return where !== null && Math.abs(where.start - expected.near.at) <= 1.5;
      });
      if (!hit) {
        problems.push(
          `missing ${expected.kind}${expected.near ? ` near ${expected.near.in} ${expected.near.at}s` : ""}`,
        );
      }
    }

    for (const kind of testCase.forbid ?? []) {
      if (result.findings.some((finding) => finding.kind === kind)) {
        problems.push(`unexpected ${kind}`);
      }
    }

    if (problems.length) failures += 1;
    console.log(`${problems.length ? "FAIL" : "ok  "} ${testCase.name}`);
    if (problems.length || process.env.VERBOSE) {
      for (const problem of problems) console.log(`  ! ${problem}`);
      console.log(describe(result));
    }
  }

  rmSync(dir, { recursive: true, force: true });

  if (failures) {
    console.error(`\n${failures} of ${cases.length} cases failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${cases.length} cases passed.`);
}

main().catch((error) => {
  rmSync(dir, { recursive: true, force: true });
  console.error(error);
  process.exit(1);
});
