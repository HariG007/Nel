/**
 * The streak calendar (founder, 27 Dec 2026, after the Cult reference): a month of the grower's days, one row per week,
 * Monday first. Pure rules on IST day keys; the server sends the days (StreakLog), the app only lays them out.
 */

import { addDays, type DayKey } from './time.ts';
import { weekdayOf } from './myInsights.ts';

/** The days the streak engine recorded, bounded by the server (STREAK_LOG_DAYS). */
export interface StreakLog {
  /** Days with a counted snap (pass or soft pass). */
  done: readonly DayKey[];
  /** Days a Freeze covered. */
  frozen: readonly DayKey[];
  /** Missed days repaired with rewarded videos (founder, 29 Dec 2026). Absent in old logs. */
  repaired?: readonly DayKey[];
  /** Days a pause protected (travel or weather). */
  paused: readonly DayKey[];
  /** The first day the streak could count (the first ever snap); null before it. */
  since: DayKey | null;
}

/** How far back the server keeps the day log, and so how far back the calendar can go. */
export const STREAK_LOG_DAYS = 400;

/**
 * One day: `done` a counted snap, `frozen` a Freeze, `repaired` repaired with videos, `paused` a pause, `missed` none of those, `today` not snapped yet
 * today, `future` after today, `before` before the first snap (nothing to show).
 */
export type StreakDayState = 'done' | 'frozen' | 'repaired' | 'paused' | 'missed' | 'today' | 'future' | 'before';

export interface StreakCalDay {
  day: DayKey;
  /** Day of the month, 1 to 31. */
  date: number;
  state: StreakDayState;
  today: boolean;
}

/** Days that keep the streak alive: they join into one band on the calendar. */
export const KEEPS_STREAK: ReadonlySet<StreakDayState> = new Set(['done', 'frozen', 'repaired', 'paused']);

export interface StreakMonth {
  /** "2026-12" */
  month: string;
  /** Weeks, Monday first; slots outside the month are null. */
  weeks: Array<Array<StreakCalDay | null>>;
  /** Per week, the [from, to] columns of each run of days that kept the streak. */
  runs: Array<Array<[number, number]>>;
  counts: { done: number; frozen: number; repaired: number; paused: number; missed: number };
  /** The months either side the calendar may go to, or null at the ends (the first snap's month, this month). */
  prev: string | null;
  next: string | null;
}

/** "2026-12" for a day key. */
export function monthOf(day: DayKey): string {
  return day.slice(0, 7);
}

/** The month `n` months from "2026-12" ("2027-01" for 1). */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

function daysIn(month: string): number {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** A well-formed "YYYY-MM" key; anything else is treated as this month. */
function validMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

/** The earliest month the calendar shows: the first snap's month, never before the server's log window. */
export function firstMonth(log: StreakLog, today: DayKey): string {
  const floor = monthOf(addDays(today, -(STREAK_LOG_DAYS - 1)));
  const first = log.since ? monthOf(log.since) : monthOf(today);
  return first < floor ? floor : first > monthOf(today) ? monthOf(today) : first;
}

type DaySets = { done: ReadonlySet<DayKey>; frozen: ReadonlySet<DayKey>; repaired?: ReadonlySet<DayKey>; paused: ReadonlySet<DayKey> };
const setsOf = (log: StreakLog): DaySets => ({ done: new Set(log.done), frozen: new Set(log.frozen), repaired: new Set(log.repaired ?? []), paused: new Set(log.paused) });

/** One day's state. A snap counts first, then a Freeze, a repair, a pause; a day after the first snap with none is missed. */
export function streakDayState(day: DayKey, today: DayKey, sets: DaySets, since: DayKey | null): StreakDayState {
  if (day > today) return 'future';
  if (sets.done.has(day)) return 'done';
  if (day === today) return sets.frozen.has(day) ? 'frozen' : sets.paused.has(day) ? 'paused' : 'today';
  if (sets.frozen.has(day)) return 'frozen';
  if (sets.repaired?.has(day)) return 'repaired';
  if (sets.paused.has(day)) return 'paused';
  if (!since || day < since) return 'before';
  return 'missed';
}

/** Runs of streak-keeping days within one week row, as [from, to] columns. */
function runsOf(row: Array<StreakCalDay | null>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let from = -1;
  row.forEach((d, i) => {
    const keeps = !!d && KEEPS_STREAK.has(d.state);
    if (keeps && from < 0) from = i;
    if (!keeps && from >= 0) { out.push([from, i - 1]); from = -1; }
  });
  if (from >= 0) out.push([from, row.length - 1]);
  // A lone day is a circle of its own, not a band.
  return out.filter(([a, b]) => b > a);
}

/**
 * The month as weeks. A month key outside the calendar's range (before the first snap's month, after this month, or
 * malformed) is clamped into it, so a stale or tampered key can never show an empty or future month.
 */
export function streakMonth(x: { month: string; today: DayKey; log: StreakLog }): StreakMonth {
  const first = firstMonth(x.log, x.today);
  const last = monthOf(x.today);
  const month = !validMonth(x.month) ? last : x.month < first ? first : x.month > last ? last : x.month;
  const sets = setsOf(x.log);
  const start = `${month}-01`;
  const lead = weekdayOf(start);
  const n = daysIn(month);
  const counts = { done: 0, frozen: 0, repaired: 0, paused: 0, missed: 0 };
  const cells: Array<StreakCalDay | null> = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= n; d++) {
    const day = `${month}-${String(d).padStart(2, '0')}`;
    const state = streakDayState(day, x.today, sets, x.log.since);
    if (state === 'done' || state === 'frozen' || state === 'repaired' || state === 'paused' || state === 'missed') counts[state] += 1;
    cells.push({ day, date: d, state, today: day === x.today });
  }
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<StreakCalDay | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return {
    month,
    weeks,
    runs: weeks.map(runsOf),
    counts,
    prev: month > first ? addMonths(month, -1) : null,
    next: month < last ? addMonths(month, 1) : null,
  };
}

/** This week, Monday to Sunday, for the strip under the streak's number. */
export function streakThisWeek(x: { today: DayKey; log: StreakLog }): { days: StreakCalDay[]; runs: Array<[number, number]> } {
  const sets = setsOf(x.log);
  const monday = addDays(x.today, -weekdayOf(x.today));
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    return { day, date: Number(day.slice(8, 10)), state: streakDayState(day, x.today, sets, x.log.since), today: day === x.today };
  });
  return { days, runs: runsOf(days) };
}

/** What the Garden's streak pill shows: lit once today is safe (snapped, frozen or paused), ash until then. */
export type StreakFlame = 'lit' | 'waiting' | 'resting' | 'out';
export function streakFlame(x: { current: number; snappedToday: boolean; protectedToday: boolean }): StreakFlame {
  if (x.snappedToday) return 'lit';
  if (x.protectedToday) return 'resting';
  return x.current > 0 ? 'waiting' : 'out';
}
