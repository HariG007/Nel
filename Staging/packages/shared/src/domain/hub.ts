/**
 * Plant hub (S21; PRD 4.1, 4.2, 4.4, 11): today's care, the day-by-day timeline and the Feeding card state.
 * Pure functions. Care steps come from the PRD 4.1 guide text and are DRAFT until the agri expert signs off.
 */
import { getPlant, type FertiliserChoice, type PlantId } from './plants.ts';
import { addDays, daysBetween, type DayKey } from './time.ts';
import type { DayEntry, Stage } from '../services/types.ts';

export type CareTask = 'mist' | 'cover' | 'uncover' | 'light' | 'rinse' | 'water_change' | 'water' | 'pinch' | 'harvest_check';

export interface CareItem { task: CareTask; times: number }

/**
 * Today's care for a plant on Day N (PRD 4.1). Marking care done never affects the streak.
 * "times" is how often today (mist twice, rinse three times); the hub shows it as one item.
 */
export function careToday(plantId: PlantId, day: number): CareItem[] {
  const plant = getPlant(plantId);
  const out: CareItem[] = [];
  switch (plantId) {
    case 'mustard': // no soil cover; mist twice; light from Day 3
      out.push({ task: 'mist', times: 2 });
      if (day >= 3) out.push({ task: 'light', times: 1 });
      break;
    case 'sunflower': // cover for 2 to 3 days, then light
      if (day <= 3) out.push({ task: 'cover', times: 1 });
      if (day === 4) out.push({ task: 'uncover', times: 1 });
      out.push({ task: 'mist', times: 2 });
      if (day >= 4) out.push({ task: 'light', times: 1 });
      break;
    case 'radish': // light cover for 2 days
      if (day <= 2) out.push({ task: 'cover', times: 1 });
      if (day === 3) out.push({ task: 'uncover', times: 1 });
      out.push({ task: 'mist', times: 2 });
      if (day >= 3) out.push({ task: 'light', times: 1 });
      break;
    case 'methi':
      out.push({ task: 'mist', times: 2 });
      if (day >= 3) out.push({ task: 'light', times: 1 });
      break;
    case 'moong': // rinse 2 to 3 times a day, keep drained
      out.push({ task: 'rinse', times: 3 });
      break;
    case 'onion': // change the water daily
      out.push({ task: 'water_change', times: 1 });
      break;
    case 'keerai': // gentle misting
      out.push({ task: 'mist', times: 1 });
      break;
    case 'pudina':
      out.push({ task: 'water', times: 1 });
      if (day >= 21) out.push({ task: 'pinch', times: 1 });
      break;
    default: // coriander, palak and later plants: keep evenly moist
      out.push({ task: 'water', times: 1 });
  }
  if (day >= plant.cycle.min) out.push({ task: 'harvest_check', times: 1 });
  return out;
}

export interface SnapRecord { outcome: 'pass' | 'soft_pass' | 'review'; photoUrl: string | null; caption: string | null; stage: Stage | null }

/**
 * The plant's days from Day 1 to its last expected day. Days before the plant joined Nel are "not tracked"
 * (a mid-cycle join, PRD 3.2); paused and frozen days are shown as such; empty past days are missed.
 */
export function timeline(x: {
  startedOn: DayKey; joinedOn: DayKey; totalDays: number; today: DayKey;
  snaps: Readonly<Record<DayKey, SnapRecord>>; pausedDays?: readonly DayKey[]; frozenDays?: readonly DayKey[];
}): DayEntry[] {
  const paused = new Set(x.pausedDays ?? []);
  const frozen = new Set(x.frozenDays ?? []);
  const last = Math.max(x.totalDays, daysBetween(x.startedOn, x.today) + 1);
  const out: DayEntry[] = [];
  for (let d = 1; d <= last; d++) {
    const date = addDays(x.startedOn, d - 1);
    const snap = x.snaps[date];
    if (snap) { out.push({ day: d, date, outcome: snap.outcome, photoUrl: snap.photoUrl, caption: snap.caption, stage: snap.stage }); continue; }
    const outcome: DayEntry['outcome'] =
      date > x.today ? 'upcoming'
      : date === x.today ? 'today'
      : date < x.joinedOn ? 'not_tracked'
      : paused.has(date) ? 'paused'
      : frozen.has(date) ? 'frozen'
      : 'missed';
    out.push({ day: d, date, outcome, photoUrl: null, caption: null, stage: null });
  }
  return out;
}

export type FeedingCardState = 'not_needed' | 'in_water' | 'expert' | 'choose' | 'plan';

/**
 * Which Feeding card the hub shows (PRD 4.4). Short crops: not needed. Regrow in water: no choice until
 * potted. Unreleased (expert) plants: set by the expert. Otherwise choose, or show the plan for the choice.
 */
export function feedingCard(plantId: PlantId, choice: FertiliserChoice | null, potted: boolean): FeedingCardState {
  const f = getPlant(plantId).feeding;
  if (f === 'none') return 'not_needed';
  if (f === 'expert') return 'expert';
  if (f === 'later' && !potted) return 'in_water';
  return choice === 'natural' || choice === 'artificial' ? 'plan' : 'choose';
}
