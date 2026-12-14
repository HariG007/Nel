/** WCAG 2.x relative luminance and contrast ratio for #RRGGBB colours. */

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || !m[1]) throw new Error(`Not a #RRGGBB colour: ${hex}`);
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** The flat colour an `rgba(r,g,b,a)` layer makes over an opaque #RRGGBB colour. */
export function blendOver(rgba: string, under: string): string {
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(rgba);
  const u = /^#([0-9a-f]{6})$/i.exec(under);
  if (!m || !u || !u[1]) throw new Error(`Cannot blend ${rgba} over ${under}`);
  const a = Number(m[4]);
  const n = parseInt(u[1], 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = [1, 2, 3].map((i, k) => Math.round(Number(m[i]) * a + (base[k] ?? 0) * (1 - a)));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
