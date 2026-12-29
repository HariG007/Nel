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

// ── The streak story (what the splash says after a snap) ────────────────────────────────────────────────────────

/**
 * How a counted snap moved the grower's streak:
 * - start: the very first streak day.
 * - grow: yesterday counted (or was protected), so the streak went up by one.
 * - saved: one or more missed days were covered by freezes, so the streak went up anyway.
 * - restart: a missed day with no freeze ended the streak; today is Day 1 again (`lost` days ended).
 * - back: the days since the last snap were all protected (a pause, a weather pause, the rest after a harvest).
 * - again: another plant today; the streak already moved today.
 */
export type StreakStory =
  | { kind: 'start' }
  | { kind: 'grow' }
  | { kind: 'saved'; frozen: string[] }
  | { kind: 'restart'; lost: number; endedOn: string | null; comeback: boolean }
  | { kind: 'back'; days: number }
  | { kind: 'again' };

export function streakStory(x: {
  first: boolean;
  events: ReadonlyArray<{ type: 'freeze_used'; day: string } | { type: 'reset'; day: string; lost: number }>;
  previousCheckIn: string | null;
  today: string;
  current: number;
  longestBefore: number;
  protectedSince: number;
  comeback: boolean;
}): StreakStory {
  if (!x.first) return { kind: 'again' };
  const reset = [...x.events].reverse().find((e): e is { type: 'reset'; day: string; lost: number } => e.type === 'reset');
  if (reset) return { kind: 'restart', lost: reset.lost, endedOn: reset.day, comeback: x.comeback };
  const frozen = x.events.filter((e) => e.type === 'freeze_used').map((e) => e.day);
  if (frozen.length) return { kind: 'saved', frozen };
  if (!x.previousCheckIn && x.longestBefore === 0) return { kind: 'start' };
  // The streak was already back to 0 before today (ended earlier, or never got going again).
  if (x.current === 1 && x.longestBefore > 0) return { kind: 'restart', lost: 0, endedOn: null, comeback: x.comeback };
  if (x.current === 1) return { kind: 'start' };
  if (x.protectedSince > 0) return { kind: 'back', days: x.protectedSince };
  return { kind: 'grow' };
}

export type StreakCellState = 'done' | 'frozen' | 'repaired' | 'paused' | 'missed' | 'none';
export interface StreakCell { day: string; state: StreakCellState; today: boolean }

/**
 * The splash's week: the last seven days, today last. A day with a counted snap is done, one a freeze covered is
 * frozen, a protected day is paused, an empty day after the first ever snap is missed, and days before that are
 * none (nothing to show yet).
 */
export function streakCells(x: { today: string; done: ReadonlySet<string>; frozen: ReadonlySet<string>; repaired?: ReadonlySet<string>; paused: ReadonlySet<string>; since: string | null }): StreakCell[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(x.today, i - 6);
    const today = i === 6;
    const state: StreakCellState = x.done.has(day) ? 'done'
      : x.frozen.has(day) ? 'frozen'
      : x.repaired?.has(day) ? 'repaired'
      : x.paused.has(day) ? 'paused'
      : x.since && day >= x.since && !today ? 'missed'
      : 'none';
    return { day, state, today };
  });
}

/** Streak lengths worth a word of their own on the splash. */
export function streakMilestone(n: number): 'week' | 'two_weeks' | 'month' | 'fifty' | 'hundred' | null {
  return n === 7 ? 'week' : n === 14 ? 'two_weeks' : n === 30 ? 'month' : n === 50 ? 'fifty' : n === 100 ? 'hundred' : null;
}

/**
 * Today's splash background: a fixed shuffled order of the themes, one step a day, so the colour changes every day,
 * never repeats on two days running, and every phone shows the same colour on the same day.
 */
export function themeIndexFor(day: string, count: number): number {
  if (count <= 1) return 0;
  const order = Array.from({ length: count }, (_, i) => i);
  const rnd = seeded(20261223);
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  return order[((n % count) + count) % count]!;
}
