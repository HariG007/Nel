/**
 * Geometry for the plant's stage on the plant page: the soil bed under the pot and the plant's talking node (a dot
 * on a leaf, a line, a speech bubble). Pure and seeded, so a plant draws the same soil and says its lines in the
 * same order every time, and so it can be tested without a phone.
 */
import { seeded } from './celebrate.ts';

// ── Soil ──────────────────────────────────────────────────────────────────────────────────────────────────────

export type SoilTone = 'deep' | 'dark' | 'mid' | 'light' | 'sand' | 'laterite' | 'pebble' | 'perlite';

/**
 * One layer of soil grains, merged into a handful of paths (one per material, one for the shadows, two for the
 * highlights) so hundreds of grains draw as about a dozen shapes: cheap to render on any phone.
 */
export interface SoilLayer {
  /** Each grain's shadow, offset down and to the right (light from the top left). */
  shadow: string;
  fills: Partial<Record<SoilTone, string>>;
  /** Soft highlights on loam and sand. */
  shine: string;
  /** Bright glints on pebbles and perlite. */
  glint: string;
}

export interface SoilBed {
  width: number;
  height: number;
  /** The mound's outline: an uneven ellipse heaped up in the middle. */
  outline: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Behind the pot. */
  back: SoilLayer;
  /** In front of the pot's base, drawn over it, so the pot sits in the soil rather than on a drawing of it. */
  front: SoilLayer;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A smooth closed path through points (Catmull-Rom as cubic Béziers). */
function smoothClosed(pts: ReadonlyArray<readonly [number, number]>): string {
  const n = pts.length;
  const p = (i: number) => pts[(i + n) % n]!;
  let d = `M${round(p(0)[0])} ${round(p(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = p(i - 1);
    const [x1, y1] = p(i);
    const [x2, y2] = p(i + 1);
    const [x3, y3] = p(i + 2);
    d += `C${round(x1 + (x2 - x0) / 6)} ${round(y1 + (y2 - y0) / 6)} ${round(x2 - (x3 - x1) / 6)} ${round(y2 - (y3 - y1) / 6)} ${round(x2)} ${round(y2)}`;
  }
  return `${d}Z`;
}

const ellipsePath = (x: number, y: number, rx: number, ry: number) =>
  `M${round(x - rx)} ${round(y)}A${round(rx)} ${round(ry)} 0 1 0 ${round(x + rx)} ${round(y)}A${round(rx)} ${round(ry)} 0 1 0 ${round(x - rx)} ${round(y)}Z`;

/** Weighted pick of a grain's material: mostly loam, then sand and laterite, a few pebbles and perlite bits. */
function toneFor(u: number): SoilTone {
  if (u < 0.22) return 'dark';
  if (u < 0.5) return 'mid';
  if (u < 0.64) return 'light';
  if (u < 0.77) return 'sand';
  if (u < 0.89) return 'laterite';
  if (u < 0.96) return 'pebble';
  return 'perlite';
}

/** Fine specks between the grains: the soil's own texture. */
function speckTone(u: number): SoilTone {
  return u < 0.16 ? 'deep' : u < 0.36 ? 'dark' : u < 0.62 ? 'light' : u < 0.8 ? 'mid' : u < 0.93 ? 'sand' : 'laterite';
}

function emptyLayer(): SoilLayer {
  return { shadow: '', fills: {}, shine: '', glint: '' };
}

/**
 * The soil bed: a low mound of loose potting soil, `width` by `height`, heaped up in the middle where the pot
 * stands. `grains` loose grains (small at the back, larger at the front, fewer at the rim), a fine texture of
 * `specks`, a few stones, and some grains spilled just past the edge so the rim never reads as a drawn line.
 * Grains in front of `frontY` (the pot's base, in the bed's own units) go to the front layer.
 */
export function soilBed(width: number, height: number, seed: number, o: { grains?: number; specks?: number; frontY?: number; frontHalfWidth?: number } = {}): SoilBed {
  const w = Number.isFinite(width) ? Math.max(40, width) : 40;
  const h = Number.isFinite(height) ? Math.max(16, height) : 16;
  const count = o.grains ?? 150;
  const specks = o.specks ?? 520;
  const rnd = seeded(seed);
  const cx = w / 2;
  const cy = h * 0.6;
  const rx = w * 0.45;
  const ry = h * 0.27;
  const frontY = o.frontY ?? cy + ry * 0.3;
  const frontHalf = o.frontHalfWidth ?? w * 0.26;

  // The mound: the top edge rises towards the middle; the whole rim wanders a little.
  const heap = (a: number) => (Math.sin(a) < 0 ? 1 + 0.85 * Math.exp(-(Math.cos(a) ** 2) / 0.22) : 1);
  const k = 36;
  const phase = rnd() * Math.PI * 2;
  const outlinePts = Array.from({ length: k }, (_, i) => {
    const a = (i / k) * Math.PI * 2;
    const wobble = 1 + 0.03 * Math.sin(3 * a + phase) + 0.02 * Math.sin(8 * a + phase * 2) + (rnd() - 0.5) * 0.025;
    return [cx + Math.cos(a) * rx * wobble, cy + Math.sin(a) * ry * wobble * heap(a)] as const;
  });

  const back = emptyLayer();
  const front = emptyLayer();
  const push = (l: SoilLayer, tone: SoilTone, d: string) => { l.fills[tone] = (l.fills[tone] ?? '') + d; };

  const grain = (gx: number, gy: number, r: number, tone: SoilTone, lit: boolean) => {
    const layer = gy > frontY && Math.abs(gx - cx) < frontHalf ? front : back;
    const sides = 5 + Math.floor(rnd() * 3);
    const turn = rnd() * Math.PI * 2;
    const squash = 0.62 + rnd() * 0.3; // grains lie flat: wider than tall
    const pts = Array.from({ length: sides }, (_, i) => {
      const a = turn + (i / sides) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const rr = r * (0.72 + rnd() * 0.42);
      return [gx + Math.cos(a) * rr, gy + Math.sin(a) * rr * squash] as const;
    });
    if (r > 1) layer.shadow += smoothClosed(pts.map(([x, y]) => [x + r * 0.26, y + r * 0.36] as const));
    push(layer, tone, smoothClosed(pts));
    if (lit && r > 1.15) {
      const hl = ellipsePath(gx - r * 0.26, gy - r * 0.3 * squash, r * 0.42, r * 0.24);
      if (tone === 'pebble' || tone === 'perlite') layer.glint += hl;
      else layer.shine += hl;
    }
  };

  // Where a point at angle a and fraction t of the radius lies on the mound (even spread over the area).
  const onMound = (a: number, t: number) => [cx + Math.cos(a) * rx * t, cy + Math.sin(a) * ry * t * heap(a)] as const;

  for (let i = 0; i < specks; i++) {
    const [x, y] = onMound(rnd() * Math.PI * 2, Math.sqrt(rnd()) * 0.98);
    const r = 0.35 + rnd() * 0.5;
    const layer = y > frontY && Math.abs(x - cx) < frontHalf ? front : back;
    push(layer, speckTone(rnd()), ellipsePath(x, y, r, r * 0.75));
  }
  for (let i = 0; i < count; i++) {
    const t = Math.sqrt(rnd());
    const [gx, gy] = onMound(rnd() * Math.PI * 2, t * 0.96);
    const depth = Math.min(1, Math.max(0, (gy - (cy - ry * 1.9)) / (ry * 2.9))); // 0 at the back, 1 at the front
    const rim = 1 - t * t * 0.45;
    let r = (0.75 + depth * 1.35) * (0.65 + rnd() * 0.7) * rim;
    let tone = toneFor(rnd());
    if (tone === 'pebble') r *= 1.4;
    if (i % 37 === 5) { r = 2.4 + rnd() * 1.2; tone = rnd() < 0.55 ? 'pebble' : 'laterite'; } // a few stones
    grain(gx, gy, Math.max(0.6, r), tone, true);
  }
  for (let i = 0; i < 14; i++) {
    const [gx, gy] = onMound(rnd() * Math.PI * 2, 1.03 + rnd() * 0.07);
    grain(gx, gy, 0.6 + rnd() * 0.7, rnd() < 0.5 ? 'mid' : 'sand', false);
  }
  return { width: w, height: h, outline: smoothClosed(outlinePts), cx: round(cx), cy: round(cy), rx: round(rx), ry: round(ry), back, front };
}

// ── The plant talks ───────────────────────────────────────────────────────────────────────────────────────────

/** A point on an illustration the plant speaks from, as fractions of the art's box (0,0 top left; 1,1 bottom right). */
export interface TalkAnchor { x: number; y: number }

/**
 * Where the bubble and its line go. The bubble sits in the band above the art, pulled towards the anchor's side
 * and kept `margin` inside the stage; the line runs from the anchor to the bubble's lower edge, above the anchor.
 */
export function talkLayout(o: {
  stageW: number; anchorX: number; anchorY: number; bubbleW: number; bubbleH: number; top: number; margin?: number; pull?: number;
}): { left: number; top: number; line: { x: number; y: number; length: number; angle: number } } {
  const margin = o.margin ?? 12;
  const pull = o.pull ?? 22;
  const side = o.anchorX < o.stageW / 2 ? -1 : 1;
  const maxLeft = Math.max(margin, o.stageW - margin - o.bubbleW);
  const left = Math.min(maxLeft, Math.max(margin, o.anchorX - o.bubbleW / 2 + side * pull));
  const inset = Math.min(18, o.bubbleW / 2);
  const bx = Math.min(left + o.bubbleW - inset, Math.max(left + inset, o.anchorX));
  const by = o.top + o.bubbleH;
  const dx = bx - o.anchorX;
  const dy = by - o.anchorY;
  return {
    left: Math.round(left),
    top: o.top,
    line: { x: o.anchorX, y: o.anchorY, length: Math.max(0, Math.round(Math.hypot(dx, dy))), angle: Math.atan2(dy, dx) },
  };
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
