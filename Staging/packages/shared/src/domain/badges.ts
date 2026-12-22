/**
 * Badges and the profile's streak lines (PRD 5.3, 5.4, 5.5, 6.4, S46). Pure rules on IST server time; the server
 * applies the same ones. A badge, once earned, stays earned even if the streak behind it later breaks.
 */
import { istDayKey, istMinuteOfDay, addDays, type DayKey } from './time.ts';
import { PLANT_MEDIC_TIPS } from './sos.ts';

export type BadgeGroup = 'grower' | 'watcher';

/** What a badge is measured against. Every value only ever grows (best streaks, totals). */
export interface BadgeStats {
  growerStreakBest: number;
  watcherStreakBest: number;
  /** Plants of yours that came up (first sprout). */
  sprouts: number;
  harvests: number;
  /** Failed crops you logged honestly. */
  failedLogged: number;
  /** Your most cheers in any 7 IST days (see cheersInWeek). */
  weekCheers: number;
  /** Cheers you gave before 10 am IST. */
  sunriseCheers: number;
  /** Harvest reveals of plants you followed. */
  harvestsWatched: number;
  /** Freezes you gifted that saved a streak (PRD 7.3). */
  rescues: number;
  /** Your SOS tips a grower marked Helped (PRD 7.4). */
  helpfulTips: number;
}

export interface BadgeRule { id: string; group: BadgeGroup; stat: keyof BadgeStats; goal: number }

/** The launch badges (PRD 6.4 for watchers; 5.3, 5.4 and 5.5 for growers), in shelf order. */
export const BADGE_RULES: readonly BadgeRule[] = [
  { id: 'first_sprout', group: 'grower', stat: 'sprouts', goal: 1 },
  { id: 'week_warrior', group: 'grower', stat: 'growerStreakBest', goal: 7 },
  { id: 'first_harvest', group: 'grower', stat: 'harvests', goal: 1 },
  { id: 'brave_sower', group: 'grower', stat: 'failedLogged', goal: 1 },
  { id: 'sprout_scout', group: 'watcher', stat: 'watcherStreakBest', goal: 3 },
  { id: 'garden_guardian', group: 'watcher', stat: 'watcherStreakBest', goal: 7 },
  { id: 'green_30', group: 'watcher', stat: 'watcherStreakBest', goal: 30 },
  { id: 'mist_captain', group: 'watcher', stat: 'weekCheers', goal: 30 },
  { id: 'sunrise_cheerer', group: 'watcher', stat: 'sunriseCheers', goal: 5 },
  { id: 'harvest_witness', group: 'watcher', stat: 'harvestsWatched', goal: 5 },
  { id: 'rescue_hero', group: 'watcher', stat: 'rescues', goal: 1 },
  { id: 'plant_medic', group: 'watcher', stat: 'helpfulTips', goal: PLANT_MEDIC_TIPS },
];

export const BADGE_IDS = BADGE_RULES.map((r) => r.id);

export interface BadgeItem {
  id: string;
  group: BadgeGroup;
  earned: boolean;
  /** When it was earned (ISO), if the server recorded it. */
  earnedAt: string | null;
  /** Toward the goal, capped at the goal. */
  value: number;
  goal: number;
  /** 0..1 */
  progress: number;
}

export interface BadgeShelf { items: BadgeItem[]; earned: number; total: number }

const count = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/**
 * The badge shelf: earned first (newest first, then shelf order), then the ones under way (closest first), then
 * the ones not started (shelf order). A badge is earned when it was recorded or its goal is reached.
 */
export function badgeShelf(stats: BadgeStats, earnedAt: Readonly<Record<string, string | null | undefined>> = {}): BadgeShelf {
  const items: BadgeItem[] = BADGE_RULES.map((r) => {
    const raw = count(stats[r.stat]);
    const at = earnedAt[r.id] ?? null;
    const earned = at !== null || raw >= r.goal || r.id in earnedAt;
    const value = earned ? r.goal : Math.min(raw, r.goal);
    return { id: r.id, group: r.group, earned, earnedAt: at, value, goal: r.goal, progress: value / r.goal };
  });
  const order = new Map(BADGE_RULES.map((r, i) => [r.id, i]));
  const rank = (b: BadgeItem) => (b.earned ? 0 : b.value > 0 ? 1 : 2);
  items.sort((a, b) =>
    rank(a) - rank(b)
    || (a.earned && b.earned ? (b.earnedAt ?? '').localeCompare(a.earnedAt ?? '') : 0)
    || (rank(a) === 1 ? b.progress - a.progress : 0)
    || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const earned = items.filter((b) => b.earned).length;
  return { items, earned, total: items.length };
}

/** Badges whose goal the stats reach but that are not recorded yet: the server records these now. */
export function newlyEarned(stats: BadgeStats, recorded: ReadonlySet<string>): string[] {
  return BADGE_RULES.filter((r) => !recorded.has(r.id) && count(stats[r.stat]) >= r.goal).map((r) => r.id);
}

/** Cheers given in the 7 IST days ending today (today included). */
export function cheersInWeek(cheerTimes: readonly Date[], now: Date): number {
  const today = istDayKey(now);
  const from: DayKey = addDays(today, -6);
  return cheerTimes.filter((at) => { const d = istDayKey(at); return d >= from && d <= today; }).length;
}

/** Cheers given before 10 am IST (Sunrise Cheerer). */
export function sunriseCheers(cheerTimes: readonly Date[]): number {
  return cheerTimes.filter((at) => istMinuteOfDay(at) < 10 * 60).length;
}

/**
 * The note under a streak on the profile: a new best, the best so far, or nothing yet. A streak equal to its best
 * is the best yet; zero is never a best.
 */
export type StreakNote = { kind: 'none' } | { kind: 'best_yet' } | { kind: 'best'; days: number };
export function streakNote(s: { current: number; longest: number }): StreakNote {
  const current = count(s.current);
  const longest = Math.max(count(s.longest), current);
  if (longest === 0) return { kind: 'none' };
  if (current > 0 && current >= longest) return { kind: 'best_yet' };
  return { kind: 'best', days: longest };
}
