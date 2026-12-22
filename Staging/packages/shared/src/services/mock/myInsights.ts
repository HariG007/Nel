/**
 * My insights (PRD 22.8.3, S57) for the preview. `previewInsights` is the clearly-marked sample a free or lapsed
 * grower sees; `ownInsights` builds the real page from the grower's own records (the mock's state stands in for the
 * server's tables). Both go through the same pure rules in `domain/myInsights.ts`.
 */
import type { PlantId, FertiliserChoice } from '../../domain/plants.ts';
import { addDays, daysBetween, type DayKey } from '../../domain/time.ts';
import type { HarvestAmount } from '../../domain/harvest.ts';
import {
  bestHour, CALENDAR_WEEKS, calendarWeeks, compareFeeding, cumulative, harvestPace, hotWeatherDelta, longestRun, pct, perCheckIn,
  weekdayCounts, weekdayOf, yieldTrend, type FinishedGrow, type HistoryMark,
} from '../../domain/myInsights.ts';
import { topPercent } from '../../domain/boards.ts';
import type { MyInsights } from '../types.ts';

/** A small deterministic number from a string, 0 to 1. */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

/** A believable morning check-in time for a day (IST minutes), most between 7 and 8:30 am. */
export function sampleMinute(day: string): number {
  const r = hash01(day);
  return r < 0.55 ? 420 + Math.round(r * 100) : r < 0.85 ? 480 + Math.round(r * 40) : 1110 + Math.round(r * 60);
}

/** Weekly values over the last `weeks` weeks, oldest first, from per-day values. */
function weekly<T>(days: readonly DayKey[], today: DayKey, weeks: number, f: (inWeek: DayKey[]) => T): T[] {
  const start = addDays(today, -weekdayOf(today) - (weeks - 1) * 7);
  return Array.from({ length: weeks }, (_, w) => {
    const from = addDays(start, w * 7);
    return f(days.filter((d) => { const n = daysBetween(from, d); return n >= 0 && n < 7; }));
  });
}

// ── The sample (free and lapsed growers) ──────────────────────────────────────

const g = (growId: string, plantId: PlantId, outcome: FinishedGrow['outcome'], days: number, endedAgo: number, fertiliser: FertiliserChoice, amount: HarvestAmount | null, hotShare: number) =>
  ({ growId, plantId, outcome, days, endedAgo, fertiliser, amount, hotShare });

const SAMPLE_GROWS = [
  g('s1', 'mustard', 'harvested', 10, 80, 'later', 'little', 0.7),
  g('s2', 'radish', 'harvested', 8, 66, 'natural', 'bowl', 0.6),
  g('s3', 'methi', 'failed', 5, 58, 'later', null, 0.8),
  g('s4', 'sunflower', 'harvested', 9, 44, 'natural', 'bowl', 0.2),
  g('s5', 'mustard', 'harvested', 8, 30, 'natural', 'lots', 0.1),
  g('s6', 'radish', 'harvested', 8, 18, 'artificial', 'bowl', 0.1),
  g('s7', 'methi', 'harvested', 9, 6, 'artificial', 'lots', 0.0),
];

export function previewInsights(today: DayKey, lapsed: boolean, now: string): MyInsights {
  // 12 weeks of a steady grower: two misses, a 3-day pause and two freezes, and an 18-day run to today.
  const marks: Record<string, HistoryMark> = {};
  for (let i = 0; i < 84; i++) {
    const day = addDays(today, -i);
    marks[day] = i === 19 || i === 47 ? 'missed' : i === 33 || i === 61 ? 'frozen' : i >= 52 && i <= 54 ? 'paused' : 'counted';
  }
  const ordered = Object.keys(marks).sort();
  let current = 0;
  for (let i = 0; marks[addDays(today, -i)] === 'counted'; i++) current++;
  const counted = ordered.filter((d) => marks[d] === 'counted');
  const finished: FinishedGrow[] = SAMPLE_GROWS.map(({ endedAgo, ...x }) => ({ ...x, endedOn: addDays(today, -endedAgo) }));
  const rows = harvestPace(finished);
  return {
    mode: 'preview',
    lapsed,
    asOf: now,
    streak: { current, longest: longestRun(ordered.map((d) => marks[d]!)), weeks: calendarWeeks(marks, today), counted: counted.length },
    rhythm: { byWeekday: weekdayCounts(counted), best: bestHour(counted.map(sampleMinute)), firstTryPct: 92, firstTryWeekly: [84, 88, 86, 90, 93, 91, 95, 92] },
    harvests: { rows, onTime: rows.filter((r) => r.pace !== 'late').length, yields: yieldTrend(finished) },
    feeding: compareFeeding(finished),
    weather: { city: 'Bengaluru', ...hotWeatherDelta(finished) },
    rank: { history: [24, 19, 15, 11, 9], rank: 9, total: 140, topPercent: topPercent(9, 140) },
    progress: { xp: cumulative([120, 160, 140, 210, 180, 240, 220, 260], 900), credits: cumulative([20, 35, -100, 40, 45, 30, 60, 50], 180), xpNow: 2630, creditsNow: 360 },
    watchers: { perCheckIn: perCheckIn(310, 74), cheers: 310, followers: cumulative([6, 9, 7, 12, 10, 14, 11, 16], 20), followersNow: 105 },
  };
}

// ── The grower's own page ─────────────────────────────────────────────────────

export interface OwnInput {
  today: DayKey;
  now: string;
  streak: { current: number; longest: number };
  /** First day any plant was on Nel: days before it are blank, not missed. */
  since: DayKey | null;
  /** Each check-in day with its outcome and IST minute. */
  checkIns: Array<{ day: DayKey; outcome: 'pass' | 'soft_pass' | 'review'; minute: number }>;
  pausedDays: readonly DayKey[];
  frozenDays: readonly DayKey[];
  finished: FinishedGrow[];
  city: string | null;
  rank: { rank: number; total: number } | null;
  xp: number;
  ledger: Array<{ at: string; amount: number }>;
  credits: number;
  cheers: number;
  followers: number;
}

export function calendarSpan(since: DayKey | null, today: DayKey): number {
  if (!since) return 5;
  const weeks = Math.ceil((daysBetween(since, today) + 1 + (6 - weekdayOf(today))) / 7);
  return Math.min(CALENDAR_WEEKS, Math.max(5, weeks));
}

export function ownInsights(i: OwnInput): MyInsights {
  const counted = [...new Set(i.checkIns.filter((c) => c.outcome !== 'review').map((c) => c.day))].sort();
  const marks: Record<string, HistoryMark> = {};
  if (i.since) {
    for (let d = i.since; daysBetween(d, i.today) > 0; d = addDays(d, 1)) marks[d] = 'missed';
  }
  for (const d of i.pausedDays) if (i.since && d >= i.since && d <= i.today) marks[d] = 'paused';
  for (const d of i.frozenDays) marks[d] = 'frozen';
  for (const d of counted) marks[d] = 'counted';

  const firstTry = i.checkIns.filter((c) => c.outcome === 'pass');
  const days = i.checkIns.map((c) => c.day);
  const firstTryWeekly = weekly(days, i.today, 8, (inWeek) => {
    const n = i.checkIns.filter((c) => inWeek.includes(c.day));
    return n.length ? pct(n.filter((c) => c.outcome === 'pass').length, n.length) : null;
  }).filter((v): v is number => v !== null);

  const rows = harvestPace(i.finished);
  const xpWeeks = weekly(counted, i.today, 8, (w) => w.length);
  const perDayXp = counted.length ? i.xp / counted.length : 0;
  const xpStart = Math.max(0, i.xp - Math.round(xpWeeks.reduce((s, n) => s + n, 0) * perDayXp));
  const creditStart = i.credits - i.ledger.filter((e) => daysBetween(addDays(i.today, -weekdayOf(i.today) - 49), e.at.slice(0, 10)) >= 0).reduce((s, e) => s + e.amount, 0);
  const creditWeeks = weekly(i.ledger.map((e) => e.at.slice(0, 10)), i.today, 8, (w) => i.ledger.filter((e) => w.includes(e.at.slice(0, 10))).reduce((s, e) => s + e.amount, 0));

  return {
    mode: 'own',
    lapsed: false,
    asOf: i.now,
    // A new grower sees the weeks since their first plant (at least 5), not 12 weeks of blanks.
    streak: { current: i.streak.current, longest: Math.max(i.streak.longest, i.streak.current), weeks: calendarWeeks(marks, i.today, calendarSpan(i.since, i.today)), counted: counted.length },
    rhythm: i.checkIns.length
      ? { byWeekday: weekdayCounts(counted), best: bestHour(i.checkIns.map((c) => c.minute)), firstTryPct: pct(firstTry.length, i.checkIns.length), firstTryWeekly }
      : null,
    harvests: rows.length ? { rows, onTime: rows.filter((r) => r.pace !== 'late').length, yields: yieldTrend(i.finished) } : null,
    feeding: i.finished.length ? compareFeeding(i.finished) : null,
    weather: i.city ? { city: i.city, ...hotWeatherDelta(i.finished) } : null,
    rank: i.rank ? { history: [i.rank.rank], rank: i.rank.rank, total: i.rank.total, topPercent: topPercent(i.rank.rank, i.rank.total) } : null,
    progress: { xp: cumulative(xpWeeks.map((n) => Math.round(n * perDayXp)), xpStart), credits: cumulative(creditWeeks, creditStart), xpNow: i.xp, creditsNow: i.credits },
    watchers: { perCheckIn: perCheckIn(i.cheers, counted.length), cheers: i.cheers, followers: [i.followers], followersNow: i.followers },
  };
}
