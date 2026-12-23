/**
 * Smooth ("continuous") corners, as iOS draws its cards and Figma draws "corner smoothing".
 *
 * A plain rounded corner is a quarter circle glued to straight edges: the curvature jumps from 0 to 1/r where they
 * meet, and the eye reads that jump as a hard shoulder. A smooth corner keeps the same radius at its middle but
 * shortens the arc and eases into it with two cubic curves on each side, so the curvature rises gradually. The shape
 * stays inside the plain rounded rectangle of the same radius, so a view clipped to that radius never cuts it.
 *
 * iOS draws this natively (`borderCurve: 'continuous'`); Android and the web draw this path behind the card.
 * Pure: no React, no platform.
 */

/** How far the curve reaches along each edge, as a share of the radius: 0.6 is the iOS look. */
export const CORNER_SMOOTHING = 0.6;

type Corner = { a: number; b: number; c: number; d: number; p: number; arc: number; r: number };

const rad = (deg: number) => (deg * Math.PI) / 180;

function corner(radius: number, smoothing: number, budget: number): Corner {
  const r = Math.max(0, Math.min(radius, budget));
  if (r === 0) return { a: 0, b: 0, c: 0, d: 0, p: 0, arc: 0, r: 0 };
  // Small boxes cannot fit the whole easing: give up smoothing before the radius.
  const s = Math.max(0, Math.min(smoothing, budget / r - 1));
  const p = Math.min((1 + s) * r, budget);
  const arcMeasure = 90 * (1 - s);
  const arc = Math.sin(rad(arcMeasure / 2)) * r * Math.SQRT2;
  const alpha = (90 - arcMeasure) / 2;
  const p3p4 = r * Math.tan(rad(alpha / 2));
  const beta = 45 * s;
  const c = p3p4 * Math.cos(rad(beta));
  const d = c * Math.tan(rad(beta));
  const b = (p - arc - c - d) / 3;
  return { a: 2 * b, b, c, d, p, arc, r };
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

/**
 * The SVG path of a w×h box with smooth corners of `radius`, drawn `inset` in from every edge (half a stroke's width,
 * so a border lies wholly inside the box). Empty for a box too small to draw.
 */
export function squirclePath(w: number, h: number, radius: number, { smoothing = CORNER_SMOOTHING, inset = 0 } = {}): string {
  const W = w - 2 * inset;
  const H = h - 2 * inset;
  if (!(W > 0 && H > 0)) return '';
  const k = corner(radius - inset, smoothing, Math.min(W, H) / 2);
  const { a, b, c, d, p, arc, r } = k;
  const o = inset;
  if (r === 0) return `M${n(o)} ${n(o)}H${n(o + W)}V${n(o + H)}H${n(o)}Z`;
  const R = `${n(r)} ${n(r)} 0 0 1`;
  return [
    `M${n(o + W - p)} ${n(o)}`,
    `c${n(a)} 0 ${n(a + b)} 0 ${n(a + b + c)} ${n(d)}`,
    `a${R} ${n(arc)} ${n(arc)}`,
    `c${n(d)} ${n(c)} ${n(d)} ${n(b + c)} ${n(d)} ${n(a + b + c)}`,
    `L${n(o + W)} ${n(o + H - p)}`,
    `c0 ${n(a)} 0 ${n(a + b)} ${n(-d)} ${n(a + b + c)}`,
    `a${R} ${n(-arc)} ${n(arc)}`,
    `c${n(-c)} ${n(d)} ${n(-(b + c))} ${n(d)} ${n(-(a + b + c))} ${n(d)}`,
    `L${n(o + p)} ${n(o + H)}`,
    `c${n(-a)} 0 ${n(-(a + b))} 0 ${n(-(a + b + c))} ${n(-d)}`,
    `a${R} ${n(-arc)} ${n(-arc)}`,
    `c${n(-d)} ${n(-c)} ${n(-d)} ${n(-(b + c))} ${n(-d)} ${n(-(a + b + c))}`,
    `L${n(o)} ${n(o + p)}`,
    `c0 ${n(-a)} 0 ${n(-(a + b))} ${n(d)} ${n(-(a + b + c))}`,
    `a${R} ${n(arc)} ${n(-arc)}`,
    `c${n(c)} ${n(-d)} ${n(b + c)} ${n(-d)} ${n(a + b + c)} ${n(-d)}`,
    'Z',
  ].join('');
}

/** How far each corner's curve reaches along the edges (for tests and layout checks). */
export function squircleReach(w: number, h: number, radius: number, smoothing = CORNER_SMOOTHING): number {
  return corner(radius, smoothing, Math.min(w, h) / 2).p;
}
