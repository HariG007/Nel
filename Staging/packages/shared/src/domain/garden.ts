/**
 * My Garden live state (PRD 5.2, 7.3, 11, 16.4). Pure functions on server time (IST): the server derives each
 * plant's state with these, the phone only shows it.
 */
import { getPlant, SLOW_CROP_DAYS, type PlantId } from './plants.ts';
import { addDays, daysBetween, istDayKey, type DayKey } from './time.ts';

/** From 9 pm IST an unsnapped day puts the streak at risk: 3 hours before midnight, as the rescue uses (PRD 7.3). */
export const AT_RISK_HOUR = 21;
/** Unchecked this many days in a row: the garden offers help (PRD 16.4). */
export const NEEDS_HELP_DAYS = 3;
/** Unchecked this many days: the plant is archived to My Garden's history (draft, admin-tunable). */
export const ARCHIVE_DAYS = 7;

/** Hour of day in IST, 0 to 23. */
export function istHour(at: Date): number {
  return new Date(at.getTime() + 330 * 60_000).getUTCHours();
}

/** Minutes left until the IST day ends. */
export function minutesLeftToday(at: Date): number {
  const ist = new Date(at.getTime() + 330 * 60_000);
  return 24 * 60 - (ist.getUTCHours() * 60 + ist.getUTCMinutes());
}

/** Day N of the plant's cycle: the start day is Day 1. */
export function plantDay(startedOn: DayKey, today: DayKey): number {
  return Math.max(1, daysBetween(startedOn, today) + 1);
}

export type SnapState = 'snap_today' | 'done_today' | 'at_risk' | 'paused';

export interface GrowStateInput {
  plantId: PlantId;
  startedOn: DayKey;
  /** The day the plant was added to Nel; a mid-cycle join starts counting misses from here (PRD 3.2). */
  joinedOn: DayKey;
  lastSnapOn: DayKey | null;
  pausedDays: readonly DayKey[];
  now: Date;
  /** The grower already has a counted snap today on another plant, so the streak is safe. */
  streakSafeToday: boolean;
  streak: number;
}

export interface GrowState {
  day: number;
  status: SnapState;
  /** Harvest is allowed from the earliest harvest day, with no penalty (PRD 16.5). */
  harvestReady: boolean;
  /** Slow crop snapped yesterday: today's snap is optional for the streak (PRD 5.2). */
  optionalToday: boolean;
  /** Unpaused days in a row without a snap, not counting today. */
  missedDays: number;
  /** 3 days unchecked: help is offered and the grower is told it moves to history after ARCHIVE_DAYS (PRD 16.4). */
  needsHelp: boolean;
  /** Last paused day when today is paused, else null. */
  pausedUntil: DayKey | null;
}

export function growState(x: GrowStateInput): GrowState {
  const today = istDayKey(x.now);
  const plant = getPlant(x.plantId);
  const day = plantDay(x.startedOn, today);
  const paused = new Set(x.pausedDays);

  // Missed days: walk back from yesterday to the last snap (or the day before the start), skipping paused days.
  let missedDays = 0;
  const stop = x.lastSnapOn ?? addDays(x.joinedOn, -1);
  for (let d = addDays(today, -1); daysBetween(stop, d) > 0; d = addDays(d, -1)) {
    if (!paused.has(d)) missedDays++;
  }

  let pausedUntil: DayKey | null = null;
  if (paused.has(today)) {
    pausedUntil = today;
    while (paused.has(addDays(pausedUntil, 1))) pausedUntil = addDays(pausedUntil, 1);
  }

  const slow = plant.cycle.max > SLOW_CROP_DAYS;
  const optionalToday = slow && x.lastSnapOn === addDays(today, -1);
  let status: SnapState;
  if (x.lastSnapOn === today) status = 'done_today';
  else if (pausedUntil) status = 'paused';
  else if (!x.streakSafeToday && !optionalToday && x.streak > 0 && istHour(x.now) >= AT_RISK_HOUR) status = 'at_risk';
  else status = 'snap_today';

  return {
    day,
    status,
    harvestReady: day >= plant.cycle.min,
    optionalToday: status === 'snap_today' && optionalToday,
    missedDays,
    needsHelp: missedDays >= NEEDS_HELP_DAYS,
    pausedUntil,
  };
}

/** Counts for the garden's one-line summary. */
export function gardenSummary(states: ReadonlyArray<{ status: SnapState | string; optionalToday?: boolean }>) {
  let due = 0, done = 0, paused = 0, atRisk = 0;
  for (const s of states) {
    if (s.status === 'done_today') done++;
    else if (s.status === 'paused') paused++;
    else if (s.status === 'at_risk') { atRisk++; due++; }
    else if (s.status === 'snap_today' && !s.optionalToday) due++;
  }
  return { due, done, paused, atRisk };
}

/** Order on the garden: at risk, then due, then ready to harvest, then done, then paused. */
export function gardenOrder<T extends { status: string; harvestReady?: boolean; needsHelp?: boolean }>(grows: readonly T[]): T[] {
  const rank = (g: T) =>
    g.status === 'at_risk' ? 0 : g.needsHelp ? 1 : g.status === 'snap_today' ? 2 : g.harvestReady ? 3 : g.status === 'done_today' ? 4 : 5;
  return [...grows].sort((a, b) => rank(a) - rank(b));
}

/** The next plant slot and how to open it (PRD 2.4), or null at the maximum. */
export function nextSlot(xp: number, harvests: number): { slot: number; xp: number; orFirstHarvest: boolean } | null {
  if (xp < 1000 && harvests < 1) return { slot: 3, xp: 1000, orFirstHarvest: true };
  if (xp < 3000) return { slot: 4, xp: 3000, orFirstHarvest: false };
  if (xp < 6000) return { slot: 5, xp: 6000, orFirstHarvest: false };
  return null;
}

/** When the IST day ends, as a time on the phone's own clock (for growers outside India, PRD 16.4). */
export function istMidnightLocal(tzOffsetMin: number): { hour: number; minute: number } {
  const local = ((((24 * 60 - 330) - tzOffsetMin) % 1440) + 1440) % 1440;
  return { hour: Math.floor(local / 60), minute: local % 60 };
}
