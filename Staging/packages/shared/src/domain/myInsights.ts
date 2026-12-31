/**
 * My insights (PRD 22.8.3, S57): free for every grower.
 * Pure rules on IST day keys. Everything works from the grower's own records; nothing here sees a location finer
 * than the city, and a comparison is shown only when there is enough data to be a pattern.
 */

import { getPlant, type FertiliserChoice, type PlantId } from './plants.ts';
import { addDays, daysBetween, type DayKey } from './time.ts';
import type { HarvestAmount } from './harvest.ts';
import type { CareTask } from './hub.ts';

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

/** A 0 to 100 value as a whole number: anything not a finite number is 0 (a bad server value never shows as NaN). */
export function clamp100(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
}

/** The weights in tenths, so the score is whole-number arithmetic with no floating-point drift (0.3 × 90 is exact). */
const WEIGHT_TENTHS = { consistency: 5, health: 3, morning: 2 } as const;

export function gardenScore(p: { consistency: number; health: number; morning: number }): number {
  const sum = WEIGHT_TENTHS.consistency * clamp100(p.consistency) + WEIGHT_TENTHS.health * clamp100(p.health) + WEIGHT_TENTHS.morning * clamp100(p.morning);
  return Math.floor((sum + 5) / 10); // half up
}

/** A word for the score, so the number reads at a glance: under 50 needs care, 50 to 69 fair, 70 to 84 good, 85 and up great. */
export type ScoreBand = 'low' | 'fair' | 'good' | 'great';
export const SCORE_BANDS = { fair: 50, good: 70, great: 85 } as const;
export function scoreBand(score: number): ScoreBand {
  const n = clamp100(score);
  return n >= SCORE_BANDS.great ? 'great' : n >= SCORE_BANDS.good ? 'good' : n >= SCORE_BANDS.fair ? 'fair' : 'low';
}

export type ScorePart = keyof typeof SCORE_WEIGHTS;
export const SCORE_PARTS: readonly ScorePart[] = ['consistency', 'health', 'morning'];

/**
 * How many of the score's points each part gives (weight × value), for the gauge's coloured runs. Rounded by largest
 * remainder, so the parts always add up to exactly `gardenScore(p)`: the gauge never shows 85 ticks for a score of 84.
 */
export function scoreParts(p: { consistency: number; health: number; morning: number }): Array<{ key: ScorePart; value: number; points: number }> {
  const values = SCORE_PARTS.map((k) => clamp100(p[k]));
  const tenths = SCORE_PARTS.map((k, i) => WEIGHT_TENTHS[k] * values[i]!);
  const points = tenths.map((n) => Math.floor(n / 10));
  let left = gardenScore(p) - points.reduce((a, b) => a + b, 0);
  const order = tenths.map((n, i) => ({ i, r: n % 10 })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    points[i]!++;
    left--;
  }
  return SCORE_PARTS.map((key, i) => ({ key, value: values[i]!, points: points[i]! }));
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

// ── This week (S57, founder 31 Dec 2026): the days, care done so far, and snap health by day ──────────────

/** The IST week that holds `today`, Monday first. */
export function weekOf(today: DayKey): DayKey[] {
  const monday = addDays(today, -weekdayOf(today));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Care steps fold into four groups for the ring; a step done several times a day (rinse ×3) is one item, as on the plant hub. */
export type CareGroup = 'snap' | 'water' | 'light' | 'harvest';
export const CARE_GROUPS: readonly CareGroup[] = ['snap', 'water', 'light', 'harvest'];
const GROUP_OF: Readonly<Record<CareTask, Exclude<CareGroup, 'snap'>>> = {
  mist: 'water', water: 'water', rinse: 'water', water_change: 'water', cover: 'light', uncover: 'light', light: 'light', pinch: 'harvest', harvest_check: 'harvest',
};

/** The group of a care step; null for a step this build does not know (a newer server), which is then left out, not miscounted. */
export function careGroupOf(task: string): Exclude<CareGroup, 'snap'> | null {
  return Object.prototype.hasOwnProperty.call(GROUP_OF, task) ? GROUP_OF[task as CareTask] : null;
}

/** When the week reads as on track or slipping: shares of the care due before today that was done. The server may send its own. */
export const WEEK_DEFAULTS = { onTrackPct: 80, slippingPct: 50 } as const;
export interface WeekLimits { onTrackPct: number; slippingPct: number }

/** Takes the server's limits when they make sense (whole numbers, 1 to 100, slipping below on track); otherwise the defaults. */
export function clampWeekLimits(raw: unknown): WeekLimits {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 100;
  const on = ok(r.onTrackPct) ? r.onTrackPct : WEEK_DEFAULTS.onTrackPct;
  const slip = ok(r.slippingPct) && r.slippingPct < on ? r.slippingPct : Math.min(WEEK_DEFAULTS.slippingPct, on - 1);
  return { onTrackPct: on, slippingPct: Math.max(0, slip) };
}

/** `starting`: nothing was due before today yet (a Monday, or a new grower), so there is nothing fair to judge. */
export type WeekStatus = 'starting' | 'on_track' | 'slipping' | 'behind';
export const WEEK_STATUSES: readonly WeekStatus[] = ['starting', 'on_track', 'slipping', 'behind'];

export interface WeekDay { day: DayKey; mark: DayMark; health: number | null; isToday: boolean }
export interface CareTally { key: CareGroup; done: number; due: number }
export interface MyWeek {
  days: WeekDay[];
  groups: CareTally[];
  done: number;
  due: number;
  status: WeekStatus;
  /** The day with the best snap health so far (index 0 = Monday); the latest one when two tie. */
  best: number | null;
  /** The mean of the days' snap health, over days with a snap only (an empty day is not a zero). */
  avg: number | null;
}

/** One care step on one plant on one day. The server keeps the log; the same step sent twice counts once. */
export interface CareRecord { growId: string; day: DayKey; task: string; done: boolean }

/** A week is 7 days; these caps keep a broken or hostile payload from costing more than a normal one. */
export const MAX_CARE_RECORDS = 2_000;
export const MAX_WEEK_CHECKINS = 500;

/**
 * This week so far. Snaps: one a day while a plant is growing; a frozen day was due and not snapped, a paused day was
 * not due. Today's steps count as due from the morning, so the ring shows what is left; the status looks only at the
 * days before today, so an unfinished today never reads as falling behind. Snap health by day is the day's mean.
 * One pass over each input: O(check-ins + care records).
 */
export function careWeek(i: {
  today: DayKey;
  marks: Readonly<Record<string, HistoryMark>>;
  /** Whether a snap is due today (any plant growing); today's snap is then due even before it is taken. */
  snapDueToday: boolean;
  checkIns: ReadonlyArray<{ day: DayKey; health: number }>;
  care: ReadonlyArray<CareRecord>;
  limits?: unknown;
}): MyWeek {
  const limits = clampWeekLimits(i.limits);
  const keys = weekOf(i.today);
  const index = new Map(keys.map((d, n) => [d, n]));
  const sum = new Array<number>(7).fill(0);
  const count = new Array<number>(7).fill(0);
  for (const c of i.checkIns.slice(-MAX_WEEK_CHECKINS)) {
    const n = index.get(c.day);
    if (n === undefined || c.day > i.today || typeof c.health !== 'number' || !Number.isFinite(c.health)) continue;
    sum[n]! += clamp100(c.health);
    count[n]!++;
  }
  const days: WeekDay[] = keys.map((day, n) => ({
    day,
    mark: day > i.today ? 'future' : i.marks[day] ?? 'none',
    health: count[n] ? Math.round(sum[n]! / count[n]!) : null,
    isToday: day === i.today,
  }));

  const tally = new Map<CareGroup, { done: number; due: number; pastDone: number; pastDue: number }>(
    CARE_GROUPS.map((g) => [g, { done: 0, due: 0, pastDone: 0, pastDue: 0 }]),
  );
  const add = (g: CareGroup, done: boolean, past: boolean) => {
    const t = tally.get(g)!;
    t.due++;
    if (done) t.done++;
    if (past) { t.pastDue++; if (done) t.pastDone++; }
  };
  for (const d of days) {
    if (d.mark === 'future') continue;
    const counted = d.mark === 'counted';
    const due = counted || d.mark === 'missed' || d.mark === 'frozen' || (d.isToday && i.snapDueToday);
    if (due) add('snap', counted, !d.isToday);
  }
  // The same step on the same plant and day is one item; done wins if any copy says done.
  const steps = new Map<string, { group: Exclude<CareGroup, 'snap'>; done: boolean; past: boolean }>();
  for (const r of i.care.slice(0, MAX_CARE_RECORDS)) {
    if (!r || typeof r.growId !== 'string' || typeof r.day !== 'string' || !index.has(r.day) || r.day > i.today) continue;
    const group = careGroupOf(r.task);
    if (!group) continue;
    const k = `${r.growId}|${r.day}|${r.task}`;
    const was = steps.get(k);
    steps.set(k, { group, done: r.done === true || !!was?.done, past: r.day < i.today });
  }
  for (const s of steps.values()) add(s.group, s.done, s.past);

  const groups = CARE_GROUPS.map((key) => { const t = tally.get(key)!; return { key, done: t.done, due: t.due }; });
  let pastDone = 0;
  let pastDue = 0;
  for (const t of tally.values()) { pastDone += t.pastDone; pastDue += t.pastDue; }
  // Whole-number comparison (done/due ≥ pct/100 as done × 100 ≥ pct × due): no rounding at the edges.
  const status: WeekStatus = pastDue === 0 ? 'starting'
    : pastDone * 100 >= limits.onTrackPct * pastDue ? 'on_track'
      : pastDone * 100 >= limits.slippingPct * pastDue ? 'slipping' : 'behind';

  let best: number | null = null;
  let total = 0;
  let withData = 0;
  for (let n = 0; n < days.length; n++) {
    const h = days[n]!.health;
    if (h === null) continue;
    total += h;
    withData++;
    if (best === null || h >= (days[best]!.health ?? -1)) best = n;
  }
  return {
    days, groups,
    done: groups.reduce((a, g) => a + g.done, 0),
    due: groups.reduce((a, g) => a + g.due, 0),
    status, best, avg: withData ? Math.round(total / withData) : null,
  };
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MARKS: readonly DayMark[] = ['counted', 'frozen', 'paused', 'missed', 'none', 'future'];
const whole = (n: unknown, max = 10_000): number | null => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max ? n : null);

/**
 * Reads the week from the server without trusting it: exactly 7 valid days, known groups only (others are skipped, so a
 * newer server can add one), done never above due, totals re-added here. Anything unusable gives null and the section hides.
 */
export function parseMyWeek(raw: unknown): MyWeek | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.days) || r.days.length !== 7) return null;
  const days: WeekDay[] = [];
  for (const x of r.days as unknown[]) {
    const d = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    if (typeof d.day !== 'string' || !DAY_RE.test(d.day)) return null;
    const mark = MARKS.includes(d.mark as DayMark) ? (d.mark as DayMark) : 'none';
    const health = typeof d.health === 'number' && Number.isFinite(d.health) ? clamp100(d.health) : null;
    days.push({ day: d.day, mark, health, isToday: d.isToday === true });
  }
  const groups: CareTally[] = [];
  for (const x of Array.isArray(r.groups) ? (r.groups as unknown[]).slice(0, 16) : []) {
    const g = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const due = whole(g.due);
    const done = whole(g.done);
    if (!CARE_GROUPS.includes(g.key as CareGroup) || due === null || done === null || groups.some((y) => y.key === g.key)) continue;
    groups.push({ key: g.key as CareGroup, due, done: Math.min(done, due) });
  }
  const best = whole(r.best, 6);
  const avg = typeof r.avg === 'number' && Number.isFinite(r.avg) ? clamp100(r.avg) : null;
  return {
    days, groups,
    done: groups.reduce((a, g) => a + g.done, 0),
    due: groups.reduce((a, g) => a + g.due, 0),
    status: WEEK_STATUSES.includes(r.status as WeekStatus) ? (r.status as WeekStatus) : 'starting',
    best: best !== null && days[best]!.health !== null ? best : null,
    avg,
  };
}

// ── My plants: when each one should be ready ────────────────────────────────────────────────────────────

/**
 * The harvest window as dates, from the plant's guide cycle (min to max days) and the day it is on: the first day it
 * could be ready and the last. Past the window, both are today (it is ready, or overdue). An honest range, not one
 * promised day; the plant page narrows it as snaps come in.
 */
export function readyWindow(plantId: PlantId, day: number, today: DayKey): { from: DayKey; to: DayKey } {
  const { min, max } = getPlant(plantId).cycle;
  const d = Number.isFinite(day) ? Math.max(1, Math.floor(day)) : 1;
  return { from: addDays(today, Math.max(0, min - d)), to: addDays(today, Math.max(0, max - d)) };
}

/** The mean snap health of one plant's snaps in the range; null with none. */
export function meanHealth(scores: readonly number[]): number | null {
  let total = 0;
  let n = 0;
  for (const s of scores) if (typeof s === 'number' && Number.isFinite(s)) { total += clamp100(s); n++; }
  return n ? Math.round(total / n) : null;
}
