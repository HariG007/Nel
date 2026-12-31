/** XP, levels, plant slots and the monthly leaderboard score (PRD 2.4, 10.1, 10.3, 22.8). */

import { isMorningWindow } from './time.ts';
import { LAUNCH_PLANT_IDS, type PlantId } from './plants.ts';
import { harvestXp, LADDER, ladderTable, slotsFor, snapXp, streakDayXp } from './ladder.ts';

/**
 * The XP amounts, read from the ladder (domain/ladder.ts, founder 31 Dec 2026). Kept as one object for the places
 * that only need a number; the ladder's functions (snapXp, harvestXp, streakDayXp) are the full rules.
 */
export const XP = {
  checkIn: LADDER.xp.checkIn,
  checkInMorning: LADDER.xp.checkInMorning,
  firstSprout: LADDER.xp.firstSprout,
  /** A typical week-long crop's harvest (the real amount depends on the crop: harvestXp). */
  harvest: harvestXp(7, false),
  inspiration: LADDER.xp.inspiration,
  streakBonus: LADDER.xp.streak as Record<number, number>,
  watcherCheer: LADDER.xp.watcherCheer,
  watcherStreakDay: LADDER.xp.watcherStreakDay,
} as const;

/** XP for the day's first counted check-in at server time `at` (more in the morning window). */
export function checkInXp(at: Date): number {
  return snapXp({ firstToday: true, morning: isMorningWindow(at), plantsBefore: 0 });
}

/** Streak-day bonus, if the new streak length is a bonus day. */
export function streakBonusXp(streakDays: number): number {
  return streakDayXp(streakDays);
}

export interface Level { n: number; name: string; minXp: number }

/** Every level's XP floor and chapter name, from the ladder. */
export const LEVELS: readonly Level[] = ladderTable(LADDER).map(({ n, name, minXp }) => ({ n, name, minXp }));

/**
 * The level by XP alone, for quick labels. The grower's real level also needs its gate (harvests, plant types,
 * streak) and never drops: that is `Me.level` from the server (ladder.ts levelState); prefer it where it is there.
 */
export function levelFor(xp: number): Level & { nextAt: number | null; progress: number } {
  const safe = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (safe >= LEVELS[k]!.minXp) i = k;
  const cur = LEVELS[i]!;
  const next = LEVELS[i + 1];
  const progress = next ? (safe - cur.minXp) / (next.minXp - cur.minXp) : 1;
  return { ...cur, nextAt: next ? next.minXp : null, progress };
}

/** Plant slots: 2 at start, then by the ladder (the 3rd also with a first harvest). */
export function plantSlots(xp: number, harvests: number): number {
  return slotsFor(xp, harvests);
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
