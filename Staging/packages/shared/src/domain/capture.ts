/**
 * Camera checks that run on the phone in under a second (PRD 5.1, 13.2, 16.3).
 * They only guide the person ("too dark, move to a window"); the server re-checks every snap and decides.
 * Everything here works on tiny RGBA frames (about 48 px wide), so it is cheap on low-end phones.
 */
import { getPlant, type PlantId } from './plants.ts';
import type { Stage } from '../services/types.ts';

/** Hold the shutter this long: one still plus a short clip (PRD 5.1). */
export const HOLD_MS = 3000;
/** Frames taken while holding: start, middle, end. Their differences are the motion check. */
export const FRAME_TIMES_MS = [0, 1500, 3000] as const;
/** Width the frames are shrunk to before checking. Lite mode uses fewer pixels (PRD 16.3, low-end phones). */
export const SAMPLE_WIDTH = { normal: 48, lite: 32 } as const;
/** A capture session is valid this long after the camera opens (PRD 13.2 session token). */
export const SESSION_MINUTES = 10;

export interface Pixels { width: number; height: number; data: ArrayLike<number> } // RGBA, 4 bytes a pixel

export type CaptureIssue =
  | 'too_dark' | 'blurry' | 'no_plant' // worth a retake: shown before anything is sent
  | 'backlit' | 'glare' | 'no_motion' | 'clip_failed' | 'checks_skipped'; // advice only, the snap still goes

export const BLOCKING_ISSUES: readonly CaptureIssue[] = ['too_dark', 'blurry', 'no_plant'];

/** Starting thresholds, tuned in the pilot. */
export const THRESHOLDS = {
  dark: 0.16, // mean brightness below this is too dark
  backlitEdge: 0.62, // bright edges…
  backlitRatio: 0.55, // …and a centre this much darker
  blur: 12, // Laplacian variance (0..255 scale) below this is too blurry to judge
  coverage: 0.05, // share of plant-coloured pixels needed to say "plant found"
  glare: 0.12, // share of blown-out white pixels
  motion: 0.01, // mean brightness change between frames
} as const;

// ── Colour ──────────────────────────────────────────────────────────────────

interface HsvRange { hMin: number; hMax: number; sMin: number; sMax: number; vMin: number }
const RANGES = {
  green: { hMin: 60, hMax: 170, sMin: 0.2, sMax: 1, vMin: 0.16 },
  pale: { hMin: 30, hMax: 75, sMin: 0.06, sMax: 0.45, vMin: 0.55 }, // moong sprouts, onion bulbs
  red: { hMin: 315, hMax: 375, sMin: 0.25, sMax: 1, vMin: 0.18 }, // radish stems, red amaranth (wraps past 360)
} satisfies Record<string, HsvRange>;
export type ColorProfile = keyof typeof RANGES;

/** Plants are not all green (PRD 16.3): each has its own colour profile. */
export function colorProfile(plantId: PlantId): ColorProfile[] {
  switch (plantId) {
    case 'moong': return ['pale', 'green'];
    case 'onion': return ['green', 'pale'];
    case 'radish':
    case 'keerai': return ['green', 'red'];
    default: return ['green'];
  }
}

/** r, g, b in 0..255 → h in 0..360, s and v in 0..1. */
export function toHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const v = max / 255, s = max === 0 ? 0 : d / max;
  if (d === 0) return { h: 0, s, v };
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, v };
}

const inRange = (hsv: { h: number; s: number; v: number }, r: HsvRange) => {
  const h = hsv.h < r.hMin && r.hMax > 360 ? hsv.h + 360 : hsv.h;
  return h >= r.hMin && h <= r.hMax && hsv.s >= r.sMin && hsv.s <= r.sMax && hsv.v >= r.vMin;
};

// ── One frame ───────────────────────────────────────────────────────────────

export interface FrameStats {
  brightness: number; // 0..1
  backlit: boolean;
  sharpness: number; // Laplacian variance, 0..255 scale
  coverage: number; // 0..1, plant-coloured share
  glare: number; // 0..1, blown-out share
}

const lumaAt = (d: ArrayLike<number>, i: number) => 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0);

export function lumaGrid(px: Pixels): Float64Array {
  const n = px.width * px.height, out = new Float64Array(n);
  for (let p = 0; p < n; p++) out[p] = lumaAt(px.data, p * 4);
  return out;
}

export function analyzeFrame(px: Pixels, profile: readonly ColorProfile[] = ['green']): FrameStats {
  const { width: w, height: h } = px;
  const n = w * h;
  if (n === 0 || px.data.length < n * 4) return { brightness: 0, backlit: false, sharpness: 0, coverage: 0, glare: 0 };
  const y = lumaGrid(px);
  let sum = 0, centre = 0, centreN = 0, edge = 0, edgeN = 0, plant = 0, blown = 0;
  const ranges = profile.map((p) => RANGES[p]);
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const p = row * w + col, i = p * 4, l = y[p] ?? 0;
      sum += l;
      const inner = col >= w / 4 && col < (3 * w) / 4 && row >= h / 4 && row < (3 * h) / 4;
      if (inner) { centre += l; centreN++; } else { edge += l; edgeN++; }
      const hsv = toHsv(px.data[i] ?? 0, px.data[i + 1] ?? 0, px.data[i + 2] ?? 0);
      if (ranges.some((r) => inRange(hsv, r))) plant++;
      if (hsv.v > 0.97 && hsv.s < 0.08) blown++;
    }
  }
  const brightness = sum / n / 255;
  const c = centreN ? centre / centreN / 255 : brightness, e = edgeN ? edge / edgeN / 255 : brightness;
  return {
    brightness,
    backlit: e >= THRESHOLDS.backlitEdge && c < e * THRESHOLDS.backlitRatio,
    sharpness: laplacianVariance(y, w, h),
    coverage: plant / n,
    glare: blown / n,
  };
}

/** Variance of the 4-neighbour Laplacian: low means few edges, so the frame is blurred or blank. */
export function laplacianVariance(y: ArrayLike<number>, w: number, h: number): number {
  if (w < 3 || h < 3) return 0;
  let s = 0, s2 = 0, k = 0;
  for (let row = 1; row < h - 1; row++) {
    for (let col = 1; col < w - 1; col++) {
      const p = row * w + col;
      const lap = 4 * (y[p] ?? 0) - (y[p - 1] ?? 0) - (y[p + 1] ?? 0) - (y[p - w] ?? 0) - (y[p + w] ?? 0);
      s += lap; s2 += lap * lap; k++;
    }
  }
  const mean = s / k;
  return s2 / k - mean * mean;
}

// ── Between frames ──────────────────────────────────────────────────────────

/** Nearest-neighbour shrink of a brightness grid, so frames of different sizes can be compared. */
function resample(px: Pixels, size: number): Float64Array {
  const y = lumaGrid(px), out = new Float64Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const sr = Math.min(px.height - 1, Math.floor(((r + 0.5) * px.height) / size));
      const sc = Math.min(px.width - 1, Math.floor(((c + 0.5) * px.width) / size));
      out[r * size + c] = (y[sr * px.width + sc] ?? 0) / 255;
    }
  }
  return out;
}

/** Mean brightness change between two frames (0..1). Real leaves, mist or a hand make it move (PRD 13.2). */
export function motionBetween(a: Pixels, b: Pixels): number {
  const A = resample(a, 16), B = resample(b, 16);
  let d = 0;
  for (let i = 0; i < A.length; i++) d += Math.abs((A[i] ?? 0) - (B[i] ?? 0));
  return d / A.length;
}

/**
 * How well today's frame lines up with yesterday's (0..1), from the correlation of their brightness layouts.
 * The server does the real anchor match with feature points; this only drives the on-screen hint.
 */
export function alignmentScore(ghost: Pixels, frame: Pixels): number {
  const A = resample(ghost, 16), B = resample(frame, 16);
  const n = A.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += A[i] ?? 0; mb += B[i] ?? 0; }
  ma /= n; mb /= n;
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) {
    const x = (A[i] ?? 0) - ma, y = (B[i] ?? 0) - mb;
    cov += x * y; va += x * x; vb += y * y;
  }
  if (va === 0 || vb === 0) return va === vb ? 1 : 0.5;
  const r = cov / Math.sqrt(va * vb);
  return Math.max(0, Math.min(1, (r + 1) / 2));
}

// ── The whole capture ───────────────────────────────────────────────────────

export interface CaptureInput {
  frames: ReadonlyArray<Pixels | null>; // start, middle, end; null where a frame could not be read
  plantId: PlantId;
  day: number; // Day N of the cycle
  firstSnap: boolean; // the Day-1 anchor (or the first snap of a mid-cycle join)
  ghost?: Pixels | null; // yesterday's snap, when the phone has it
  clipOk: boolean;
}

export interface CaptureAssessment {
  light: 'ok' | 'low' | 'backlit' | 'unknown';
  sharp: boolean | null;
  plantFound: boolean | null;
  relaxed: boolean; // plant detection relaxed on Days 1 and 2 (seeds not up yet)
  motion: boolean | null;
  glare: boolean;
  anchorScore: number;
  issues: CaptureIssue[]; // most important first
  retake: boolean; // at least one blocking issue
}

/** Seeds that have not sprouted are normal: plant detection waits until the plant can be seen (PRD 16.3). */
export function relaxedDetection(day: number): boolean {
  return day <= 2;
}

/** Anchor score sent when the phone could not compare with yesterday. The server makes the real check. */
export const UNKNOWN_ANCHOR = 0.75;

export function assessCapture(input: CaptureInput): CaptureAssessment {
  const profile = colorProfile(input.plantId);
  const frames = input.frames.filter((f): f is Pixels => f !== null && f.width > 0 && f.height > 0);
  const relaxed = relaxedDetection(input.day);
  const issues: CaptureIssue[] = [];
  const last = frames[frames.length - 1];
  if (!last) {
    if (!input.clipOk) issues.push('clip_failed');
    issues.push('checks_skipped');
    return { light: 'unknown', sharp: null, plantFound: null, relaxed, motion: null, glare: false, anchorScore: input.firstSnap ? 1 : UNKNOWN_ANCHOR, issues, retake: false };
  }
  const st = analyzeFrame(last, profile);
  const light: CaptureAssessment['light'] = st.brightness < THRESHOLDS.dark ? 'low' : st.backlit ? 'backlit' : 'ok';
  const sharp = light === 'low' ? null : st.sharpness >= THRESHOLDS.blur;
  const plantFound = light === 'low' ? null : st.coverage >= THRESHOLDS.coverage;
  let motion: boolean | null = null;
  if (frames.length >= 2) {
    let most = 0;
    for (let i = 1; i < frames.length; i++) most = Math.max(most, motionBetween(frames[i - 1] as Pixels, frames[i] as Pixels));
    motion = most >= THRESHOLDS.motion;
  }
  const glare = st.glare >= THRESHOLDS.glare;
  const anchorScore = input.firstSnap ? 1 : input.ghost ? alignmentScore(input.ghost, last) : UNKNOWN_ANCHOR;

  if (light === 'low') issues.push('too_dark');
  if (sharp === false) issues.push('blurry');
  if (plantFound === false && !relaxed) issues.push('no_plant');
  if (light === 'backlit') issues.push('backlit');
  if (glare) issues.push('glare');
  if (!input.clipOk) issues.push('clip_failed');
  else if (motion === false) issues.push('no_motion');
  if (frames.length < input.frames.length && input.clipOk) issues.push('checks_skipped');
  return { light, sharp, plantFound, relaxed, motion, glare, anchorScore, issues, retake: issues.some((i) => BLOCKING_ISSUES.includes(i)) };
}

// ── Stage tap (PRD 5.1, 7.1) ────────────────────────────────────────────────

/** The one optional tap after a check-in. Ground truth for predictions; never needed for the snap to count. */
export const STAGE_TAPS: readonly Stage[] = ['sprouted', 'first_leaves', 'ready'];

/** What the plant is probably at today, from its cycle length. Used to suggest a chip, never to set it. */
export function expectedStage(plantId: PlantId, day: number): Stage {
  const { min, max } = getPlant(plantId).cycle;
  if (day >= min) return 'ready';
  if (day >= Math.max(3, Math.round(max * 0.4))) return 'first_leaves';
  if (day >= 2) return 'sprouted';
  return 'sown';
}

/**
 * The tap shows once the server has the snap; it can be changed later the same day (PRD 16.5).
 * A queued (offline) snap carries its stage with the queue instead.
 */
export function canTapStage(outcome: 'pass' | 'soft_pass' | 'review' | 'rejected' | 'queued'): boolean {
  return outcome === 'pass' || outcome === 'soft_pass' || outcome === 'review';
}

// ── Bytes ───────────────────────────────────────────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = (() => {
  const t = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64.length; i++) t[B64.charCodeAt(i)] = i;
  t['-'.charCodeAt(0)] = 62; // URL-safe alphabet too
  t['_'.charCodeAt(0)] = 63;
  return t;
})();

/** Base64 (with or without a data: prefix) to bytes. Hermes has no Buffer, so this lives here. */
export function base64ToBytes(input: string): Uint8Array {
  const comma = input.startsWith('data:') ? input.indexOf(',') : -1;
  const s = (comma >= 0 ? input.slice(comma + 1) : input).replace(/[\s=]/g, '');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0, buf = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = B64_INDEX[s.charCodeAt(i)] ?? -1;
    if (v < 0) throw new Error('Not base64');
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (buf >> bits) & 0xff; }
  }
  return out.subarray(0, o);
}
