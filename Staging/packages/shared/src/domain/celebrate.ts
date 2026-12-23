/**
 * The moment after a counted snap: the streak splash (once a day, the first counted snap) and the confetti. Pure
 * and seeded, so every phone draws the same burst for the same snap and tests can check the physics.
 */
import { addDays } from './time.ts';

/** The day's first counted snap gets the full splash; later plants that day get the confetti only. */
export function splashDue(celebratedOn: string | null, today: string): boolean {
  return celebratedOn !== today;
}

/** The last seven days, oldest first, marked done when they sit inside the current streak (today included). */
export function streakWeek(streak: number, today: string): Array<{ day: string; done: boolean; today: boolean }> {
  const n = Math.max(0, Math.floor(streak));
  return Array.from({ length: 7 }, (_, i) => {
    const back = 6 - i;
    return { day: addDays(today, -back), done: back < n, today: back === 0 };
  });
}

/** Mulberry32: a tiny seeded random source. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable number from a string (the snap's grow and day), to seed the burst. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type ConfettiShape = 'ribbon' | 'dot' | 'leaf';

export interface ConfettiPiece {
  shape: ConfettiShape;
  /** Index into the palette the screen passes in. */
  tone: number;
  w: number;
  h: number;
  /** When it leaves the burst, and when it has faded (fractions of the whole timeline, 0 to 1). */
  start: number;
  end: number;
  /** Positions along its flight, relative to the burst point, at evenly spaced times between start and end. */
  xs: number[];
  ys: number[];
  /** Spin (degrees) and flutter (the face turning: scaleY from 1 to -1 and back) at the same times. */
  spins: number[];
  flips: number[];
}

export interface BurstOptions {
  count: number;
  /** Screen size, so pieces fly to the edges and fall past the bottom. */
  width: number;
  height: number;
  /** The whole timeline in seconds. */
  seconds: number;
  tones: number;
  seed: number;
  samples?: number;
}

/**
 * A burst from one point, as paper confetti really flies: a fast launch mostly upwards, air drag that bleeds the
 * speed off (linear drag, exponential decay), gravity pulling to a slow terminal fall, a sideways flutter that
 * grows as it slows, spin, and the face flipping. Positions are sampled, so the screen only interpolates them on
 * the native thread: no per-frame JavaScript.
 */
export function confettiBurst(o: BurstOptions): ConfettiPiece[] {
  const rnd = seeded(o.seed);
  const n = Math.max(6, o.samples ?? 14);
  const g = 620; // px/s² before drag: with the drag below, paper falls at a slow 200 to 330 px/s
  const out: ConfettiPiece[] = [];
  const reach = Math.max(o.width, 320);
  for (let i = 0; i < o.count; i += 1) {
    const r = rnd();
    const shape: ConfettiShape = r < 0.5 ? 'ribbon' : r < 0.8 ? 'dot' : 'leaf';
    const size = 6 + rnd() * 5;
    const w = shape === 'ribbon' ? size * 0.6 : size;
    const h = shape === 'ribbon' ? size * 1.5 : shape === 'leaf' ? size * 1.25 : size;
    // Mostly up and out: -90° is straight up; spread ±75°, a few heavier pieces flatter.
    const angle = (-90 + (rnd() * 2 - 1) * 75) * (Math.PI / 180);
    const speed = reach * (1.6 + rnd() * 1.1); // px/s: the strongest reach the screen's edges
    const vx0 = Math.cos(angle) * speed;
    const vy0 = Math.sin(angle) * speed;
    const k = 1.9 + rnd() * 0.9; // drag (1/s): ribbons and leaves catch more air
    const kk = shape === 'dot' ? k * 0.85 : k * 1.1;
    const life = 0.62 + rnd() * 0.3; // fraction of the timeline it is in the air
    const start = rnd() * 0.12;
    const end = Math.min(1, start + life);
    const secs = (end - start) * o.seconds;
    const swayA = 10 + rnd() * 22;
    const swayW = 4 + rnd() * 4; // rad/s
    const phase = rnd() * Math.PI * 2;
    const spin = (rnd() < 0.5 ? -1 : 1) * (240 + rnd() * 540); // deg/s
    const flipW = 6 + rnd() * 8;
    const xs: number[] = []; const ys: number[] = []; const spins: number[] = []; const flips: number[] = [];
    for (let s = 0; s < n; s += 1) {
      const t = (secs * s) / (n - 1);
      const decay = (1 - Math.exp(-kk * t)) / kk;
      const term = g / kk;
      const slowing = 1 - Math.exp(-kk * t); // the flutter grows as the launch speed bleeds off
      xs.push(vx0 * decay + swayA * slowing * Math.sin(swayW * t + phase) + 0);
      ys.push(term * t + (vy0 - term) * decay + 0);
      spins.push(spin * t);
      flips.push(Math.cos(flipW * t + phase));
    }
    out.push({ shape, tone: Math.floor(rnd() * o.tones) % o.tones, w, h, start, end, xs, ys, spins, flips });
  }
  return out;
}
