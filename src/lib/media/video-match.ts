/**
 * Original-vs-copy video comparison.
 *
 * A campaign usually has the original of a clip that is circulating in edited
 * form: a speech with a sentence cut out, a rally clip with a caption burned
 * in, an interview with the audio swapped. The question here is narrower and
 * far more answerable than "is this fake": given the original, which parts of
 * the copy come from it, and what was cut, added, moved, or altered?
 *
 * Everything in this file is pure so it can be checked without ffmpeg or a
 * database. Decoding lives in `fingerprint.ts`.
 *
 * Method, deliberately simple and explainable to a lawyer:
 *   - Video is sampled at a fixed rate and each frame reduced to a 64x64
 *     grayscale thumbnail. A 64-bit perceptual hash (DCT of a 32x32 reduction)
 *     survives re-encoding, resizing and platform compression, so two copies
 *     of the same moment hash close together while different moments do not.
 *   - Audio is reduced to a 64-bit spectral fingerprint per sample window.
 *   - The copy is walked frame by frame and aligned to the original. Runs of
 *     aligned frames are "matched segments"; what falls outside them is a cut
 *     or an insertion. Inside matched segments, thumbnails and audio are
 *     compared directly to find localised visual edits and audio changes.
 *
 * Output is a list of observable differences with timestamps, never a verdict
 * on authenticity. A copy with no differences found is "no content changes
 * detected", not "genuine".
 */

export const algorithmVersion = "vm-1";

/** Frames sampled per second. Two gives half-second cut precision. */
export const sampleRate = 2;
/** Thumbnail edge in pixels. Frames arrive as sampleSize*sampleSize bytes. */
export const thumbSize = 64;
/** Audio is decoded to mono PCM at this rate. */
export const audioSampleRate = 8000;
/** Longest stretch of a file that is analysed, in seconds. */
export const maxAnalysedSeconds = 600;

/** Hamming distance (of 64) under which two frame hashes are the same moment. */
const frameMatchThreshold = 12;
/** Spectral correlation under which two audio windows are treated as different. */
const audioSimilarityThreshold = 0.7;
/** RMS level, in dBFS, under which a window is silent. */
const silenceDb = -50;
/** Shortest cut, insertion, or change reported, in samples (1 second). */
const minReportSamples = 2;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A 64-bit hash as two unsigned 32-bit halves, or null for a blank frame. */
export type Hash64 = { hi: number; lo: number } | null;

export type ExtractedMedia = {
  /** Grayscale thumbnails, thumbSize*thumbSize bytes each, at sampleRate. */
  frames: Uint8Array[];
  /** Mono 16-bit PCM at audioSampleRate, or null when there is no audio. */
  audio: Int16Array | null;
  /** True when the source ran longer than maxAnalysedSeconds. */
  truncated: boolean;
};

export type Fingerprint = {
  sampleRate: number;
  frameHashes: Hash64[];
  /** Only used when both files are in hand, so it is never stored. */
  audio: AudioProfile | null;
  durationSeconds: number;
  truncated: boolean;
};

/** The storable form of a fingerprint: hashes as hex strings. */
export type StoredFingerprint = {
  sample_rate: number;
  frame_hashes: (string | null)[];
  duration_seconds: number;
};

export type TimeRange = { start: number; end: number };

export type MatchedSegment = {
  suspect: TimeRange;
  original: TimeRange;
  /** Mean frame hash distance across the segment, 0 (identical) to 64. */
  meanDistance: number;
  /** Original seconds covered per suspect second. 1 is normal speed. */
  speedRatio: number;
};

export type FindingKind =
  | "removed_from_middle"
  | "trimmed_start"
  | "trimmed_end"
  | "inserted_footage"
  | "reordered"
  | "repeated"
  | "speed_changed"
  | "visual_change"
  | "frame_wide_change"
  | "audio_changed"
  | "audio_muted"
  | "audio_added";

export type Finding = {
  kind: FindingKind;
  severity: "low" | "medium" | "high";
  /** Where in the copy this is, when the difference exists in the copy. */
  suspect: TimeRange | null;
  /** Where in the original this is, when it maps to the original. */
  original: TimeRange | null;
  description: string;
  /** Frame regions involved, for visual changes. */
  regions?: string[];
};

export type Relationship =
  | "identical_file"
  | "no_content_changes_detected"
  | "modified_copy"
  | "partial_reuse"
  | "no_match_found"
  | "inconclusive";

export type ComparisonResult = {
  algorithm_version: string;
  relationship: Relationship;
  summary: string;
  original_duration: number;
  suspect_duration: number;
  /** Share of the copy's duration that was traced to the original. */
  suspect_coverage: number;
  /** Share of the original's duration that appears in the copy. */
  original_coverage: number;
  matched_segments: MatchedSegment[];
  findings: Finding[];
  limitations: string[];
};

// ---------------------------------------------------------------------------
// Bit helpers
// ---------------------------------------------------------------------------

function popcount32(value: number) {
  let v = value - ((value >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** Hamming distance between two hashes, or null if either is blank. */
export function hamming(a: Hash64, b: Hash64) {
  if (!a || !b) return null;
  return popcount32((a.hi ^ b.hi) >>> 0) + popcount32((a.lo ^ b.lo) >>> 0);
}

function packBits(bits: boolean[]): { hi: number; lo: number } {
  let hi = 0;
  let lo = 0;
  for (let index = 0; index < 64; index += 1) {
    if (!bits[index]) continue;
    if (index < 32) hi = (hi | (1 << (31 - index))) >>> 0;
    else lo = (lo | (1 << (63 - index))) >>> 0;
  }
  return { hi, lo };
}

export function hashToHex(hash: Hash64) {
  if (!hash) return null;
  return hash.hi.toString(16).padStart(8, "0") + hash.lo.toString(16).padStart(8, "0");
}

export function hexToHash(hex: string | null | undefined): Hash64 {
  if (!hex || hex.length !== 16) return null;
  return {
    hi: Number.parseInt(hex.slice(0, 8), 16) >>> 0,
    lo: Number.parseInt(hex.slice(8), 16) >>> 0,
  };
}

// ---------------------------------------------------------------------------
// Frame hashing
// ---------------------------------------------------------------------------

const dctSize = 32;
const dctCos: Float64Array = (() => {
  const table = new Float64Array(dctSize * dctSize);
  for (let u = 0; u < dctSize; u += 1) {
    for (let x = 0; x < dctSize; x += 1) {
      table[u * dctSize + x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * dctSize));
    }
  }
  return table;
})();

/** Box-downsamples a 64x64 thumbnail to 32x32. */
function reduceTo32(frame: Uint8Array) {
  const out = new Float64Array(dctSize * dctSize);
  const factor = thumbSize / dctSize;
  for (let y = 0; y < dctSize; y += 1) {
    for (let x = 0; x < dctSize; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy += 1) {
        for (let dx = 0; dx < factor; dx += 1) {
          sum += frame[(y * factor + dy) * thumbSize + x * factor + dx];
        }
      }
      out[y * dctSize + x] = sum / (factor * factor);
    }
  }
  return out;
}

/**
 * Perceptual hash of one thumbnail. Returns null for frames with almost no
 * detail (black, white, or flat colour), which would otherwise match each
 * other everywhere and produce false alignments.
 */
export function frameHash(frame: Uint8Array): Hash64 {
  const pixels = reduceTo32(frame);

  let mean = 0;
  for (const value of pixels) mean += value;
  mean /= pixels.length;
  let variance = 0;
  for (const value of pixels) variance += (value - mean) ** 2;
  variance /= pixels.length;
  if (variance < 20) return null;

  // Only the 8x8 low-frequency block is needed, so compute just that.
  const rows = new Float64Array(8 * dctSize);
  for (let u = 0; u < 8; u += 1) {
    for (let x = 0; x < dctSize; x += 1) {
      let sum = 0;
      for (let y = 0; y < dctSize; y += 1) {
        sum += dctCos[u * dctSize + y] * pixels[y * dctSize + x];
      }
      rows[u * dctSize + x] = sum;
    }
  }
  const coefficients: number[] = [];
  for (let u = 0; u < 8; u += 1) {
    for (let v = 0; v < 8; v += 1) {
      let sum = 0;
      for (let x = 0; x < dctSize; x += 1) {
        sum += dctCos[v * dctSize + x] * rows[u * dctSize + x];
      }
      coefficients.push(sum);
    }
  }

  // Median over the AC terms; the DC term only carries overall brightness.
  const sorted = coefficients.slice(1).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return packBits(coefficients.map((value) => value > median));
}

// ---------------------------------------------------------------------------
// Audio fingerprinting
// ---------------------------------------------------------------------------

const fftSize = 512;
const bandCount = 33;

function fftPower(input: Float64Array): Float64Array {
  const n = input.length;
  const re = Float64Array.from(input);
  const im = new Float64Array(n);

  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
    }
  }

  for (let length = 2; length <= n; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    for (let start = 0; start < n; start += length) {
      for (let k = 0; k < length / 2; k += 1) {
        const wr = Math.cos(angle * k);
        const wi = Math.sin(angle * k);
        const a = start + k;
        const b = a + length / 2;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }

  const power = new Float64Array(n / 2);
  for (let k = 0; k < n / 2; k += 1) power[k] = re[k] ** 2 + im[k] ** 2;
  return power;
}

const bandEdges: number[] = (() => {
  // Log-spaced from 200Hz to 3.5kHz: where speech energy lives, and safely
  // under the Nyquist limit of 8kHz audio.
  const low = 200;
  const high = 3500;
  const binHz = audioSampleRate / fftSize;
  const edges: number[] = [];
  for (let band = 0; band <= bandCount; band += 1) {
    const hz = low * (high / low) ** (band / bandCount);
    edges.push(Math.max(1, Math.round(hz / binHz)));
  }
  return edges;
})();

const hann: Float64Array = (() => {
  const window = new Float64Array(fftSize);
  for (let i = 0; i < fftSize; i += 1) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (fftSize - 1));
  }
  return window;
})();

export type AudioProfile = {
  /** Mean-centred log band energies per window, or null for silence. */
  spectra: (Float64Array | null)[];
  /** RMS level per window, in dBFS. */
  levels: number[];
};

/**
 * One spectral profile per video sample window: the log energy in each of
 * 33 speech bands, averaged over the window so that small timing offsets
 * between two copies barely move it. Two windows are compared by correlating
 * their profiles, which ignores overall volume and survives re-encoding.
 */
export function audioProfile(audio: Int16Array, windows: number): AudioProfile {
  const samplesPerWindow = audioSampleRate / sampleRate;
  const spectra: (Float64Array | null)[] = [];
  const levels: number[] = [];

  for (let w = 0; w < windows; w += 1) {
    const start = w * samplesPerWindow;
    const end = Math.min(start + samplesPerWindow, audio.length);

    if (end - start < fftSize) {
      spectra.push(null);
      levels.push(-120);
      continue;
    }

    let energy = 0;
    for (let i = start; i < end; i += 1) energy += (audio[i] / 32768) ** 2;
    const rms = Math.sqrt(energy / (end - start));
    const db = rms > 0 ? 20 * Math.log10(rms) : -120;
    levels.push(Math.round(db));

    if (db < silenceDb) {
      spectra.push(null);
      continue;
    }

    const spectrum = new Float64Array(fftSize / 2);
    let frames = 0;
    const frame = new Float64Array(fftSize);
    for (let offset = start; offset + fftSize <= end; offset += fftSize / 2) {
      for (let i = 0; i < fftSize; i += 1) frame[i] = (audio[offset + i] / 32768) * hann[i];
      const power = fftPower(frame);
      for (let k = 0; k < power.length; k += 1) spectrum[k] += power[k];
      frames += 1;
    }

    const bands = new Float64Array(bandCount);
    let mean = 0;
    for (let band = 0; band < bandCount; band += 1) {
      let sum = 0;
      const from = bandEdges[band];
      const to = Math.max(bandEdges[band + 1], from + 1);
      for (let k = from; k < to && k < spectrum.length; k += 1) sum += spectrum[k];
      bands[band] = Math.log10(sum / frames + 1e-9);
      mean += bands[band];
    }
    mean /= bandCount;
    for (let band = 0; band < bandCount; band += 1) bands[band] -= mean;
    spectra.push(bands);
  }

  return { spectra, levels };
}

/** Pearson correlation of two mean-centred profiles, 1 meaning the same shape. */
export function spectralSimilarity(a: Float64Array | null, b: Float64Array | null) {
  if (!a || !b) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    na += a[index] ** 2;
    nb += b[index] ** 2;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : null;
}

// ---------------------------------------------------------------------------
// Fingerprints
// ---------------------------------------------------------------------------

export function buildFingerprint(media: ExtractedMedia): Fingerprint {
  const frameHashes = media.frames.map(frameHash);

  return {
    sampleRate,
    frameHashes,
    audio: media.audio ? audioProfile(media.audio, media.frames.length) : null,
    durationSeconds: media.frames.length / sampleRate,
    truncated: media.truncated,
  };
}

export function toStoredFingerprint(fingerprint: Fingerprint): StoredFingerprint {
  return {
    sample_rate: fingerprint.sampleRate,
    frame_hashes: fingerprint.frameHashes.map(hashToHex),
    duration_seconds: fingerprint.durationSeconds,
  };
}

export function fromStoredFrameHashes(stored: (string | null)[] | null | undefined): Hash64[] {
  return Array.isArray(stored) ? stored.map((hex) => hexToHash(hex)) : [];
}

/**
 * Fast screen of how much of `candidate` appears anywhere in `original`, in
 * seconds. Used to pick which preserved videos deserve a full comparison, so
 * it only checks every other frame and ignores order.
 */
export function quickOverlapSeconds(original: Hash64[], candidate: Hash64[]) {
  const originalHashes = original.filter((hash): hash is NonNullable<Hash64> => hash !== null);
  if (originalHashes.length === 0) return 0;

  let matched = 0;
  for (let i = 0; i < candidate.length; i += 2) {
    const hash = candidate[i];
    if (!hash) continue;
    for (const other of originalHashes) {
      if ((hamming(hash, other) ?? 64) <= frameMatchThreshold) {
        matched += 1;
        break;
      }
    }
  }
  return (matched * 2) / sampleRate;
}

// ---------------------------------------------------------------------------
// Alignment
// ---------------------------------------------------------------------------

type FramePair = { i: number; j: number; distance: number | null };
type RawSegment = { pairs: FramePair[] };

function frameDistance(a: Hash64[], b: Hash64[], i: number, j: number) {
  if (i < 0 || j < 0 || i >= a.length || j >= b.length) return 64;
  const distance = hamming(a[i], b[j]);
  // Blank against blank is neutral; blank against content is a mismatch.
  if (distance === null) return a[i] === null && b[j] === null ? 0 : 64;
  return distance;
}

/**
 * For each copy frame, the original frames it could be, best first. Blank
 * frames have no candidates: they carry no information about position.
 */
function candidateMatches(suspect: Hash64[], original: Hash64[]) {
  return suspect.map((hash) => {
    if (!hash) return [] as { j: number; d: number }[];
    const matches: { j: number; d: number }[] = [];
    original.forEach((other, j) => {
      const d = hamming(hash, other);
      if (d !== null && d <= frameMatchThreshold) matches.push({ j, d });
    });
    return matches.sort((a, b) => a.d - b.d).slice(0, 12);
  });
}

/**
 * Follows the original forward from (i, j) for as long as the copy keeps
 * matching it. Steps of 0 or 2 original frames are allowed so that slowed or
 * sped-up footage still traces. A run ends at a real mismatch, or when a
 * clearly better match appears elsewhere in the original for two frames in a
 * row, which is what a jump cut between similar-looking shots looks like.
 */
function traceRun(
  suspect: Hash64[],
  original: Hash64[],
  candidates: { j: number; d: number }[][],
  startI: number,
  startJ: number,
): RawSegment {
  const pairs: FramePair[] = [
    { i: startI, j: startJ, distance: frameDistance(suspect, original, startI, startJ) },
  ];
  let j = startJ;
  let tolerated = 0;
  let betterElsewhere = 0;

  for (let i = startI + 1; i < suspect.length; i += 1) {
    const options = [j + 1, j + 2, j].map((next) => ({
      next,
      distance: frameDistance(suspect, original, i, next),
    }));
    // Normal speed wins unless another step is clearly closer; otherwise
    // near-identical frames in a static shot would read as speed changes.
    const best = options.reduce((a, b) => (b.distance + 2 <= a.distance ? b : a));

    if (best.distance > frameMatchThreshold) {
      // One bad frame (a transition, a glitch) is tolerated if the run resumes.
      if (tolerated === 0 && frameDistance(suspect, original, i + 1, j + 2) <= frameMatchThreshold) {
        tolerated += 1;
        j += 1;
        continue;
      }
      break;
    }

    const globalBest = candidates[i][0];
    if (
      globalBest &&
      Math.abs(globalBest.j - best.next) > 2 &&
      globalBest.d + 4 <= best.distance
    ) {
      betterElsewhere += 1;
      if (betterElsewhere >= 2) {
        pairs.pop();
        break;
      }
    } else {
      betterElsewhere = 0;
    }

    j = best.next;
    tolerated = 0;
    pairs.push({ i, j, distance: suspect[i] === null ? null : best.distance });
  }

  return { pairs };
}

function align(suspect: Hash64[], original: Hash64[]) {
  const candidates = candidateMatches(suspect, original);
  const segments: RawSegment[] = [];
  let i = 0;

  while (i < suspect.length) {
    if (candidates[i].length === 0) {
      i += 1;
      continue;
    }

    let best: RawSegment | null = null;
    for (const candidate of candidates[i]) {
      const run = traceRun(suspect, original, candidates, i, candidate.j);
      if (!best || run.pairs.length > best.pairs.length) best = run;
    }

    if (!best || best.pairs.length === 0) {
      i += 1;
      continue;
    }

    segments.push(best);
    i = best.pairs[best.pairs.length - 1].i + 1;
  }

  // A single matched frame surrounded by unmatched footage is almost always a
  // coincidence (two similar-looking shots), not reuse.
  return segments.filter((segment) => segment.pairs.length >= minReportSamples);
}

// ---------------------------------------------------------------------------
// Frame content comparison inside matched segments
// ---------------------------------------------------------------------------

const gridSize = 4;
const cellSize = thumbSize / gridSize;

function normalise(frame: Uint8Array) {
  let mean = 0;
  for (const value of frame) mean += value;
  mean /= frame.length;
  let variance = 0;
  for (const value of frame) variance += (value - mean) ** 2;
  const std = Math.sqrt(variance / frame.length) || 1;
  const out = new Float32Array(frame.length);
  for (let index = 0; index < frame.length; index += 1) out[index] = (frame[index] - mean) / std;
  return out;
}

/** Mean absolute difference per grid cell, after brightness normalisation. */
function cellDifferences(a: Uint8Array, b: Uint8Array) {
  const na = normalise(a);
  const nb = normalise(b);
  const cells = new Array<number>(gridSize * gridSize).fill(0);
  for (let y = 0; y < thumbSize; y += 1) {
    for (let x = 0; x < thumbSize; x += 1) {
      const cell = Math.floor(y / cellSize) * gridSize + Math.floor(x / cellSize);
      cells[cell] += Math.abs(na[y * thumbSize + x] - nb[y * thumbSize + x]);
    }
  }
  return cells.map((sum) => sum / (cellSize * cellSize));
}

function regionName(cell: number) {
  const row = Math.floor(cell / gridSize);
  const column = cell % gridSize;
  const vertical = row === 0 ? "top" : row === gridSize - 1 ? "bottom" : "middle";
  const horizontal = column === 0 ? "left" : column === gridSize - 1 ? "right" : "centre";
  return vertical === "middle" && horizontal === "centre" ? "centre" : `${vertical} ${horizontal}`;
}

function median(values: number[]) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// ---------------------------------------------------------------------------
// Reporting helpers
// ---------------------------------------------------------------------------

function toSeconds(sample: number) {
  return Math.round((sample / sampleRate) * 10) / 10;
}

function range(startSample: number, endSampleInclusive: number): TimeRange {
  return {
    start: toSeconds(Math.max(0, startSample)),
    end: toSeconds(Math.max(0, endSampleInclusive + 1)),
  };
}

export function formatTimestamp(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const secs = whole % 60;
  const tenth = Math.round((seconds - whole) * 10);
  return `${minutes}:${String(secs).padStart(2, "0")}${tenth ? `.${tenth}` : ""}`;
}

export function formatRange(value: TimeRange | null) {
  return value ? `${formatTimestamp(value.start)}–${formatTimestamp(value.end)}` : "";
}

/** Groups sorted sample indexes into contiguous runs, bridging short gaps. */
function runsOf(indexes: number[], bridge = 1) {
  const runs: [number, number][] = [];
  for (const index of indexes) {
    const last = runs[runs.length - 1];
    if (last && index <= last[1] + bridge + 1) last[1] = index;
    else runs.push([index, index]);
  }
  return runs;
}

function isBlankRun(hashes: Hash64[], from: number, to: number) {
  for (let index = from; index <= to; index += 1) if (hashes[index]) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

export function compareMedia({
  original,
  suspect,
  identicalFile = false,
}: {
  original: ExtractedMedia;
  suspect: ExtractedMedia;
  identicalFile?: boolean;
}): ComparisonResult {
  const originalPrint = buildFingerprint(original);
  const suspectPrint = buildFingerprint(suspect);
  const o = originalPrint.frameHashes;
  const s = suspectPrint.frameHashes;

  const limitations: string[] = [
    "Frame matching compares whole frames. Footage that was heavily cropped, reframed (for example from landscape to vertical), mirrored, or placed inside another video may not be traced back to the original.",
    "Visual changes are found at thumbnail resolution. Small edits such as a single altered word in on-screen text, or subtle facial changes, can fall below what this comparison can see.",
    "Audio is compared window by window. A voice changed so that it keeps the same rhythm and pitch profile may not register, and neither will an audio shift under half a second.",
  ];
  if (original.truncated || suspect.truncated) {
    limitations.unshift(
      `Only the first ${maxAnalysedSeconds / 60} minutes of each file were analysed.`,
    );
  }

  const base = {
    algorithm_version: algorithmVersion,
    original_duration: originalPrint.durationSeconds,
    suspect_duration: suspectPrint.durationSeconds,
    limitations,
  };

  if (identicalFile) {
    return {
      ...base,
      relationship: "identical_file",
      summary:
        "The two files are byte-for-byte identical (same SHA-256 hash). The copy has not been changed in any way.",
      suspect_coverage: 1,
      original_coverage: 1,
      matched_segments: [
        {
          suspect: { start: 0, end: suspectPrint.durationSeconds },
          original: { start: 0, end: originalPrint.durationSeconds },
          meanDistance: 0,
          speedRatio: 1,
        },
      ],
      findings: [],
    };
  }

  const usableOriginal = o.filter(Boolean).length;
  const usableSuspect = s.filter(Boolean).length;
  if (usableOriginal < minReportSamples || usableSuspect < minReportSamples) {
    return {
      ...base,
      relationship: "inconclusive",
      summary:
        "One of the files has too little usable video (it is too short, or mostly blank frames) for a frame-by-frame comparison.",
      suspect_coverage: 0,
      original_coverage: 0,
      matched_segments: [],
      findings: [],
    };
  }

  const raw = align(s, o);
  const findings: Finding[] = [];

  const matchedSegments: MatchedSegment[] = raw.map((segment) => {
    const first = segment.pairs[0];
    const last = segment.pairs[segment.pairs.length - 1];
    const distances = segment.pairs
      .map((pair) => pair.distance)
      .filter((d): d is number => d !== null);
    const suspectSpan = last.i - first.i + 1;
    const originalSpan = Math.abs(last.j - first.j) + 1;
    return {
      suspect: range(first.i, last.i),
      original: range(Math.min(first.j, last.j), Math.max(first.j, last.j)),
      meanDistance:
        Math.round(
          (distances.reduce((sum, d) => sum + d, 0) / Math.max(distances.length, 1)) * 10,
        ) / 10,
      speedRatio: Math.round((originalSpan / suspectSpan) * 100) / 100,
    };
  });

  // Coverage
  const suspectMatched = new Set<number>();
  const originalUse = new Array<number>(o.length).fill(0);
  for (const segment of raw) {
    const first = segment.pairs[0];
    const last = segment.pairs[segment.pairs.length - 1];
    for (let i = first.i; i <= last.i; i += 1) suspectMatched.add(i);
    for (let j = Math.min(first.j, last.j); j <= Math.max(first.j, last.j); j += 1) {
      originalUse[j] += 1;
    }
  }
  const suspectCoverage = suspectMatched.size / Math.max(s.length, 1);
  const originalCoverage = originalUse.filter((count) => count > 0).length / Math.max(o.length, 1);

  if (raw.length === 0) {
    return {
      ...base,
      relationship: "no_match_found",
      summary:
        "No footage in the copy could be traced to the original. Either they are unrelated, or the copy was transformed (cropped, reframed, mirrored, heavily filtered) beyond what frame matching can follow.",
      suspect_coverage: 0,
      original_coverage: 0,
      matched_segments: [],
      findings: [],
    };
  }

  // Original footage that does not appear in the copy.
  const unusedOriginal = originalUse
    .map((count, j) => (count === 0 ? j : -1))
    .filter((j) => j >= 0);
  for (const [from, to] of runsOf(unusedOriginal)) {
    if (to - from + 1 < minReportSamples || isBlankRun(o, from, to)) continue;
    const atStart = from === 0;
    const atEnd = to === o.length - 1;
    const kind: FindingKind = atStart ? "trimmed_start" : atEnd ? "trimmed_end" : "removed_from_middle";
    const seconds = toSeconds(to - from + 1);
    findings.push({
      kind,
      severity: kind === "removed_from_middle" ? "high" : "low",
      suspect: null,
      original: range(from, to),
      description:
        kind === "removed_from_middle"
          ? `${seconds}s of the original (${formatRange(range(from, to))}) is missing from the middle of the copy. Removing a passage can change what the remaining footage appears to say.`
          : kind === "trimmed_start"
            ? `The copy starts later than the original: the first ${seconds}s (${formatRange(range(from, to))}) is not in it.`
            : `The copy ends earlier than the original: the last ${seconds}s (${formatRange(range(from, to))}) is not in it.`,
    });
  }

  // Footage in the copy that does not come from the original.
  const unmatchedSuspect = s.map((_, i) => i).filter((i) => !suspectMatched.has(i));
  for (const [from, to] of runsOf(unmatchedSuspect)) {
    if (to - from + 1 < minReportSamples) continue;
    const blank = isBlankRun(s, from, to);
    findings.push({
      kind: "inserted_footage",
      severity: blank ? "low" : "high",
      suspect: range(from, to),
      original: null,
      description: blank
        ? `The copy has ${toSeconds(to - from + 1)}s of blank or black frames (${formatRange(range(from, to))}) that are not in the original.`
        : `${toSeconds(to - from + 1)}s of the copy (${formatRange(range(from, to))}) does not come from the original. This is footage from another source, or original footage altered beyond recognition.`,
    });
  }

  // Order and repetition.
  for (let index = 1; index < raw.length; index += 1) {
    const previous = raw[index - 1].pairs;
    const current = raw[index].pairs;
    const previousEnd = previous[previous.length - 1].j;
    const currentStart = current[0].j;
    if (currentStart < previousEnd - 1) {
      const overlapping = originalUse
        .slice(current[0].j, current[current.length - 1].j + 1)
        .some((count) => count > 1);
      findings.push({
        kind: overlapping ? "repeated" : "reordered",
        severity: overlapping ? "medium" : "high",
        suspect: matchedSegments[index].suspect,
        original: matchedSegments[index].original,
        description: overlapping
          ? `Original footage ${formatRange(matchedSegments[index].original)} is shown more than once in the copy, repeated at ${formatRange(matchedSegments[index].suspect)}.`
          : `The copy shows original footage out of order: ${formatRange(matchedSegments[index].original)} of the original appears at ${formatRange(matchedSegments[index].suspect)}, after later material. Reordering can change the apparent sequence of events or the order of a statement.`,
      });
    }
  }

  // Speed, measured over a sliding window so that a slowed passage inside
  // otherwise normal footage is not averaged away.
  const speedWindow = 8;
  for (const segment of raw) {
    const pairs = segment.pairs;
    const flagged: { at: number; rate: number }[] = [];
    for (let k = 0; k + speedWindow < pairs.length; k += 1) {
      const rate =
        (pairs[k + speedWindow].j - pairs[k].j) / (pairs[k + speedWindow].i - pairs[k].i);
      if (Math.abs(rate - 1) >= 0.2) flagged.push({ at: k, rate });
    }
    for (const [from, to] of runsOf(flagged.map((entry) => entry.at), 0)) {
      const rates = flagged.filter((entry) => entry.at >= from && entry.at <= to);
      const rate = Math.round(median(rates.map((entry) => entry.rate)) * 100) / 100;
      const start = pairs[from];
      const end = pairs[Math.min(to + speedWindow, pairs.length - 1)];
      const suspectRange = range(start.i, end.i);
      findings.push({
        kind: "speed_changed",
        severity: "medium",
        suspect: suspectRange,
        original: range(Math.min(start.j, end.j), Math.max(start.j, end.j)),
        description: `Footage around ${formatRange(suspectRange)} plays at about ${rate}x the speed of the original. ${rate < 1 ? "Slowed" : "Sped-up"} footage can make speech sound slurred or rushed.`,
      });
    }
  }

  // Visual content inside matched segments.
  const pairDiffs: { i: number; j: number; cells: number[]; mean: number }[] = [];
  for (const segment of raw) {
    for (const pair of segment.pairs) {
      const a = suspect.frames[pair.i];
      const b = original.frames[pair.j];
      if (!a || !b || !s[pair.i] || !o[pair.j]) continue;
      const cells = cellDifferences(a, b);
      pairDiffs.push({
        i: pair.i,
        j: pair.j,
        cells,
        mean: cells.reduce((sum, value) => sum + value, 0) / cells.length,
      });
    }
  }

  const baseline = median(pairDiffs.map((pair) => pair.mean));
  if (baseline > 0.45 && pairDiffs.length >= minReportSamples * 2) {
    findings.push({
      kind: "frame_wide_change",
      severity: "low",
      suspect: null,
      original: null,
      description:
        "Matched footage differs from the original across the whole frame throughout. This is consistent with a crop, resize, colour grade, or filter applied to the entire video, rather than a local edit.",
    });
  }

  const cellThreshold = Math.max(0.6, baseline * 2.5);
  const altered = pairDiffs.filter((pair) => Math.max(...pair.cells) > cellThreshold);
  for (const [from, to] of runsOf(altered.map((pair) => pair.i))) {
    const inRun = altered.filter((pair) => pair.i >= from && pair.i <= to);
    if (inRun.length < minReportSamples) continue;
    const regionCells = new Set<number>();
    for (const pair of inRun) {
      pair.cells.forEach((value, cell) => {
        if (value > cellThreshold) regionCells.add(cell);
      });
    }
    const regions = [...new Set([...regionCells].map(regionName))];
    const js = inRun.map((pair) => pair.j);
    findings.push({
      kind: "visual_change",
      severity: "medium",
      suspect: range(from, to),
      original: range(Math.min(...js), Math.max(...js)),
      regions,
      description: `At ${formatRange(range(from, to))} the copy matches the original's timing but the picture differs in the ${regions.join(", ")} of the frame. This is where to look for an added caption, logo, or overlay, or an altered face or object.`,
    });
  }

  // Audio inside matched segments.
  const sa = suspectPrint.audio?.spectra;
  const oa = originalPrint.audio?.spectra;
  const sl = suspectPrint.audio?.levels;
  const ol = originalPrint.audio?.levels;

  if (!sa && oa && ol?.some((level) => level > silenceDb)) {
    findings.push({
      kind: "audio_muted",
      severity: "high",
      suspect: null,
      original: null,
      description: "The original has sound but the copy has no audio track at all.",
    });
  } else if (sa && !oa && sl?.some((level) => level > silenceDb)) {
    findings.push({
      kind: "audio_added",
      severity: "high",
      suspect: null,
      original: null,
      description: "The copy has sound but the original has no audio track. The copy's audio came from somewhere else.",
    });
  } else if (sa && oa && sl && ol) {
    type AudioDifference = { i: number; j: number; kind: "audio_changed" | "audio_muted" | "audio_added" };
    const differences: AudioDifference[] = [];
    let compared = 0;

    for (const segment of raw) {
      // Frame-level matches wander by a sample or two on slow-moving footage,
      // so audio follows the local median offset rather than each frame's own
      // match. A local median still tracks slowed or sped-up passages.
      const offsets = segment.pairs.map((pair) => pair.j - pair.i);

      for (const [k, pair] of segment.pairs.entries()) {
        const j = pair.i + median(offsets.slice(Math.max(0, k - 4), k + 5));
        if (j < 0 || j >= ol.length) continue;
        const suspectSilent = (sl[pair.i] ?? -120) < silenceDb;
        const originalSilent = (ol[j] ?? -120) < silenceDb;
        if (suspectSilent && originalSilent) continue;
        compared += 1;
        if (suspectSilent) differences.push({ i: pair.i, j, kind: "audio_muted" });
        else if (originalSilent) differences.push({ i: pair.i, j, kind: "audio_added" });
        else {
          // Allow the copy's audio to sit up to one window either side, so a
          // small container-level offset is not reported as a change.
          const similarity = Math.max(
            ...[j - 1, j, j + 1].map((k) => spectralSimilarity(sa[pair.i], oa[k] ?? null) ?? -1),
          );
          if (similarity < audioSimilarityThreshold) {
            differences.push({ i: pair.i, j, kind: "audio_changed" });
          }
        }
      }
    }

    if (compared >= minReportSamples * 2 && differences.length / compared > 0.8) {
      findings.push({
        kind: "audio_changed",
        severity: "high",
        suspect: null,
        original: null,
        description:
          "The copy's audio differs from the original across almost all matched footage. The soundtrack appears to have been replaced, voiced over, or shifted out of sync with the picture.",
      });
    } else {
      // Replaced audio often has a quiet moment or two in it, so differences
      // up to a second apart are one change, labelled by what most of it is.
      for (const [from, to] of runsOf(differences.map((difference) => difference.i), 2)) {
        if (to - from + 1 < minReportSamples) continue;
        const inRun = differences.filter((difference) => difference.i >= from && difference.i <= to);
        const tally = new Map<AudioDifference["kind"], number>();
        for (const difference of inRun) tally.set(difference.kind, (tally.get(difference.kind) ?? 0) + 1);
        const kind = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
        const js = inRun.map((difference) => difference.j);
        const where = formatRange(range(from, to));
        findings.push({
          kind,
          severity: "high",
          suspect: range(from, to),
          original: range(Math.min(...js), Math.max(...js)),
          description:
            kind === "audio_muted"
              ? `The copy is silent at ${where} where the original has sound.`
              : kind === "audio_added"
                ? `The copy has sound at ${where} where the original is silent.`
                : `At ${where} the picture matches the original but the audio does not. Speech or sound here may have been replaced, dubbed, or edited.`,
        });
      }
    }
  }

  findings.sort((a, b) => {
    const at = a.suspect?.start ?? a.original?.start ?? -1;
    const bt = b.suspect?.start ?? b.original?.start ?? -1;
    return at - bt;
  });

  const matchedSeconds = suspectMatched.size / sampleRate;
  const contentFindings = findings.filter(
    (finding) => finding.kind !== "trimmed_start" && finding.kind !== "trimmed_end" && finding.kind !== "frame_wide_change",
  );

  let relationship: Relationship;
  let summary: string;

  if (suspectCoverage < 0.3 && matchedSeconds < 10) {
    relationship = "partial_reuse";
    summary = `Only ${Math.round(matchedSeconds)}s of the copy traces to the original. The copy may reuse a short excerpt, or the match may be coincidental; check the matched segments by eye.`;
  } else if (contentFindings.length === 0) {
    relationship = "no_content_changes_detected";
    const trims = findings.filter((finding) => finding.kind === "trimmed_start" || finding.kind === "trimmed_end");
    summary = `The copy traces to the original${trims.length ? " (trimmed at the start or end)" : ""} and no cuts, insertions, visual edits, or audio changes were detected within it. This does not establish that the copy is unaltered; see the limitations.`;
  } else {
    relationship = "modified_copy";
    const counts = new Map<string, number>();
    for (const finding of contentFindings) counts.set(finding.kind, (counts.get(finding.kind) ?? 0) + 1);
    const labels: Record<string, string> = {
      removed_from_middle: "passage removed",
      inserted_footage: "footage inserted",
      reordered: "reordered segment",
      repeated: "repeated segment",
      speed_changed: "speed change",
      visual_change: "visual change",
      audio_changed: "audio change",
      audio_muted: "muted passage",
      audio_added: "added audio",
    };
    const parts = [...counts.entries()].map(
      ([kind, count]) => `${count} ${labels[kind] ?? kind}${count > 1 ? "s" : ""}`,
    );
    summary = `${Math.round(suspectCoverage * 100)}% of the copy traces to the original, with differences found: ${parts.join(", ")}. Each is listed with timestamps so a reviewer can check it against both files.`;
  }

  return {
    ...base,
    relationship,
    summary,
    suspect_coverage: Math.round(suspectCoverage * 1000) / 1000,
    original_coverage: Math.round(originalCoverage * 1000) / 1000,
    matched_segments: matchedSegments,
    findings,
  };
}

/**
 * A forensics observation for a video that traced to a registered original,
 * in the same cautious register as the rest of the forensics signals. Null
 * when the trace found nothing worth reporting.
 */
export function relationshipSignal(
  originalTitle: string,
  result: ComparisonResult,
): { category: string; observation: string; weight: "low" | "medium" | "high" } | null {
  const traced = `${Math.round(result.suspect_coverage * 100)}% of this video traces to the registered original "${originalTitle}".`;

  switch (result.relationship) {
    case "identical_file":
      return {
        category: "original_comparison",
        observation: `This file is byte-for-byte identical to the registered original "${originalTitle}".`,
        weight: "low",
      };
    case "no_content_changes_detected":
      return {
        category: "original_comparison",
        observation: `${traced} No cuts, insertions, or picture or audio changes were found against it. See Video comparison for details.`,
        weight: "low",
      };
    case "modified_copy": {
      const kinds = [...new Set(result.findings.map((finding) => finding.kind))];
      return {
        category: "original_comparison",
        observation: `${traced} Differences from it were found (${kinds.join(", ").replace(/_/g, " ")}). See Video comparison for timestamps.`,
        weight: result.findings.some((finding) => finding.severity === "high") ? "high" : "medium",
      };
    }
    case "partial_reuse":
      return {
        category: "original_comparison",
        observation: `A short stretch of this video may come from the registered original "${originalTitle}". See Video comparison to check it by eye.`,
        weight: "medium",
      };
    default:
      return null;
  }
}
