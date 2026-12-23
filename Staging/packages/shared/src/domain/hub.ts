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

// ── Plant page hero and week (Part 38a, the plant page redesign) ─────────────────────────────────────────────────

type DayLike = { day: number; date: string; outcome: string; photoUrl: string | null };
const COUNTED = new Set(['pass', 'soft_pass']);

/** Whether a day's snap counted (a pass or a soft pass). Review, rejected and queued snaps do not count yet. */
export function counted(outcome: string): boolean {
  return COUNTED.has(outcome);
}

/**
 * This plant's own run of counted days, ending today when today is snapped, otherwise yesterday (today is still
 * open, so it never breaks the run). Frozen and paused days carry the run without adding to it.
 */
export function plantRun(days: readonly DayLike[], today: string): number {
  const past = [...days].filter((d) => d.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  let run = 0;
  for (const d of past) {
    if (d.date === today && !counted(d.outcome)) continue;
    if (counted(d.outcome)) run += 1;
    else if (d.outcome === 'frozen' || d.outcome === 'paused') continue;
    else break;
  }
  return run;
}

/** Days until the harvest window opens: 0 once it is open (or the plant says it is ready). */
export function harvestIn(day: number, cycleMin: number, ready: boolean): number {
  return ready ? 0 : Math.max(0, cycleMin - day);
}

/**
 * Seven days around today for the week strip: today in the middle where the plant's days allow, else the first or
 * last seven. Days before the plant started or after its cycle are left out, so a new plant shows fewer than seven.
 */
export function weekAround<D extends { date: string }>(days: readonly D[], today: string): Array<D & { isToday: boolean }> {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const i = sorted.findIndex((d) => d.date === today);
  const at = i < 0 ? (sorted.length && today > sorted[sorted.length - 1]!.date ? sorted.length - 1 : 0) : i;
  let start = Math.max(0, at - 3);
  start = Math.max(0, Math.min(start, sorted.length - 7));
  return sorted.slice(start, start + 7).map((d) => ({ ...d, isToday: d.date === today }));
}

/** The newest counted snaps, newest first, for the thumbnails under the illustration. */
export function recentSnaps<D extends DayLike>(days: readonly D[], n = 6): D[] {
  return [...days].filter((d) => counted(d.outcome)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
}

/**
 * The crop as calendar weeks (Monday first) for the day-by-day card: one row per week from the week the plant
 * started to the week it ends, seven slots each, null where the crop has no day (before the start, after the end).
 */
export function cropWeeks<D extends { date: string }>(days: readonly D[]): Array<Array<D | null>> {
  if (!days.length) return [];
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((d) => [d.date, d]));
  const dow = (key: string) => {
    const [y, m, d] = key.split('-').map(Number) as [number, number, number];
    return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday 0 … Sunday 6
  };
  const first = sorted[0]!.date;
  const last = sorted[sorted.length - 1]!.date;
  let cursor = addDaysKey(first, -dow(first));
  const weeks: Array<Array<D | null>> = [];
  while (cursor <= last) {
    const row: Array<D | null> = [];
    for (let i = 0; i < 7; i += 1) row.push(byDate.get(addDaysKey(cursor, i)) ?? null);
    weeks.push(row);
    cursor = addDaysKey(cursor, 7);
  }
  return weeks;
}

/** Runs of counted days inside one week row, as [first, last] slot indexes, for the soft band behind them. */
export function doneRuns(row: ReadonlyArray<{ outcome: string } | null>): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  let start = -1;
  row.forEach((d, i) => {
    const on = !!d && counted(d.outcome);
    if (on && start < 0) start = i;
    if (!on && start >= 0) { runs.push([start, i - 1]); start = -1; }
  });
  if (start >= 0) runs.push([start, row.length - 1]);
  return runs;
}

function addDaysKey(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
