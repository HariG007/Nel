/**
 * Crop failed (PRD 5.5, S24) and Move my plant (PRD 13, 16.2, S25). Pure rules on server time (IST).
 * A failed crop is logged kindly: the Brave Sower badge, a few credits for honest logging, a learning log, and a
 * one-tap restart; restarting within 48 hours keeps the streak. A plant can move twice per crop, 7 days apart.
 */
import type { PlantId } from './plants.ts';
import { getPlant } from './plants.ts';
import type { DayKey } from './time.ts';
import { daysBetween } from './time.ts';
import type { Problem } from './doctor.ts';
import { adviceFor } from './doctor.ts';

export type FailReason = 'mold' | 'no_sprout' | 'pests' | 'overwatered' | 'forgot' | 'heat' | 'other';
export const FAIL_REASONS: readonly FailReason[] = ['mold', 'no_sprout', 'pests', 'overwatered', 'forgot', 'heat', 'other'];

/** A restart within this many hours keeps the streak. */
export const RESTART_GRACE_HOURS = 48;

export function restartBy(failedAt: Date): Date {
  return new Date(failedAt.getTime() + RESTART_GRACE_HOURS * 3_600_000);
}

export function restartKeepsStreak(failedAt: Date, restartAt: Date): boolean {
  return restartAt.getTime() >= failedAt.getTime() && restartAt.getTime() <= restartBy(failedAt).getTime();
}

/** The Plant Doctor result whose "next time" advice fits each reason, per plant where pests differ. */
function problemFor(reason: FailReason, plantId: PlantId): Problem | null {
  switch (reason) {
    case 'mold': return 'mold';
    case 'no_sprout': return 'no_sprout';
    case 'overwatered': return 'yellow_wet';
    case 'forgot': return 'dried_out';
    case 'heat': return 'heat_stress';
    case 'pests':
      return plantId === 'keerai' ? 'caterpillar' : plantId === 'palak' ? 'leaf_miner' : plantId === 'moong' ? 'sour' : 'aphids';
    default: return null;
  }
}

/**
 * The learning log (PRD 5.5, 7.2's "Learning reveal"): what probably happened and what to try next time, from the
 * same draft advice as Plant Doctor so the two never disagree.
 */
export function learningLog(reason: FailReason, plantId: PlantId): { happened: string; nextTime: string; sourceProblem: Problem | null } {
  const problem = problemFor(reason, plantId);
  if (!problem) {
    return {
      happened: 'Every crop teaches something, even when it is hard to say what went wrong.',
      nextTime: getPlant(plantId).guide?.watchOut ?? 'Snap daily and use Plant Doctor early when something looks off.',
      sourceProblem: null,
    };
  }
  const a = adviceFor(problem);
  return { happened: a.likely, nextTime: a.prevent, sourceProblem: problem };
}

/** An easier plant to restart with: quick and forgiving, so the next win comes fast (draft). */
export const EASIER: Readonly<Partial<Record<PlantId, PlantId>>> = {
  coriander: 'methi', palak: 'methi', keerai: 'mustard', pudina: 'onion', onion: 'mustard',
  sunflower: 'mustard', radish: 'mustard', methi: 'mustard', mustard: 'moong', moong: 'mustard',
};

export function easierPlant(plantId: PlantId): PlantId {
  return EASIER[plantId] ?? 'mustard';
}

/** Move my plant: at most 2 moves per crop, at least 7 days apart (PRD 13). */
export const MOVES_PER_CROP = 2;
export const MOVE_COOLDOWN_DAYS = 7;

export type MoveCheck = { ok: true; left: number } | { ok: false; reason: 'used' } | { ok: false; reason: 'cooldown'; daysLeft: number } | { ok: false; reason: 'ended' };

export function canMove(x: { status: string; movesUsed: number; lastMovedOn: DayKey | null }, today: DayKey): MoveCheck {
  if (x.status === 'harvested' || x.status === 'failed') return { ok: false, reason: 'ended' };
  if (x.movesUsed >= MOVES_PER_CROP) return { ok: false, reason: 'used' };
  if (x.lastMovedOn) {
    const since = daysBetween(x.lastMovedOn, today);
    if (since < MOVE_COOLDOWN_DAYS) return { ok: false, reason: 'cooldown', daysLeft: MOVE_COOLDOWN_DAYS - since };
  }
  return { ok: true, left: MOVES_PER_CROP - x.movesUsed };
}

/** Where the plant went: a new spot in the same area, or a new area (the next snap re-checks the area once). */
export type MoveKind = 'spot' | 'area';

/**
 * Started the wrong plant (PRD 16.5): within CHANGE_PLANT_HOURS of starting, the plant can be swapped once for
 * another unlocked plant. The day count restarts; the streak, XP and snaps already sent stay.
 */
export const CHANGE_PLANT_HOURS = 48;

export type ChangeCheck = { ok: true; until: Date } | { ok: false; reason: 'late' | 'used' | 'ended' };

export function canChangePlant(x: { status: string; startedAt: Date; changed: boolean }, now: Date): ChangeCheck {
  if (x.status === 'harvested' || x.status === 'failed') return { ok: false, reason: 'ended' };
  if (x.changed) return { ok: false, reason: 'used' };
  const until = new Date(x.startedAt.getTime() + CHANGE_PLANT_HOURS * 3_600_000);
  if (now.getTime() > until.getTime()) return { ok: false, reason: 'late' };
  return { ok: true, until };
}
