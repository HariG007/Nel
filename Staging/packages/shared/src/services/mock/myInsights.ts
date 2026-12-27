/**
 * My insights (PRD 22.8.3, S57) for the preview. Both pages are built the same way from one set of records:
 * `previewInsights` from a steady sample grower (shown, clearly marked, to free and lapsed growers), and
 * `ownInsights` from the grower's own records (the mock's state stands in for the server's tables).
 * Every number goes through the pure rules in `domain/myInsights.ts`.
 */
import type { PlantId } from '../../domain/plants.ts';
import { addDays, daysBetween, type DayKey } from '../../domain/time.ts';
import { CHEER_REACTIONS, type CheerReaction } from '../../domain/watch.ts';
import { topPercent } from '../../domain/boards.ts';
import {
  gardenBalance, bestHour, bucket, bucketSum, calendarWeeks, compareFeeding, cumulative, gardenScore, harvestPace, HEALTH_LOW, hotWeatherDelta,
  hourCounts, longestRun, pct, perCheckIn, sortAttention, weekdayCounts, weekdayOf, windowDays, yieldTrend,
  type FinishedGrow, type HistoryMark, type InsightRange,
} from '../../domain/myInsights.ts';
import { cityWeatherDays } from './insights.ts';
import type { AttentionItem, MyInsights } from '../types.ts';

/** A small deterministic number from a string, 0 to 1. */
function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

/** A believable check-in time for a day (IST minutes): most between 7 and 8:40 am, some in the evening. */
export function sampleMinute(day: string): number {
  const r = hash01(day);
  return r < 0.55 ? 420 + Math.round(r * 100) : r < 0.85 ? 480 + Math.round(r * 40) : 1110 + Math.round(r * 60);
}

/**
 * A check-in photo's health, 0 to 100, for the preview (the server keeps the capture's trust and quality score):
 * mostly 66 to 96, with the odd dark or blurry day.
 */
export function sampleHealth(key: string, outcome?: 'pass' | 'soft_pass' | 'review'): number {
  const r = hash01(`h:${key}`);
  if (outcome === 'review') return 38 + Math.round(r * 18);
  if (outcome === 'soft_pass') return 58 + Math.round(r * 12);
  if (!outcome && hash01(`d:${key}`) < 0.09) return 40 + Math.round(r * 18);
  return 66 + Math.round(r * 30);
}

const MAX_POINTS = 14;
const MORNING = [420, 600] as const;

export interface CheckIn { day: DayKey; outcome: 'pass' | 'soft_pass' | 'review'; minute: number; health: number; plantId: PlantId }

/** Everything a page is built from, the same for the sample and the grower's own. */
interface Records {
  mode: MyInsights['mode'];
  lapsed: boolean;
  now: string;
  today: DayKey;
  range: InsightRange;
  streak: { current: number; longest: number };
  marks: Record<string, HistoryMark>;
  checkIns: CheckIn[];
  cheersByDay: Record<string, number>;
  reactions: Record<CheerReaction, number>;
  ledger: Array<{ day: DayKey; amount: number }>;
  credits: number;
  xp: number;
  finished: FinishedGrow[];
  plants: MyInsights['plants'];
  attention: AttentionItem[];
  city: string | null;
  rank: { history: number[]; rank: number; total: number } | null;
  followers: number[];
  followersNow: number;
}

/** One period's numbers: consistency, snap health, morning share, first-try share, check-ins, cheers, credits. */
function period(r: Records, days: readonly DayKey[]) {
  const set = new Set(days);
  const ins = r.checkIns.filter((c) => set.has(c.day));
  const counted = days.filter((d) => r.marks[d] === 'counted').length;
  const due = days.filter((d) => r.marks[d] === 'counted' || r.marks[d] === 'missed' || r.marks[d] === 'frozen').length;
  const health = ins.length ? Math.round(ins.reduce((s, c) => s + c.health, 0) / ins.length) : 0;
  const morning = pct(ins.filter((c) => c.minute >= MORNING[0] && c.minute < MORNING[1]).length, ins.length) ?? 0;
  return {
    ins,
    counted,
    consistency: pct(counted, due) ?? 0,
    health,
    morning,
    firstTry: pct(ins.filter((c) => c.outcome === 'pass').length, ins.length),
    cheers: days.reduce((s, d) => s + (r.cheersByDay[d] ?? 0), 0),
    earned: r.ledger.filter((e) => set.has(e.day) && e.amount > 0).reduce((s, e) => s + e.amount, 0),
    active: due > 0 || ins.length > 0,
  };
}

function monthKeys(today: DayKey, n: number): string[] {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y!, m! - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
}

/** Weather shortened to 14 points: each point keeps the day it starts on. */
function bucketDays(days: Array<{ day: DayKey; max: number; humidity: number }>) {
  if (days.length <= MAX_POINTS) return days;
  const size = Math.ceil(days.length / MAX_POINTS);
  const out: typeof days = [];
  for (let i = 0; i < days.length; i += size) {
    const run = days.slice(i, i + size);
    out.push({ day: run[0]!.day, max: Math.round(run.reduce((s, d) => s + d.max, 0) / run.length), humidity: Math.round(run.reduce((s, d) => s + d.humidity, 0) / run.length) });
  }
  return out;
}

function assemble(r: Records): MyInsights {
  const days = windowDays(r.today, r.range);
  const now = period(r, days);
  const prev = period(r, windowDays(r.today, r.range, 1));
  const dailySum = (f: (d: DayKey) => number) => bucketSum(days.map(f), MAX_POINTS);
  const byDay = new Map(r.checkIns.map((c) => [c.day, c]));

  const ordered = Object.keys(r.marks).sort();
  const rows = harvestPace(r.finished);
  const onTime = rows.filter((x) => x.pace !== 'late').length;

  // Credits earned and spent per week, the last 8 weeks, Monday first.
  const start = addDays(r.today, -weekdayOf(r.today) - 7 * 7);
  const weeks = Array.from({ length: 8 }, (_, w) => {
    const from = addDays(start, w * 7);
    const inWeek = r.ledger.filter((e) => { const n = daysBetween(from, e.day); return n >= 0 && n < 7; });
    return {
      start: from,
      earned: inWeek.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0),
      spent: -inWeek.filter((e) => e.amount < 0).reduce((s, e) => s + e.amount, 0),
    };
  });

  const weather = r.city ? cityWeatherDays(r.city, days) : null;
  const allCheers = Object.values(r.cheersByDay).reduce((a, b) => a + b, 0);
  const perIn = perCheckIn(allCheers, r.checkIns.filter((c) => c.outcome !== 'review').length);
  const kpi = (value: number, before: number | null, series: number[]) => ({ value, prev: prev.active ? before : null, series });

  return {
    mode: r.mode,
    lapsed: r.lapsed,
    asOf: r.now,
    range: r.range,
    score: { value: gardenScore(now), prev: prev.active ? gardenScore(prev) : null, consistency: now.consistency, health: now.health, morning: now.morning },
    attention: sortAttention(r.attention),
    kpis: {
      checkIns: kpi(now.ins.length, prev.ins.length, dailySum((d) => (byDay.has(d) ? 1 : 0))),
      health: kpi(now.health, prev.ins.length ? prev.health : null, bucket(now.ins.map((c) => c.health), MAX_POINTS)),
      cheers: kpi(now.cheers, prev.cheers, dailySum((d) => r.cheersByDay[d] ?? 0)),
      credits: kpi(now.earned, prev.earned, dailySum((d) => r.ledger.filter((e) => e.day === d && e.amount > 0).reduce((s, e) => s + e.amount, 0))),
    },
    streak: {
      current: r.streak.current,
      longest: Math.max(r.streak.longest, r.streak.current, longestRun(ordered.map((d) => r.marks[d]!))),
      weeks: calendarWeeks(r.marks, r.today),
      counted: ordered.filter((d) => r.marks[d] === 'counted').length,
    },
    rhythm: now.ins.length
      ? { byWeekday: weekdayCounts(now.ins.map((c) => c.day)), byHour: hourCounts(now.ins.map((c) => c.minute)), best: bestHour(now.ins.map((c) => c.minute)) }
      : null,
    health: now.ins.length
      ? { dots: now.ins.slice(-40).map((c) => ({ day: c.day, score: c.health, plantId: c.plantId })), below: now.ins.filter((c) => c.health < HEALTH_LOW).length, avg: now.health }
      : null,
    balance: gardenBalance({
      consistency: now.consistency, health: now.health, morning: now.morning, onTimePct: rows.length ? pct(onTime, rows.length) : null,
      perCheckIn: perIn, plantTypes: new Set([...r.finished.map((f) => f.plantId), ...r.plants.map((p) => p.plantId)]).size,
    }),
    plants: r.plants,
    harvests: rows.length ? { rows, onTime, yields: yieldTrend(r.finished) } : null,
    feeding: r.finished.length ? compareFeeding(r.finished) : null,
    weather: r.city && weather ? { city: r.city, days: bucketDays(weather), ...hotWeatherDelta(r.finished) } : null,
    rank: r.rank ? { ...r.rank, months: monthKeys(r.today, r.rank.history.length), topPercent: topPercent(r.rank.rank, r.rank.total) } : null,
    money: { weeks, xpNow: r.xp, creditsNow: r.credits },
    watchers: { perCheckIn: perIn, cheers: allCheers, reactions: r.reactions, followers: r.followers, followersNow: r.followersNow },
  };
}

// ── The sample (free and lapsed growers) ──────────────────────────────────────

const g = (growId: string, plantId: PlantId, outcome: FinishedGrow['outcome'], days: number, endedAgo: number, fertiliser: FinishedGrow['fertiliser'], amount: FinishedGrow['amount'], hotShare: number) =>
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
const SAMPLE_PLANTS: PlantId[] = ['radish', 'methi', 'coriander'];

export function previewInsights(today: DayKey, lapsed: boolean, now: string, range: InsightRange): MyInsights {
  // Six months of a steady grower: a few misses, a 3-day pause and some freezes, and a run up to today.
  const marks: Record<string, HistoryMark> = {};
  const misses = new Set([11, 19, 25, 47, 96, 131]);
  const freezes = new Set([33, 61, 110]);
  for (let i = 0; i < 182; i++) {
    const day = addDays(today, -i);
    marks[day] = misses.has(i) ? 'missed' : freezes.has(i) ? 'frozen' : i >= 52 && i <= 54 ? 'paused' : 'counted';
  }
  let current = 0;
  for (let i = 0; marks[addDays(today, -i)] === 'counted'; i++) current++;
  const counted = Object.keys(marks).filter((d) => marks[d] === 'counted').sort();
  const checkIns: CheckIn[] = counted.map((day) => {
    const health = sampleHealth(day);
    return { day, outcome: health >= 70 ? 'pass' : health >= 58 ? 'soft_pass' : 'review', minute: sampleMinute(day), health, plantId: SAMPLE_PLANTS[Math.floor(hash01(`p:${day}`) * 3)]! };
  });
  const cheersByDay: Record<string, number> = {};
  for (const d of counted) cheersByDay[d] = 2 + Math.floor(hash01(`c:${d}`) * 5) + (daysBetween(d, today) < 30 ? 1 : 0);
  const ledger: Records['ledger'] = [];
  for (const d of counted) ledger.push({ day: d, amount: 2 + (hash01(`k:${d}`) < 0.2 ? 3 : 0) });
  for (const ago of [6, 18, 30, 44, 66, 80]) ledger.push({ day: addDays(today, -ago), amount: 25 }); // harvests
  for (const ago of [12, 40, 73]) ledger.push({ day: addDays(today, -ago), amount: -30 }); // Freezes bought
  ledger.push({ day: addDays(today, -26), amount: -100 }); // an early unlock
  ledger.push({ day: addDays(today, -9), amount: -30 }); // a Freeze gifted
  return assemble({
    mode: 'preview', lapsed, now, today, range,
    streak: { current, longest: 0 },
    marks, checkIns, cheersByDay,
    reactions: { heart: 55, adore: 96, amazing: 88, bravo: 71, aww: 24 },
    ledger, credits: 360, xp: 2630,
    finished: SAMPLE_GROWS.map(({ endedAgo, ...x }) => ({ ...x, endedOn: addDays(today, -endedAgo) })),
    plants: [
      { growId: null, plantId: 'radish', day: 8, total: 8, status: 'ready' },
      { growId: null, plantId: 'methi', day: 4, total: 8, status: 'growing' },
      { growId: null, plantId: 'coriander', day: 12, total: 30, status: 'growing' },
    ],
    attention: [
      { kind: 'harvest_ready', growId: null, plantId: 'radish', n: 0 },
      { kind: 'low_health', growId: null, plantId: 'methi', n: 2 },
      { kind: 'missed', growId: null, plantId: 'coriander', n: 1 },
    ],
    city: 'Bengaluru',
    rank: { history: [24, 19, 15, 11, 9], rank: 9, total: 140 },
    followers: cumulative([6, 9, 7, 12, 10, 14, 11, 16], 20), followersNow: 105,
  });
}

// ── The grower's own page ─────────────────────────────────────────────────────

export interface OwnInput {
  today: DayKey;
  now: string;
  range: InsightRange;
  streak: { current: number; longest: number };
  /** First day any plant was on Nel: days before it are blank, not missed. */
  since: DayKey | null;
  checkIns: CheckIn[];
  pausedDays: readonly DayKey[];
  frozenDays: readonly DayKey[];
  finished: FinishedGrow[];
  plants: MyInsights['plants'];
  attention: AttentionItem[];
  city: string | null;
  rank: { rank: number; total: number } | null;
  xp: number;
  ledger: Array<{ at: string; amount: number }>;
  credits: number;
  /** Cheers on the grower's plants by the day they came in, and by kind. */
  cheersByDay: Record<string, number>;
  reactions: Record<CheerReaction, number>;
  followers: number;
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
  return assemble({
    mode: 'own', lapsed: false, now: i.now, today: i.today, range: i.range,
    streak: i.streak, marks, checkIns: i.checkIns, cheersByDay: i.cheersByDay, reactions: i.reactions,
    ledger: i.ledger.map((e) => ({ day: e.at.slice(0, 10), amount: e.amount })), credits: i.credits, xp: i.xp,
    finished: i.finished, plants: i.plants, attention: i.attention, city: i.city,
    rank: i.rank ? { history: [i.rank.rank], rank: i.rank.rank, total: i.rank.total } : null,
    followers: [i.followers], followersNow: i.followers,
  });
}

export const emptyReactions = (): Record<CheerReaction, number> => Object.fromEntries(CHEER_REACTIONS.map((k) => [k, 0])) as Record<CheerReaction, number>;
