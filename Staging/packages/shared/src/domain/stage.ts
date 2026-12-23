/**
 * Geometry for the plant's talking node on the plant page (a dot on a leaf, a line, a speech bubble). Pure and
 * seeded, so a plant says its lines in the same order every time, and so it can be tested without a phone. (The
 * soil bed under the pot is a pre-rendered image: scripts/build-soil.py.)
 */
import { seeded } from './celebrate.ts';

// ── The plant talks ───────────────────────────────────────────────────────────────────────────────────────────

/** A point on an illustration the plant speaks from, as fractions of the art's box (0,0 top left; 1,1 bottom right). */
export interface TalkAnchor { x: number; y: number }

export type TalkSide = 'left' | 'right' | 'top';

/** Points near the art's left or right edge speak sideways; points along the top speak upwards. */
export function talkSide(a: TalkAnchor): TalkSide {
  return a.x < 0.25 ? 'left' : a.x > 0.75 ? 'right' : 'top';
}

/** The callout's bend: out from the leaf at an angle, then a short level run into the bubble. */
export const TALK_ELBOW = { rise: 12, run: 10, margin: 10 } as const;

/** How wide a bubble may grow on its side of the plant (it wraps by words to fit), or across the stage above it. */
export function talkMaxWidth(side: TalkSide, anchorX: number, stageW: number): number {
  const { rise, run, margin } = TALK_ELBOW;
  if (side === 'left') return Math.max(0, anchorX - rise - run - margin);
  if (side === 'right') return Math.max(0, stageW - margin - (anchorX + rise + run));
  return Math.max(0, stageW - 2 * margin);
}

export interface TalkPlace {
  left: number;
  top: number;
  /** The callout line: from the leaf (first point) to the bubble (last point), in one or two short segments. */
  points: Array<{ x: number; y: number }>;
}

/**
 * Where the bubble and its callout go.
 * - Sideways: the line leaves the leaf outwards at about 45°, bends level, and meets the bubble's near edge, which
 *   sits beside the plant at the leaf's height (kept on the stage).
 * - Upwards: a short line straight up to the bubble's lower edge, the bubble pulled towards the leaf's side.
 */
export function talkPlace(o: {
  side: TalkSide; stageW: number; stageH: number; anchorX: number; anchorY: number; bubbleW: number; bubbleH: number;
}): TalkPlace {
  const { rise, run, margin } = TALK_ELBOW;
  const A = { x: o.anchorX, y: o.anchorY };
  if (o.side === 'top') {
    const pull = o.anchorX < o.stageW / 2 ? -1 : 1;
    const maxLeft = Math.max(margin, o.stageW - margin - o.bubbleW);
    const left = Math.min(maxLeft, Math.max(margin, A.x - o.bubbleW / 2 + pull * 16));
    const top = Math.max(margin / 2, A.y - rise - 2 - o.bubbleH);
    const inset = Math.min(16, o.bubbleW / 2);
    const bx = Math.min(left + o.bubbleW - inset, Math.max(left + inset, A.x));
    const by = top + o.bubbleH;
    // Straight up when the bubble is right above; a short bend when it had to move aside.
    const points = Math.abs(bx - A.x) < 1 ? [A, { x: A.x, y: by }] : [A, { x: A.x, y: Math.max(by, A.y - rise) }, { x: bx, y: by }];
    return { left: Math.round(left), top: Math.round(top), points };
  }
  const s = o.side === 'left' ? -1 : 1;
  const top = Math.min(o.stageH - margin / 2 - o.bubbleH, Math.max(margin / 2, A.y - rise - o.bubbleH / 2));
  // The level run meets the bubble near its middle, never outside its rounded ends.
  const y = Math.min(top + o.bubbleH - 9, Math.max(top + 9, A.y - rise));
  const dx = Math.max(8, Math.min(28, Math.abs(A.y - y)));
  const B = { x: A.x + s * dx, y };
  const C = { x: B.x + s * run, y };
  const left = s < 0 ? C.x - o.bubbleW : C.x;
  return { left: Math.round(Math.max(0, Math.min(o.stageW - o.bubbleW, left))), top: Math.round(top), points: [A, B, C] };
}

/** One straight piece of the callout, as the app draws it: from (x, y), this long, at this angle (radians). */
export function talkSegments(points: ReadonlyArray<{ x: number; y: number }>): Array<{ x: number; y: number; length: number; angle: number }> {
  const out: Array<{ x: number; y: number; length: number; angle: number }> = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length >= 0.5) out.push({ x: a.x, y: a.y, length, angle: Math.atan2(b.y - a.y, b.x - a.x) });
  }
  return out;
}

/** The order a plant says its lines in: a shuffle seeded by the plant, so plants side by side say different things. */
export function talkOrder(count: number, seed: number): number[] {
  const order = Array.from({ length: Math.max(0, count) }, (_, i) => i);
  const rnd = seeded(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/**
 * How a line is typed out: letter by letter in scripts written letter by letter, and word by word (keeping the
 * space) in Tamil and Kannada, where letters join into clusters that must not be split.
 */
export function talkUnits(text: string): string[] {
  if (!text) return [];
  if (/[\u0B80-\u0BFF\u0C80-\u0CFF]/.test(text)) {
    const words = text.split(' ');
    return words.map((w, i) => (i < words.length - 1 ? `${w} ` : w)).filter((w) => w.length > 0);
  }
  return Array.from(text);
}

/**
 * The typed units grouped into words, so a bubble that wraps breaks between words, never inside one. Each word
 * keeps its trailing space; `start` is the index of its first unit in talkUnits(text).
 */
export function talkWords(text: string): Array<{ start: number; units: string[] }> {
  const units = talkUnits(text);
  const words: Array<{ start: number; units: string[] }> = [];
  let cur: { start: number; units: string[] } | null = null;
  units.forEach((u, i) => {
    if (!cur) cur = { start: i, units: [] };
    cur.units.push(u);
    if (u.endsWith(' ')) { words.push(cur); cur = null; }
  });
  if (cur) words.push(cur);
  return words;
}

// ── Sand that falls when the plant is shaken ──────────────────────────────────────────────────────────────

export interface SpillBed {
  /** The pot's centre line and its saucer's foot (an ellipse ending at footY), in the soil image's dp. */
  cx: number; footY: number; footRx: number; footRy: number;
  /** The ground's front edge: an ellipse around (cx, groundCy) with these radii. */
  groundCy: number; groundRx: number; groundRy: number;
}

export interface SpillGrain {
  size: number;
  /** Which soil colour (an index into the app's palette). */
  tone: number;
  /** Positions and opacity at each of the shared sample times (see sandSpill's `times`). */
  x: number[];
  y: number[];
  o: number[];
  /** Total turn over the fall, in degrees. */
  spin: number;
}

/**
 * Grains shaken loose from the soil around the saucer when the plant is tapped (founder, 23 Dec 2026): each one
 * hops off the mound with a small kick outwards, falls under gravity, lands on the slope or the ground in front,
 * bounces once or twice (losing most of its speed), slides to a stop and fades. Simulated at 240 Hz, then sampled
 * at `frames` even times over `duration` seconds, so the app only interpolates (on the native thread).
 */
export function sandSpill(bed: SpillBed, seed: number, o: { count?: number; frames?: number; duration?: number } = {}): { times: number[]; grains: SpillGrain[] } {
  const count = o.count ?? 16;
  const frames = Math.max(4, o.frames ?? 24);
  const T = o.duration ?? 1.2;
  const rnd = seeded(seed);
  const G = 900; // dp/s²
  const dt = 1 / 240;
  const times = Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * T);
  const footEdge = (x: number) => {
    const u = Math.max(-1, Math.min(1, (x - bed.cx) / bed.footRx));
    return bed.footY - bed.footRy + bed.footRy * Math.sqrt(1 - u * u);
  };
  const groundFront = (x: number) => {
    const u = Math.max(-1, Math.min(1, (x - bed.cx) / bed.groundRx));
    return bed.groundCy + bed.groundRy * Math.sqrt(1 - u * u);
  };
  const grains: SpillGrain[] = [];
  for (let g = 0; g < count; g++) {
    const side = g % 2 === 0 ? -1 : 1;
    const x0 = bed.cx + side * bed.footRx * (0.35 + rnd() * 0.75);
    let x = x0;
    let y = footEdge(x0) + 0.5 + rnd() * 3.5;
    let vx = side * (40 + rnd() * 85);
    let vy = -(60 + rnd() * 80);
    const delay = rnd() * 0.16;
    // Where it lands follows where it is: the slope for some, the ground just past the rim for most.
    const off = rnd() < 0.3 ? -(4 + rnd() * 6) : rnd() * 3;
    const floorAt = (xx: number) => groundFront(xx) + off;
    let resting = false;
    let restAt = Infinity;
    const xs: number[] = [];
    const ys: number[] = [];
    const os: number[] = [];
    let t = 0;
    let k = 0;
    while (k < frames) {
      const due = times[k]!;
      while (t + dt <= due) {
        t += dt;
        if (t < delay) continue;
        if (!resting) {
          vy += G * dt;
          x += vx * dt;
          y += vy * dt;
          const floor = floorAt(x);
          if (y >= floor) {
            y = floor;
            if (Math.abs(vy) < 45) { vy = 0; resting = true; restAt = t; }
            else { vy = -vy * 0.36; vx *= 0.6; }
          }
        } else if (vx !== 0) {
          const dec = 420 * dt;
          vx = Math.abs(vx) <= dec ? 0 : vx - Math.sign(vx) * dec;
          x += vx * dt;
          y = floorAt(x);
        }
      }
      const shown = t >= delay ? Math.min(1, (t - delay) / 0.05) : 0;
      // Fade once at rest (or towards the end for any still moving).
      const fadeFrom = Math.min(restAt + 0.12, T * 0.72);
      const fade = t <= fadeFrom ? 1 : Math.max(0, 1 - (t - fadeFrom) / Math.max(0.08, T - fadeFrom));
      xs.push(Math.round(x * 10) / 10);
      ys.push(Math.round(y * 10) / 10);
      os.push(Math.round(shown * fade * 100) / 100);
      k++;
    }
    grains.push({ size: Math.round((2 + rnd() * 1.6) * 10) / 10, tone: Math.floor(rnd() * 5), x: xs, y: ys, o: os, spin: Math.round(side * (120 + rnd() * 300)) });
  }
  return { times, grains };
}
