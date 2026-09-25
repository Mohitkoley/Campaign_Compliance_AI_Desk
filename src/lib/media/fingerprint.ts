import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { unlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  audioSampleRate,
  maxAnalysedSeconds,
  sampleRate,
  thumbSize,
  type ExtractedMedia,
} from "@/lib/media/video-match";

/**
 * Video decoding for comparison.
 *
 * ffmpeg reduces a video to what the matcher needs and nothing more: a small
 * grayscale thumbnail every half second, and mono 8kHz audio. The file is
 * written to a temp path first because MP4 files commonly keep their index at
 * the end, which ffmpeg cannot read from a pipe.
 *
 * The binary comes from FFMPEG_PATH when set, then the bundled ffmpeg-static
 * build, then whatever `ffmpeg` is on the PATH.
 */

let resolvedBinary: string | null = null;

function ffmpegBinary() {
  if (resolvedBinary) return resolvedBinary;

  const fromEnv = process.env.FFMPEG_PATH;
  if (fromEnv && existsSync(fromEnv)) return (resolvedBinary = fromEnv);

  try {
    const bundled = createRequire(import.meta.url)("ffmpeg-static") as string | null;
    if (bundled && existsSync(bundled)) return (resolvedBinary = bundled);
  } catch {
    // Not installed for this platform; fall through to the PATH.
  }

  return (resolvedBinary = "ffmpeg");
}

function run(args: string[]) {
  return new Promise<Buffer>((resolve, reject) => {
    execFile(
      ffmpegBinary(),
      args,
      { encoding: "buffer", maxBuffer: 256 * 1024 * 1024, timeout: 120_000 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr.toString().trim().split("\n").pop() || error.message));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

export class NoVideoStreamError extends Error {
  constructor() {
    super("The file has no readable video stream. Upload a video file.");
  }
}

/**
 * Decodes a video into thumbnails and audio. Throws NoVideoStreamError when
 * the file is not a video ffmpeg can read. A missing audio track is not an
 * error: `audio` is null.
 */
export async function extractMedia(bytes: ArrayBuffer | Buffer): Promise<ExtractedMedia> {
  const path = join(tmpdir(), `video-compare-${crypto.randomUUID()}`);
  await writeFile(path, Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes));

  try {
    // One extra second past the limit tells us whether the file was cut off.
    const limit = String(maxAnalysedSeconds + 1);

    const video = await run([
      "-v", "error",
      "-i", path,
      "-t", limit,
      "-an",
      "-vf", `fps=${sampleRate},scale=${thumbSize}:${thumbSize}:flags=area,format=gray`,
      "-f", "rawvideo",
      "pipe:1",
    ]).catch(() => null);

    const frameBytes = thumbSize * thumbSize;
    if (!video || video.length < frameBytes) throw new NoVideoStreamError();

    const allFrames: Uint8Array[] = [];
    for (let offset = 0; offset + frameBytes <= video.length; offset += frameBytes) {
      allFrames.push(new Uint8Array(video.subarray(offset, offset + frameBytes)));
    }
    const maxFrames = maxAnalysedSeconds * sampleRate;
    const truncated = allFrames.length > maxFrames;
    const frames = allFrames.slice(0, maxFrames);

    const audioBuffer = await run([
      "-v", "error",
      "-i", path,
      "-t", String(maxAnalysedSeconds),
      "-vn",
      "-ac", "1",
      "-ar", String(audioSampleRate),
      "-f", "s16le",
      "pipe:1",
    ]).catch(() => null);

    const audio =
      audioBuffer && audioBuffer.length >= 2
        ? new Int16Array(
            audioBuffer.buffer.slice(
              audioBuffer.byteOffset,
              audioBuffer.byteOffset + (audioBuffer.length - (audioBuffer.length % 2)),
            ),
          )
        : null;

    return { frames, audio, truncated };
  } finally {
    await unlink(path).catch(() => {});
  }
}
