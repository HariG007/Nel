/** XP, levels, plant slots and the monthly leaderboard score (PRD 2.4, 10.1, 10.3, 22.8). */

import { isMorningWindow } from './time.ts';
import { LAUNCH_PLANT_IDS, type PlantId } from './plants.ts';

export const XP = {
  checkIn: 50,
  checkInMorning: 100,
  firstSprout: 25,
  harvest: 500,
  inspiration: 50, // a Grow-this-too plant reaches Day 3
  streakBonus: { 5: 50, 7: 100, 10: 150 } as Record<number, number>, // amounts are DRAFT: PRD names the days, not the amounts
  watcherCheer: 2,
  watcherPredictionJoin: 2,
  watcherPredictionCorrect: 10,
  watcherStreakDay: 20,
  rescue: 50,
  tipHelped: 5,
} as const;

/** XP for one counted check-in at server time `at`. */
export function checkInXp(at: Date): number {
  return isMorningWindow(at) ? XP.checkInMorning : XP.checkIn;
}

/** Streak-day bonus, if the new streak length is a bonus day. */
export function streakBonusXp(streakDays: number): number {
  return XP.streakBonus[streakDays] ?? 0;
}

export interface Level { n: number; name: string; minXp: number }

export const LEVELS: readonly Level[] = [
  { n: 1, name: 'Seedling', minXp: 0 },
  { n: 2, name: 'Sprouter', minXp: 500 },
  { n: 3, name: 'Grower', minXp: 1500 },
  { n: 4, name: 'Gardener', minXp: 3000 },
  { n: 5, name: 'Farmer', minXp: 6000 },
  { n: 6, name: 'Agri Hero', minXp: 10000 },
];

export function levelFor(xp: number): Level & { nextAt: number | null; progress: number } {
  const safe = Math.max(0, Math.floor(xp));
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (safe >= LEVELS[k]!.minXp) i = k;
  const cur = LEVELS[i]!;
  const next = LEVELS[i + 1];
  const progress = next ? (safe - cur.minXp) / (next.minXp - cur.minXp) : 1;
  return { ...cur, nextAt: next ? next.minXp : null, progress };
}

/** Plant slots: 2 at start; 3rd at 1,000 XP or first harvest; 4th at 3,000; 5th at 6,000. */
export function plantSlots(xp: number, harvests: number): number {
  let slots = 2;
  if (xp >= 1000 || harvests >= 1) slots = 3;
  if (xp >= 3000) slots = 4;
  if (xp >= 6000) slots = 5;
  return slots;
}

export interface MonthStats {
  userId: string;
  harvests: number;
  validCheckInDays: number;
  completedPlantTypes: readonly PlantId[];
  trustAverage: number; // 0 to 100
  longestStreak: number;
  lastCheckInAt: Date | null;
}

/**
 * Grower monthly score (PRD 10.3): 10 x harvests + check-in days (max 30)
 * + 5 x distinct plant types + 0 to 10 trust bonus.
 * Decided (PRD 22.8): only the 10 launch plants count toward the plant-type bonus,
 * so plants opened by a subscription add no points.
 */
export function monthlyScore(s: MonthStats): number {
  const launchTypes = new Set(s.completedPlantTypes.filter((p) => LAUNCH_PLANT_IDS.includes(p)));
  const trustBonus = Math.round(Math.min(100, Math.max(0, s.trustAverage)) / 10);
  return 10 * Math.max(0, s.harvests) + Math.min(30, Math.max(0, s.validCheckInDays)) + 5 * launchTypes.size + trustBonus;
}

/** Ranking with PRD tie-breakers: more harvests, then longer streak, then earlier last check-in. Equal on all = shared rank. */
export function rankBoard(rows: readonly MonthStats[]): Array<{ userId: string; score: number; rank: number }> {
  const scored = rows.map((r) => ({ r, score: monthlyScore(r) }));
  // Earlier last check-in ranks higher; no check-in ranks last; two missing times are equal.
  const byTime = (a: Date | null, b: Date | null) => (a && b ? a.getTime() - b.getTime() : a ? -1 : b ? 1 : 0);
  const cmp = (a: { r: MonthStats; score: number }, b: { r: MonthStats; score: number }) =>
    b.score - a.score || b.r.harvests - a.r.harvests || b.r.longestStreak - a.r.longestStreak || byTime(a.r.lastCheckInAt, b.r.lastCheckInAt);
  scored.sort(cmp);
  const out: Array<{ userId: string; score: number; rank: number }> = [];
  scored.forEach((x, i) => {
    const prev = scored[i - 1];
    const rank = prev && cmp(prev, x) === 0 ? out[i - 1]!.rank : i + 1;
    out.push({ userId: x.r.userId, score: x.score, rank });
  });
  return out;
}
