/**
 * The water button's physics (WaterButton in the app): springs as stiffness and damping, so the feel is tuned here,
 * once, and tested. Reference: a web water-ripple button (MIT, see reference/water-ripple-button), rebuilt natively.
 */

export interface SpringConfig { stiffness: number; damping: number; mass: number }

const s = (stiffness: number, damping: number): SpringConfig => ({ stiffness, damping, mass: 1 });

/** Damping ratio: below 1 it overshoots and wobbles; 1 settles with no bounce. */
export function dampingRatio(c: SpringConfig): number {
  return c.damping / (2 * Math.sqrt(c.stiffness * c.mass));
}

/** How long a spring takes to settle within 2% (seconds). */
export function settleSeconds(c: SpringConfig): number {
  const w = Math.sqrt(c.stiffness / c.mass);
  return 4 / (Math.min(1, dampingRatio(c)) * w);
}

/**
 * On press the body sinks quickly with almost no wobble (it is under the finger). On release it springs back past
 * rest and wobbles a few times, like a small water balloon, then settles in about a second.
 */
export const WATER_SPRINGS = {
  press: { depth: s(420, 30), squash: s(520, 26), tilt: s(300, 28), label: s(260, 22) },
  release: { depth: s(260, 13), squash: s(210, 7), tilt: s(230, 10), label: s(130, 9) },
} as const;

/** How the body moves, as amounts: shrink on press, squash (area kept), tilt toward the finger, label drift. */
export const WATER_SHAPE = {
  press: 0.97, // the body shrinks to 97% when pressed
  squash: 0.045, // wider by 4.5% and shorter by the same ratio
  tiltDeg: 5, // the side under the finger sinks by up to 5 degrees
  drift: 2, // the label drifts up to 2 px toward the finger
  ringMs: 950, // one ring group from the touch to gone
  ringReach: 190, // how far the main ring travels in that time (dp): water spreads at its own speed, whatever the button's width
  splashMs: 480, // the soft light at the touch point
  maxGroups: 3, // ring groups at once; a fourth press reuses the oldest
} as const;

/**
 * The safety valve: if animations come back much later than they should, the phone is struggling, so the water is
 * turned off for this session and buttons fall back to the plain press. `lateMs` is how late each finished ring
 * group was, newest last.
 */
export function waterVerdict(lateMs: readonly number[]): 'ok' | 'off' {
  if (lateMs.some((n) => n > 2000)) return 'off';
  const last = lateMs.slice(-2);
  return last.length === 2 && last.every((n) => n > 600) ? 'off' : 'ok';
}

/**
 * The reference engine's colour variables (--ui-water-*) in Nel's palette. Black buttons are deep ink with a lit
 * top-left and a Magic Green glow in the light; green buttons are Magic Green with a lighter lit side and a lime
 * glow. `tone` picks the engine's lighting model (dark background or light).
 */
export const WATER_GL_THEME = {
  ink: {
    tone: 'dark',
    vars: {
      '--ui-water-fill-top': '#2A2A28',
      '--ui-water-fill-bottom': '#111111',
      '--ui-water-text': '#FFFFFF',
      '--ui-water-edge': 'rgb(255 255 255 / 0.10)',
      '--ui-water-rim': 'rgb(255 255 255 / 0.16)',
      '--ui-water-hover': 'rgb(255 255 255 / 0.05)',
      '--ui-water-drop': '0 12px 26px -14px rgb(17 17 17 / 0.55), 0 2px 6px rgb(17 17 17 / 0.16)',
      '--ui-water-highlight': '#FFFFFF',
      '--ui-water-shade': '#000000',
      '--ui-water-glow': '#5ED08C',
    },
  },
  green: {
    tone: 'light',
    vars: {
      '--ui-water-fill-top': '#4FD58A',
      '--ui-water-fill-bottom': '#2DBE6C',
      '--ui-water-text': '#111111',
      '--ui-water-edge': 'rgb(14 61 38 / 0.18)',
      '--ui-water-rim': 'rgb(255 255 255 / 0.7)',
      '--ui-water-hover': 'rgb(255 255 255 / 0.15)',
      '--ui-water-drop': '0 12px 26px -14px rgb(20 117 64 / 0.5), 0 1px 2px rgb(14 61 38 / 0.16)',
      '--ui-water-highlight': '#FFFFFF',
      '--ui-water-shade': '#0E3D26',
      '--ui-water-glow': '#D6F36B',
    },
  },
} as const satisfies Record<string, { tone: 'dark' | 'light'; vars: Record<string, string> }>;

/** How long a water button waits for its GL surface before staying on the native press (ms). */
export const WATER_GL_READY_MS = 2500;
/** GL water surfaces alive at once: each is a small webview, so only the main actions on screen get one. */
export const WATER_GL_MAX = 3;
