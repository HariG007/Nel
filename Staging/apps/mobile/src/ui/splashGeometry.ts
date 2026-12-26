import { BAR_PATH, INK_PATH, LOGO_BOX } from './logoGeometry';

/*
 * The launch splash's pieces of the logo, derived from the generated logo geometry (never edited by hand there), so a
 * regenerated logo keeps the splash in step. All in the pill's own box (768 x 410).
 */

/**
 * The native launch image's width (app.json, expo-splash-screen `imageWidth`): the splash draws the pill at exactly this.
 * 176 pt (founder, 26 Dec 2026: a little smaller than 220). A test keeps the two equal.
 */
export const SPLASH_PILL_W = 176;
export const SPLASH_PILL_H = (SPLASH_PILL_W * LOGO_BOX.height) / LOGO_BOX.width;

// INK_PATH is "n" then the e's outline and its counter: three closed sub-paths.
const ink = INK_PATH.split(/(?=M)/).map((s) => s.trim()).filter(Boolean);
export const N_PATH = ink[0] ?? INK_PATH;
/** The e with its counter (draw with even-odd). */
export const E_PATH = ink.length > 1 ? ink.slice(1).join(' ') : '';

// BAR_PATH: M x0 y0 H x1 V nTop A … nTipX nTipY A … x1 nBottom V y1 H x0 Z — a rectangle with the leaf's notch.
const n = (BAR_PATH.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
// Each value falls back to today's logo if the path ever changes shape (the splash then still draws a correct l).
const v = (i: number, d: number) => (n.length === 20 ? (n[i] ?? d) : d);
const x0 = v(0, 576), y0 = v(1, 66.5), x1 = v(2, 640.6), nTop = v(3, 133.54), r1 = v(4, 76.2);
const tipX = v(9, 601.83), tipY = v(10, 216.94), r2 = v(11, 133.71), nBottom = v(17, 214.01), y1 = v(18, 338.6);

/** The l's bar as a plain rectangle; the notch is painted back in the pill colour on top of it. */
export const BAR_BOX = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
/**
 * The leaf's notch in the bar's right edge, run a little past the edge (the bar's box clips it), so the green rectangle
 * plus this patch draws exactly the logo's l, and a glint inside the rectangle never shows in the notch.
 */
export const NOTCH_PATH = `M${x1 + 20} ${nTop}H${x1}A${r1} ${r1} 0 0 0 ${tipX} ${tipY}A${r2} ${r2} 0 0 0 ${x1} ${nBottom}H${x1 + 20}Z`;

/** The leaf's stem, where it opens from. */
export const LEAF_STEM = { x: 614.2, y: 203.08 };
/** How far the letters travel up into place, and the baseline window they rise through (just below the e's foot). */
export const RISE = 300;
export const BASELINE = 346;
