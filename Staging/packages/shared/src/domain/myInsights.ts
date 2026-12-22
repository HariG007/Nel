/**
 * My insights (PRD 22.8.3, S57) and the weekly Sprout+ card on the Garden home (PRD 22.8.2).
 * Pure rules on IST day keys. Everything works from the grower's own records; nothing here sees a location finer
 * than the city, and a comparison is shown only when there is enough data to be a pattern.
 */

import { getPlant, type FertiliserChoice, type PlantId } from './plants.ts';
import { addDays, daysBetween, type DayKey } from './time.ts';
import { hasSproutPlus, type SubState } from './entitlement.ts';
import type { HarvestAmount } from './harvest.ts';

// ── Streak calendar ──────────────────────────────────────────────────────────

/** A day on the calendar. `none`: before the account or no plant; `future`: after today. */
export type DayMark = 'counted' | 'frozen' | 'paused' | 'missed' | 'none' | 'future';
export type HistoryMark = Extract<DayMark, 'counted' | 'frozen' | 'paused' | 'missed'>;

export const CALENDAR_WEEKS = 12;

/** Monday = 0 … Sunday = 6, for an IST day key. */
export function weekdayOf(day: DayKey): number {
  const [y, m, d] = day.split('-').map(Number);
  return (new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() + 6) % 7;
}

/**
 * Weeks as columns, Monday on top, the current week last. Days after today are `future`, days with no record `none`.
 */
export function calendarWeeks(marks: Readonly<Record<string, HistoryMark>>, today: DayKey, weeks = CALENDAR_WEEKS): DayMark[][] {
  const start = addDays(today, -weekdayOf(today) - (weeks - 1) * 7);
  const out: DayMark[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: DayMark[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(start, w * 7 + d);
      col.push(daysBetween(today, day) > 0 ? 'future' : marks[day] ?? 'none');
    }
    out.push(col);
  }
  return out;
}

/** The longest run of counted days. A freeze or a pause keeps a run alive without adding to it; a miss ends it. */
export function longestRun(days: readonly DayMark[]): number {
  let best = 0, run = 0;
  for (const m of days) {
    if (m === 'counted') best = Math.max(best, ++run);
    else if (m === 'missed') run = 0;
  }
  return best;
}

// ── Rhythm ───────────────────────────────────────────────────────────────────

/** Check-ins per weekday, Monday first. */
export function weekdayCounts(days: readonly DayKey[]): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0];
  for (const d of days) out[weekdayOf(d)]!++;
  return out;
}

/** Fewer check-ins than this and the best time is not shown (one week is not a habit). */
export const MIN_FOR_BEST_TIME = 7;

/** The IST hour with the most check-ins, and its share. Ties go to the earlier hour. */
export function bestHour(minutesOfDay: readonly number[]): { hour: number; share: number } | null {
  if (minutesOfDay.length < MIN_FOR_BEST_TIME) return null;
  const by = new Array<number>(24).fill(0);
  for (const m of minutesOfDay) by[Math.floor(((m % 1440) + 1440) % 1440 / 60)]!++;
  let hour = 0;
  for (let h = 1; h < 24; h++) if (by[h]! > by[hour]!) hour = h;
  return { hour, share: by[hour]! / minutesOfDay.length };
}

/** A whole-number percent, 0 to 100; null when there is nothing to divide. */
export function pct(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round(Math.min(1, Math.max(0, part / whole)) * 100);
}

// ── Harvests ─────────────────────────────────────────────────────────────────

export type Pace = 'early' | 'on_time' | 'late';

export interface FinishedGrow {
  growId: string;
  plantId: PlantId;
  outcome: 'harvested' | 'failed';
  /** Days from start to harvest (or to the end, when it failed). */
  days: number;
  endedOn: DayKey;
  fertiliser: FertiliserChoice;
  amount: HarvestAmount | null;
  /** Share of the grow's days above 34 °C in the grower's city, 0 to 1, from the care-rule weather. */
  hotShare: number;
}

export interface PaceRow { growId: string; plantId: PlantId; days: number; min: number; max: number; pace: Pace }

/** Days taken against the plant's guide window, most recent first. Failed grows have no pace. */
export function harvestPace(grows: readonly FinishedGrow[]): PaceRow[] {
  return [...grows]
    .filter((g) => g.outcome === 'harvested')
    .sort((a, b) => daysBetween(a.endedOn, b.endedOn))
    .map((g) => {
      const { min, max } = getPlant(g.plantId).cycle;
      return { growId: g.growId, plantId: g.plantId, days: g.days, min, max, pace: g.days < min ? 'early' : g.days > max ? 'late' : 'on_time' };
    });
}

const AMOUNT_SCORE: Record<HarvestAmount, number> = { little: 1, bowl: 2, lots: 3 };

/** Harvest amounts in the order they happened, as 1 (a little) to 3 (lots). */
export function yieldTrend(grows: readonly FinishedGrow[]): number[] {
  return [...grows]
    .filter((g) => g.outcome === 'harvested' && g.amount)
    .sort((a, b) => daysBetween(b.endedOn, a.endedOn))
    .map((g) => AMOUNT_SCORE[g.amount!]);
}

/** Days against the middle of the guide window: negative is faster. */
function vsGuide(g: FinishedGrow): number {
  const { min, max } = getPlant(g.plantId).cycle;
  return g.days - (min + max) / 2;
}

// ── Fertiliser comparison (PRD 4.4) ──────────────────────────────────────────

/** Each way of feeding needs this many finished grows before it is compared (a pattern, never proof). */
export const MIN_PER_GROUP = 2;

export type Feeding = 'natural' | 'artificial' | 'none';
export const FEEDING_ORDER: readonly Feeding[] = ['natural', 'artificial', 'none'];

export interface FeedingGroup { feeding: Feeding; grows: number; harvested: number; successPct: number; daysVsGuide: number }

export type FeedingCompare =
  | { enough: true; groups: FeedingGroup[]; fastest: Feeding }
  | { enough: false; groups: FeedingGroup[]; /** Grows still needed for the smallest group that has any. */ need: number };

export function compareFeeding(grows: readonly FinishedGrow[]): FeedingCompare {
  const groups: FeedingGroup[] = [];
  for (const f of FEEDING_ORDER) {
    const gs = grows.filter((g) => (g.fertiliser === 'later' ? 'none' : g.fertiliser) === f);
    if (!gs.length) continue;
    const done = gs.filter((g) => g.outcome === 'harvested');
    const avg = done.length ? done.reduce((s, g) => s + vsGuide(g), 0) / done.length : 0;
    groups.push({ feeding: f, grows: gs.length, harvested: done.length, successPct: pct(done.length, gs.length) ?? 0, daysVsGuide: Math.round(avg * 10) / 10 });
  }
  const ready = groups.filter((g) => g.grows >= MIN_PER_GROUP && g.harvested > 0);
  if (ready.length >= 2) {
    const fastest = [...ready].sort((a, b) => a.daysVsGuide - b.daysVsGuide)[0]!.feeding;
    return { enough: true, groups: ready, fastest };
  }
  // Grows still needed so the two biggest ways of feeding each have enough.
  const top = [...groups].sort((a, b) => b.grows - a.grows).slice(0, 2).map((g) => g.grows);
  while (top.length < 2) top.push(0);
  return { enough: false, groups, need: Math.max(1, top.reduce((n, g) => n + Math.max(0, MIN_PER_GROUP - g), 0)) };
}

// ── Weather and outcomes ─────────────────────────────────────────────────────

/** A grow counts as a hot one when at least half its days were above 34 °C. */
export const HOT_SHARE = 0.5;
export const MIN_PER_WEATHER = 2;

/** How many days slower (positive) or faster hot grows were than the rest; null until both sides have enough. */
export function hotWeatherDelta(grows: readonly FinishedGrow[]): { delta: number | null; hot: number; mild: number } {
  const done = grows.filter((g) => g.outcome === 'harvested');
  const hot = done.filter((g) => g.hotShare >= HOT_SHARE);
  const mild = done.filter((g) => g.hotShare < HOT_SHARE);
  if (hot.length < MIN_PER_WEATHER || mild.length < MIN_PER_WEATHER) return { delta: null, hot: hot.length, mild: mild.length };
  const avg = (xs: FinishedGrow[]) => xs.reduce((s, g) => s + vsGuide(g), 0) / xs.length;
  return { delta: Math.round(avg(hot) - avg(mild)), hot: hot.length, mild: mild.length };
}

// ── Rank and watchers ────────────────────────────────────────────────────────

/** Cheers per counted check-in, one decimal. */
export function perCheckIn(cheers: number, checkIns: number): number {
  return checkIns > 0 ? Math.round((cheers / checkIns) * 10) / 10 : 0;
}

/** Running totals from per-period amounts. */
export function cumulative(values: readonly number[], start = 0): number[] {
  let s = start;
  return values.map((v) => (s += v));
}

// ── The weekly Sprout+ card on the Garden home (PRD 22.8.2) ───────────────────

export const PLUS_CARD_EVERY_DAYS = 7;
/** A grower's first week is for the habit: no Sprout+ card before it. */
export const PLUS_CARD_AFTER_DAYS = 7;

/**
 * One quiet, dismissible card at most once a week. Never for someone who has Sprout+ or a purchase pending, where
 * billing is unavailable, when a streak is at risk today, or on a day another card (the poll) is already showing.
 * Not in the first week after joining. Once shown it stays that day until dismissed.
 */
export function plusCardDue(i: {
  sub: SubState;
  today: DayKey;
  joinedOn: DayKey;
  shownOn: DayKey | null;
  dismissedOn: DayKey | null;
  streakAtRisk: boolean;
  otherCard: boolean;
}): boolean {
  if (hasSproutPlus(i.sub) || i.sub === 'pending' || i.sub === 'billing_unavailable' || i.sub === 'hold') return false;
  if (i.streakAtRisk || i.otherCard) return false;
  if (daysBetween(i.joinedOn, i.today) < PLUS_CARD_AFTER_DAYS) return false;
  if (i.dismissedOn === i.today) return false;
  if (i.shownOn === i.today) return true;
  return i.shownOn === null || daysBetween(i.shownOn, i.today) >= PLUS_CARD_EVERY_DAYS;
}

// ── Range, garden score and the overview (Insights v2) ───────────────────────────────────────────────────────

export type InsightRange = '7d' | '30d' | '90d';
export const INSIGHT_RANGES: readonly InsightRange[] = ['7d', '30d', '90d'];
export const RANGE_DAYS: Record<InsightRange, number> = { '7d': 7, '30d': 30, '90d': 90 };

/** The days of a range, oldest first, ending today; `back` 1 gives the window before it (for "vs last period"). */
export function windowDays(today: DayKey, range: InsightRange, back = 0): DayKey[] {
  const n = RANGE_DAYS[range];
  const end = addDays(today, -n * back);
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
}

/** A snap's health below this is flagged (dark, blurry or off the outline: the plant may need light or care). */
export const HEALTH_LOW = 60;

/**
 * The garden score, 0 to 100: half consistency (days snapped of days due), three tenths snap health (the average
 * quality of the check-in photos), one fifth timing (share of snaps in the Morning Window). Null parts count as 0.
 */
export const SCORE_WEIGHTS = { consistency: 0.5, health: 0.3, morning: 0.2 } as const;

export function gardenScore(p: { consistency: number; health: number; morning: number }): number {
  const c = (n: number) => Math.max(0, Math.min(100, n || 0));
  return Math.round(SCORE_WEIGHTS.consistency * c(p.consistency) + SCORE_WEIGHTS.health * c(p.health) + SCORE_WEIGHTS.morning * c(p.morning));
}

/** Change against the previous period in whole percent; null when there was nothing before to compare with. */
export function change(now: number, before: number | null): number | null {
  if (before === null || before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

/** Check-ins per hour of the day (IST), 24 values. */
export function hourCounts(minutesOfDay: readonly number[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const m of minutesOfDay) out[Math.floor(((m % 1440) + 1440) % 1440 / 60)]!++;
  return out;
}

/** Shortens a series to at most `max` points by averaging equal runs, oldest first (a 90-day line stays readable). */
export function bucket(values: readonly number[], max: number): number[] {
  if (values.length <= max) return [...values];
  const size = Math.ceil(values.length / max);
  const out: number[] = [];
  for (let i = 0; i < values.length; i += size) {
    const run = values.slice(i, i + size);
    out.push(Math.round((run.reduce((a, b) => a + b, 0) / run.length) * 10) / 10);
  }
  return out;
}

/** Like `bucket`, but each point is the total of its run (counts: check-ins, cheers, credits). */
export function bucketSum(values: readonly number[], max: number): number[] {
  if (values.length <= max) return [...values];
  const size = Math.ceil(values.length / max);
  const out: number[] = [];
  for (let i = 0; i < values.length; i += size) out.push(values.slice(i, i + size).reduce((a, b) => a + b, 0));
  return out;
}

/** The garden balance radar: six habits, each 0 to 100, against one target band. */
export type BalanceKey = 'consistency' | 'health' | 'morning' | 'pace' | 'watchers' | 'variety';
export const BALANCE_KEYS: readonly BalanceKey[] = ['consistency', 'health', 'morning', 'pace', 'watchers', 'variety'];
export const BALANCE_TARGET: readonly [number, number] = [70, 100];

export function gardenBalance(i: {
  consistency: number; health: number; morning: number; onTimePct: number | null; perCheckIn: number; plantTypes: number;
}): Array<{ key: BalanceKey; value: number }> {
  const c = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
  return [
    { key: 'consistency', value: c(i.consistency) },
    { key: 'health', value: c(i.health) },
    { key: 'morning', value: c(i.morning) },
    { key: 'pace', value: c(i.onTimePct ?? 0) },
    { key: 'watchers', value: c((i.perCheckIn / 5) * 100) }, // 5 cheers a check-in fills it
    { key: 'variety', value: c((i.plantTypes / 5) * 100) }, // 5 kinds of plant fills it
  ];
}

/** What needs the grower now, most urgent first; each is one tap from where to act. */
export type AttentionKind = 'at_risk' | 'harvest_ready' | 'low_health' | 'missed' | 'needs_help';
export const ATTENTION_ORDER: readonly AttentionKind[] = ['at_risk', 'harvest_ready', 'low_health', 'needs_help', 'missed'];

export function sortAttention<T extends { kind: AttentionKind }>(items: readonly T[], max = 3): T[] {
  return [...items].sort((a, b) => ATTENTION_ORDER.indexOf(a.kind) - ATTENTION_ORDER.indexOf(b.kind)).slice(0, max);
}
