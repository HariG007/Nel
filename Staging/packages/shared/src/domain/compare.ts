/**
 * Day compare slider (PRD 6.5, S17): any two days with a counted snap, Day 1 against today by default, and the
 * days between them for the mini timelapse. Pure, so the screen and the tests agree.
 */
import { REEL_MAX } from './harvest.ts';

/** Day outcomes that come with a counted snap (a photo exists, even if the grower keeps it private). */
const SNAPPED = new Set(['pass', 'soft_pass', 'review']);

/** Days with a counted snap, in order. Missed, frozen, paused and upcoming days have no picture to compare. */
export function snapDays(days: ReadonlyArray<{ day: number; outcome: string }>): number[] {
  return [...new Set(days.filter((d) => SNAPPED.has(d.outcome)).map((d) => d.day))].sort((a, b) => a - b);
}

export interface ComparePair { from: number; to: number }

/** The first snap against the latest one; null until there are two days to compare. */
export function defaultPair(snaps: readonly number[]): ComparePair | null {
  if (snaps.length < 2) return null;
  return { from: snaps[0]!, to: snaps[snaps.length - 1]! };
}

/**
 * Pick one side. The earlier day always stays before the later one: picking an earlier day on or after the later
 * day moves the later day to the next snap (or, at the end, moves the earlier day back), and the other way round.
 * A day without a snap changes nothing.
 */
export function pickPair(snaps: readonly number[], pair: ComparePair, side: 'from' | 'to', day: number): ComparePair {
  if (!snaps.includes(day) || snaps.length < 2) return pair;
  const after = (d: number) => snaps.find((x) => x > d);
  const before = (d: number) => [...snaps].reverse().find((x) => x < d);
  if (side === 'from') {
    if (day < pair.to) return { from: day, to: pair.to };
    const next = after(day);
    return next !== undefined ? { from: day, to: next } : { from: before(day)!, to: day };
  }
  if (day > pair.from) return { from: pair.from, to: day };
  const prev = before(day);
  return prev !== undefined ? { from: prev, to: day } : { from: day, to: after(day)! };
}

/** The snaps from the earlier to the later day for the mini timelapse, at most REEL_MAX, ends always kept. */
export function timelapseDays(snaps: readonly number[], pair: ComparePair, max = REEL_MAX): number[] {
  const range = snaps.filter((d) => d >= pair.from && d <= pair.to);
  if (range.length <= max) return range;
  const out: number[] = [];
  for (let i = 0; i < max; i++) {
    const d = range[Math.round((i * (range.length - 1)) / (max - 1))]!;
    if (out[out.length - 1] !== d) out.push(d);
  }
  return out;
}

/** Where the divider starts: halfway. */
export const COMPARE_START = 0.5;
/** One step of the slider for screen readers and keyboards. */
export const COMPARE_STEP = 0.1;

/** A touch at `x` across a frame `width` wide, as the share of the later day showing (0 to 1). */
export function sliderAt(x: number, width: number): number {
  if (!(width > 0) || !Number.isFinite(x)) return COMPARE_START;
  return Math.min(1, Math.max(0, x / width));
}

/** One step left or right, kept inside 0 to 1 and rounded so steps never drift. */
export function stepSlider(value: number, dir: 1 | -1, step = COMPARE_STEP): number {
  return Math.min(1, Math.max(0, Math.round((value + dir * step) * 100) / 100));
}
