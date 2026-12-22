/**
 * Splash (PRD 8.4, 8.5; S41–S42): a 30-second game of catching water drops for a thirsty seedling, once a day for a
 * bonus. Pure rules shared by the app and the server.
 *
 * Fair by construction: the server picks the round's seed, both sides build the same drop schedule from it, and
 * the app reports only which drops it caught. The server scores those against the schedule (each drop once, only
 * drops that exist), so a score cannot be typed in. Rewards are XP and credits only, capped, once per IST day.
 */

import { daysBetween, type DayKey } from './time.ts';

export const SPLASH_SECONDS = 30;
export const SPLASH_MS = SPLASH_SECONDS * 1000;

export interface SplashDrop {
  id: number;
  /** When it starts to fall, ms after the round starts. */
  at: number;
  /** Where it falls, 0 (left) to 1 (right) of the play area. */
  x: number;
  /** How long it takes to fall the whole height, ms. Later drops fall faster. */
  fall: number;
  /** A golden drop is worth 3. */
  golden: boolean;
}

/** A small, stable random generator from a string (mulberry32 over an FNV hash). */
function rng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The round's drops, from its seed. Gentle at first (a drop every 0.9 s, 2.6 s to fall), quicker by the end
 * (every 0.45 s, 1.7 s); consecutive drops are never on top of each other; every drop lands before time is up.
 */
export function splashSchedule(seed: string): SplashDrop[] {
  const r = rng(seed);
  const out: SplashDrop[] = [];
  let at = 600;
  let lastX = 0.5;
  for (let id = 0; ; id++) {
    const k = at / SPLASH_MS;
    const fall = Math.round(2600 - 900 * k);
    if (at + fall > SPLASH_MS) break;
    let x = 0.1 + r() * 0.8;
    if (Math.abs(x - lastX) < 0.14) x = x > 0.5 ? x - 0.22 : x + 0.22;
    lastX = x;
    out.push({ id, at, x: Math.round(x * 1000) / 1000, fall, golden: id > 4 && r() < 0.09 });
    at += Math.round(900 - 450 * k + (r() - 0.5) * 160);
  }
  return out;
}

export interface SplashScore { score: number; drops: number; golden: number; valid: boolean }

/** Scores the caught drop ids against the schedule: each drop once, only drops that exist. */
export function splashScore(schedule: readonly SplashDrop[], caught: readonly number[]): SplashScore {
  const byId = new Map(schedule.map((d) => [d.id, d]));
  const seen = new Set<number>();
  let drops = 0, golden = 0, valid = true;
  for (const id of caught) {
    const d = byId.get(id);
    if (!d || seen.has(id)) { valid = false; continue; }
    seen.add(id);
    if (d.golden) golden++; else drops++;
  }
  return { score: drops + golden * 3, drops, golden, valid };
}

/** The most a round can score (every drop caught): the ceiling the server checks against. */
export function splashMax(schedule: readonly SplashDrop[]): number {
  return schedule.reduce((s, d) => s + (d.golden ? 3 : 1), 0);
}

/** The daily bonus: 1 XP a point up to 25, and 1, 3 or 5 credits at 5, 15 and 30 points. */
export const SPLASH_XP_MAX = 25;
export const SPLASH_CREDIT_STEPS: ReadonlyArray<readonly [number, number]> = [[30, 5], [15, 3], [5, 1]];

export function splashReward(score: number): { xp: number; credits: number } {
  const s = Math.max(0, Math.floor(score));
  const step = SPLASH_CREDIT_STEPS.find(([min]) => s >= min);
  return { xp: Math.min(SPLASH_XP_MAX, s), credits: step ? step[1] : 0 };
}

/** The bonus is open once per IST day; later rounds that day are for fun. A round that scores 0 leaves it open. */
export function splashBonusOpen(lastClaimOn: DayKey | null, today: DayKey): boolean {
  return lastClaimOn === null || daysBetween(lastClaimOn, today) >= 1;
}

/**
 * A finished round must have run its 30 seconds (pauses allowed) and come back within 10 minutes of starting;
 * anything else is not counted.
 */
export function splashTimingOk(startedAt: number, finishedAt: number, pausedMs = 0): boolean {
  const ran = finishedAt - startedAt - Math.max(0, pausedMs);
  return ran >= SPLASH_MS - 1500 && finishedAt - startedAt <= 10 * 60_000;
}

/** How grown the seedling is at the end: 0 (a seed) to 4 (a full sprout), by points. */
export const SPLASH_STAGES: readonly number[] = [0, 5, 12, 22, 34];

export function splashStage(score: number): 0 | 1 | 2 | 3 | 4 {
  let s = 0;
  for (let i = 0; i < SPLASH_STAGES.length; i++) if (score >= SPLASH_STAGES[i]!) s = i;
  return s as 0 | 1 | 2 | 3 | 4;
}

/** Games coming in Phase 2 (PRD 8.1–8.3): shown as teasers whose interest is counted. */
export type SoonGame = 'spot' | 'garden' | 'merge';
export const SOON_GAMES: readonly SoonGame[] = ['spot', 'garden', 'merge'];
