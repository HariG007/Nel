/** Daily and account limits (PRD 2.4, 6.3, 6.4). All counted per IST day on server time. */

import { daysBetween, istDayKey, type DayKey } from './time.ts';

export const LIMITS = {
  cheersPerDay: 30,
  cheersCountingForStreak: 3, // first 3 cheers on distinct growers count for the watcher streak
  predictionsPerDay: 3,
  follows: 300,
  freezeGiftWindowDays: 30, // one freeze received per grower per 30 days
  checkInsPerPlantPerDay: 1,
} as const;

/** A cheer sent today: on a plant (`growId`), from you to its grower. */
export interface Cheer { growerId: string; growId?: string; at: Date }

export type CheerCheck =
  | { ok: true; countsForStreak: boolean; remaining: number }
  | { ok: false; reason: 'daily_cap' | 'already_today' };

/**
 * Can this watcher cheer this plant now? One counted cheer per watcher per plant per day (PRD 6.3), at most 30 a
 * day; the first 3 distinct growers count for the watcher streak (PRD 6.4).
 */
export function checkCheer(todaysCheers: readonly Cheer[], target: { growerId: string; growId: string }, now: Date): CheerCheck {
  const today = istDayKey(now);
  const mine = todaysCheers.filter((c) => istDayKey(c.at) === today);
  if (mine.length >= LIMITS.cheersPerDay) return { ok: false, reason: 'daily_cap' };
  if (mine.some((c) => (c.growId ?? `grower:${c.growerId}`) === target.growId)) return { ok: false, reason: 'already_today' };
  const growers = new Set(mine.map((c) => c.growerId));
  const countsForStreak = !growers.has(target.growerId) && growers.size < LIMITS.cheersCountingForStreak;
  return { ok: true, countsForStreak, remaining: LIMITS.cheersPerDay - mine.length - 1 };
}

/** Watcher streak day is earned at 3 distinct growers cheered. */
export function watcherStreakEarned(todaysCheers: readonly Cheer[], now: Date): boolean {
  const today = istDayKey(now);
  return new Set(todaysCheers.filter((c) => istDayKey(c.at) === today).map((c) => c.growerId)).size >= LIMITS.cheersCountingForStreak;
}

export function canPredict(predictionsToday: number, alreadyGuessedThisPlant: boolean): { ok: true } | { ok: false; reason: 'daily_cap' | 'one_per_plant' } {
  if (alreadyGuessedThisPlant) return { ok: false, reason: 'one_per_plant' };
  if (predictionsToday >= LIMITS.predictionsPerDay) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}

export function canFollow(followingCount: number): boolean {
  return followingCount < LIMITS.follows;
}

/** Freeze gifts: a grower can receive one gift per 30 days (PRD 2.4, 16.6 "freeze gifted twice"). */
export function canReceiveFreezeGift(lastGiftReceivedOn: DayKey | null, today: DayKey): { ok: true } | { ok: false; reason: 'recently_gifted'; nextOn: number } {
  if (!lastGiftReceivedOn) return { ok: true };
  const since = daysBetween(lastGiftReceivedOn, today);
  if (since >= LIMITS.freezeGiftWindowDays) return { ok: true };
  return { ok: false, reason: 'recently_gifted', nextOn: LIMITS.freezeGiftWindowDays - since };
}
