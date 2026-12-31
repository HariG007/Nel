import { CLIMB } from '../../ui/climbGeometry';

/**
 * The vine on the climb steps (founder's pick B1, 1 Jan 2027): it starts at the plinth, climbs the front of each step
 * you have passed, runs along its top with a gentle wave and stops at your feet, with leaves on short stalks, two
 * curling tendrils and a young leaf unfurling at the tip.
 *
 * Pure geometry in the art's own units (dp at scale 1, the same space as climbGeometry.ts): the scene draws it in an
 * SVG whose viewBox is the art, so the shape never depends on the screen. There are only CLIMB.fronts.length shapes
 * (one per step you can stand on); each is built once and kept. Bounded loops, no recursion.
 */

export interface VinePoint { x: number; y: number }
export interface VineLeaf { x: number; y: number; angle: number; size: number }
export interface VineShape {
  /** The stem as one filled outline, thick at the root and thin at the tip. */
  stem: string;
  /** The stem's lit side: a thin line just above its middle. */
  highlight: string;
  /** Every leaf stalk, as one path. */
  stalks: string;
  leaves: VineLeaf[];
  /** Every tendril, as one filled path. */
  tendrils: string;
  /** The young leaf at the tip. */
  bud: VineLeaf;
  /** Where the stem starts and ends, for its gradient. */
  from: VinePoint;
  to: VinePoint;
}

/** A pointed, heart-shaped leaf one unit long, its stalk end at the origin, pointing along +x. */
export const LEAF_PATH = 'M0,0 C-0.05,-0.25 0.20,-0.40 0.48,-0.34 C0.74,-0.28 0.91,-0.11 1,0 C0.91,0.11 0.74,0.28 0.48,0.34 C0.20,0.40 -0.05,0.25 0,0Z';
export const LEAF_VEINS = 'M0.04,0 Q0.5,-0.02 0.93,0 M0.28,-0.01 Q0.40,-0.18 0.52,-0.30 M0.28,0.01 Q0.40,0.18 0.52,0.30 M0.52,-0.01 Q0.64,-0.13 0.74,-0.22 M0.52,0.01 Q0.64,0.13 0.74,0.22';

const STEPS = CLIMB.fronts.length;
const STAND = CLIMB.top + CLIMB.fronts[STEPS - 1]!;
const CORNER = 7;
const WAVE = 1.3;

/** Left edge and front-top edge of step i, in art units. */
export function stepBox(i: number): { x: number; y: number; w: number; cx: number } {
  const k = Math.max(0, Math.min(STEPS - 1, Math.floor(i)));
  const x = CLIMB.overhang + k * CLIMB.stepWidth;
  return { x, y: STAND - CLIMB.fronts[k]!, w: CLIMB.stepWidth, cx: x + CLIMB.stepWidth / 2 };
}

/** Where the steps meet the plinth, in art units. */
export const STAND_Y = STAND;
/** The art's full height: the tallest step, the plinth's front and its floor shadow. */
export const ART_HEIGHT = STAND + CLIMB.plinthFront + CLIMB.plinthShadow;

const f1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** The route: up the front of each step passed, along its top, with rounded corners and a gentle wave. */
function route(you: number): VinePoint[] {
  const tread = (i: number) => stepBox(i).y - CLIMB.top * 0.45;
  const corners: VinePoint[] = [{ x: stepBox(0).x + 4, y: STAND - 1 }, { x: stepBox(0).x + 4, y: tread(0) }];
  for (let i = 1; i <= you; i++) corners.push({ x: stepBox(i).x + 4, y: tread(i - 1) }, { x: stepBox(i).x + 4, y: tread(i) });
  corners.push({ x: stepBox(you).cx - 14, y: tread(you) });
  const out: VinePoint[] = [];
  for (let k = 0; k < corners.length - 1; k++) {
    const a = corners[k]!; const b = corners[k + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.01) continue;
    const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
    const s0 = k > 0 ? Math.min(CORNER, len / 2) : 0;
    const s1 = k < corners.length - 2 ? Math.min(CORNER, len / 2) : 0;
    const n = Math.max(2, Math.min(400, Math.ceil(len / 2)));
    for (let j = 0; j < n; j++) { const t = s0 + ((len - s0 - s1) * j) / n; out.push({ x: a.x + ux * t, y: a.y + uy * t }); }
    if (k < corners.length - 2) {
      const c = b; const nb = corners[k + 2]!;
      const l2 = Math.hypot(nb.x - c.x, nb.y - c.y) || 1;
      const vx = (nb.x - c.x) / l2; const vy = (nb.y - c.y) / l2;
      const p0 = { x: c.x - ux * s1, y: c.y - uy * s1 }; const p2 = { x: c.x + vx * Math.min(CORNER, l2 / 2), y: c.y + vy * Math.min(CORNER, l2 / 2) };
      for (let j = 0; j < 6; j++) {
        const t = j / 6; const m = 1 - t;
        out.push({ x: m * m * p0.x + 2 * m * t * c.x + t * t * p2.x, y: m * m * p0.y + 2 * m * t * c.y + t * t * p2.y });
      }
    }
  }
  out.push(corners[corners.length - 1]!);
  // A gentle wave across the route, so it reads as growth, not a drawn line.
  let acc = 0;
  return out.map((p, k) => {
    if (k) acc += Math.hypot(p.x - out[k - 1]!.x, p.y - out[k - 1]!.y);
    const a = out[Math.max(0, k - 1)]!; const b = out[Math.min(out.length - 1, k + 1)]!;
    const dx = b.x - a.x; const dy = b.y - a.y; const nl = Math.hypot(dx, dy) || 1;
    const amp = WAVE * Math.sin(acc / 11);
    return { x: p.x - (dy / nl) * amp, y: p.y + (dx / nl) * amp };
  });
}

function lengths(pts: readonly VinePoint[]): number[] {
  const L = [0];
  for (let k = 1; k < pts.length; k++) L.push(L[k - 1]! + Math.hypot(pts[k]!.x - pts[k - 1]!.x, pts[k]!.y - pts[k - 1]!.y));
  return L;
}

/** A filled outline around a line, its width going from w0 to w1. */
function taper(pts: readonly VinePoint[], w0: number, w1: number): string {
  if (pts.length < 2) return '';
  const L = lengths(pts); const total = L[L.length - 1]! || 1;
  const left: string[] = []; const right: string[] = [];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)]!; const b = pts[Math.min(pts.length - 1, k + 1)]!;
    const dx = b.x - a.x; const dy = b.y - a.y; const n = Math.hypot(dx, dy) || 1;
    const nx = -dy / n; const ny = dx / n; const w = (w0 + (w1 - w0) * (L[k]! / total)) / 2;
    const p = pts[k]!;
    left.push(`${f1(p.x + nx * w)},${f1(p.y + ny * w)}`);
    right.push(`${f1(p.x - nx * w)},${f1(p.y - ny * w)}`);
  }
  return `M${left.join(' L')} L${right.reverse().join(' L')}Z`;
}

/** The point and heading (degrees) a fraction f of the way along. */
function along(pts: readonly VinePoint[], L: readonly number[], f: number): { p: VinePoint; deg: number } {
  const total = L[L.length - 1]!;
  const t = Math.max(0, Math.min(1, f)) * total;
  let lo = 1; let hi = L.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (L[mid]! < t) lo = mid + 1; else hi = mid; }
  const a = pts[lo - 1]!; const b = pts[lo]!;
  const u = (t - L[lo - 1]!) / Math.max(1e-6, L[lo]! - L[lo - 1]!);
  return { p: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, deg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}

/** A tendril: a spiral that winds in and thins as it goes. */
function tendril(x: number, y: number, r: number, turns: number, dir: 1 | -1, w0: number): string {
  const pts: VinePoint[] = [];
  for (let k = 0; k < 48; k++) {
    const t = k / 47; const a = t * turns * 2 * Math.PI; const rr = r * (1 - 0.82 * t);
    pts.push({ x: x + dir * rr * Math.cos(a) - dir * r, y: y - rr * Math.sin(a) });
  }
  return taper(pts, w0, 0.35);
}

const cache = new Map<number, VineShape>();

/** The vine for standing on step `you` (0 is the lowest drawn step). */
export function vineShape(you: number): VineShape {
  const k = Math.max(0, Math.min(STEPS - 1, Number.isFinite(you) ? Math.floor(you) : 0));
  const hit = cache.get(k);
  if (hit) return hit;
  const pts = route(k);
  const L = lengths(pts); const total = L[L.length - 1]!;
  // One leaf about every 45 units, alternating sides, smaller toward the tip.
  const count = Math.max(2, Math.min(8, Math.round(total / 45)));
  const leaves: VineLeaf[] = []; const stalks: string[] = [];
  for (let i = 0; i < count; i++) {
    const f = 0.07 + (0.78 * i) / Math.max(1, count - 1);
    const side = i % 2 === 0 ? 1 : -1;
    const { p, deg } = along(pts, L, f);
    const angle = deg - side * 52;
    const rad = (angle * Math.PI) / 180;
    const bx = p.x + 3.2 * Math.cos(rad); const by = p.y + 3.2 * Math.sin(rad);
    stalks.push(`M${f1(p.x)},${f1(p.y)} Q${f1((p.x + bx) / 2 + side * 0.6)},${f1((p.y + by) / 2 - 0.6)} ${f1(bx)},${f1(by)}`);
    leaves.push({ x: bx, y: by, angle, size: 21 - (10 * i) / Math.max(1, count - 1) });
  }
  const curls: string[] = [];
  if (total > 150) {
    for (const [f, dir, r] of [[0.29, -1, 4.6], [0.61, 1, 4.2]] as const) {
      const { p } = along(pts, L, f);
      curls.push(tendril(p.x, p.y - 1, r, 1.8, dir, 1.1));
    }
  }
  const tip = pts[pts.length - 1]!;
  curls.push(tendril(tip.x + 7, tip.y - 3, 5, 1.9, 1, 1.3));
  const shape: VineShape = {
    stem: taper(pts, 3.6, 1.3),
    highlight: `M${pts.map((p) => `${f1(p.x - 0.4)},${f1(p.y - 0.7)}`).join(' L')}`,
    stalks: stalks.join(' '),
    leaves,
    tendrils: curls.join(' '),
    bud: { x: tip.x - 1, y: tip.y - 1, angle: -58, size: 9 },
    from: pts[0]!,
    to: tip,
  };
  cache.set(k, shape);
  return shape;
}
