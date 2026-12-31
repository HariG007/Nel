/**
 * Grower streak engine (PRD 5.2, 5.5, 16.4). Pure functions on server time (IST).
 *
 * - Streak = consecutive IST days with at least one valid check-in on any active plant.
 * - Several check-ins on the same day count once (idempotent).
 * - Missed day: a Freeze is used automatically if available, otherwise the streak resets to 0. One free Freeze
 *   arrives each IST month (held at most one); a break can be repaired with 2 rewarded videos within 48 hours,
 *   once a week (founder, 29 Dec 2026). Freezes are never bought or gifted.
 *   The plant itself stays alive and keeps counting toward harvest.
 * - Slow crops (all active plants over 21 days): a check-in at least every 2 days keeps the streak.
 * - Protected days (pause for travel, rest day after harvest, 48 hours to restart after a failed crop,
 *   server outage grace) are neutral: they neither count nor break the streak.
 * - Comeback bonus: a check-in within 24 hours after a reset.
 * - Longest streak is always kept.
 * - Evaluation is lazy and idempotent: it runs before every check-in and in the 00:05 IST job,
 *   so the order of the two never matters.
 */

import { addDays, daysBetween, dayRange, hoursBetween, istDayKey, istStartOfDay, type DayKey } from './time.ts';

export interface StreakState {
  current: number;
  longest: number;
  freezes: number;
  lastCheckInDay: DayKey | null;
  /** Last day already evaluated for misses. */
  evaluatedThrough: DayKey | null;
  /** Consecutive unprotected empty days since the last check-in or the last miss. */
  emptyRun: number;
  /** Instant the last reset took effect (IST midnight after the missed day). */
  lastResetAt: string | null;
  comebackClaimed: boolean;
  frozenDays: DayKey[];
  /** Missed days repaired with rewarded videos: they keep the streak, like a Freeze. */
  repairedDays: DayKey[];
}

export const newStreak = (freezes = 0): StreakState => ({
  current: 0, longest: 0, freezes, lastCheckInDay: null, evaluatedThrough: null,
  emptyRun: 0, lastResetAt: null, comebackClaimed: false, frozenDays: [], repairedDays: [],
});

export interface StreakContext {
  /** 1 normally, 2 when every active plant is a slow crop. */
  allowedGap: 1 | 2;
  protectedDays: ReadonlySet<DayKey>;
}

export const defaultContext: StreakContext = { allowedGap: 1, protectedDays: new Set() };

export type StreakEvent =
  | { type: 'freeze_used'; day: DayKey }
  | { type: 'reset'; day: DayKey; lost: number };

/** Apply misses for every day after the last evaluation up to and including `through`. */
export function evaluateThrough(state: StreakState, through: DayKey, ctx: StreakContext = defaultContext): { state: StreakState; events: StreakEvent[] } {
  const s: StreakState = { ...state, frozenDays: [...state.frozenDays], repairedDays: [...(state.repairedDays ?? [])] };
  const events: StreakEvent[] = [];
  if (!s.lastCheckInDay) return { state: { ...s, evaluatedThrough: through }, events };
  const start = s.evaluatedThrough && daysBetween(s.lastCheckInDay, s.evaluatedThrough) >= 0
    ? addDays(s.evaluatedThrough, 1)
    : addDays(s.lastCheckInDay, 1);
  if (daysBetween(start, through) < 0) return { state: s, events };

  for (const d of dayRange(start, through)) {
    if (ctx.protectedDays.has(d)) continue;
    s.emptyRun += 1;
    if (s.emptyRun < ctx.allowedGap) continue;
    s.emptyRun = 0;
    if (s.current === 0) continue; // nothing to protect, keep freezes
    if (s.freezes > 0) {
      s.freezes -= 1;
      s.frozenDays.push(d);
      events.push({ type: 'freeze_used', day: d });
    } else {
      events.push({ type: 'reset', day: d, lost: s.current });
      s.current = 0;
      s.lastResetAt = istStartOfDay(addDays(d, 1)).toISOString();
      s.comebackClaimed = false;
    }
  }
  s.evaluatedThrough = through;
  return { state: s, events };
}

export interface CheckInResult {
  state: StreakState;
  counted: boolean; // false when it was a second check-in the same day
  day: DayKey;
  comeback: boolean;
  events: StreakEvent[];
}

/** Record a valid check-in captured at server time `at`. */
export function recordCheckIn(state: StreakState, at: Date, ctx: StreakContext = defaultContext): CheckInResult {
  const day = istDayKey(at);
  if (state.lastCheckInDay && daysBetween(state.lastCheckInDay, day) < 0) {
    throw new Error('Check-ins must be recorded in time order');
  }
  const ev = evaluateThrough(state, addDays(day, -1), ctx);
  const s = ev.state;
  if (s.lastCheckInDay === day) return { state: s, counted: false, day, comeback: false, events: ev.events };

  const comeback = !!s.lastResetAt && !s.comebackClaimed && hoursBetween(new Date(s.lastResetAt), at) >= 0 && hoursBetween(new Date(s.lastResetAt), at) <= 24;
  const current = s.current + 1;
  return {
    state: {
      ...s,
      current,
      longest: Math.max(s.longest, current),
      lastCheckInDay: day,
      evaluatedThrough: addDays(day, -1), // the next evaluation starts the day after this check-in
      emptyRun: 0,
      comebackClaimed: comeback ? true : s.comebackClaimed,
    },
    counted: true,
    day,
    comeback,
    events: ev.events,
  };
}

export function addFreezes(state: StreakState, n: number): StreakState {
  if (!Number.isInteger(n) || n <= 0) throw new Error('Freezes to add must be a positive whole number');
  return { ...state, freezes: Math.min(FREEZE_CAP, state.freezes + n) };
}

/** Context for a grower's active plants: the gap is 2 only if every active plant is a slow crop. */
export function contextFor(activeSlow: readonly boolean[], protectedDays: Iterable<DayKey> = []): StreakContext {
  const allSlow = activeSlow.length > 0 && activeSlow.every(Boolean);
  return { allowedGap: allSlow ? 2 : 1, protectedDays: new Set(protectedDays) };
}

/** Is the streak at risk today (no check-in yet and today would be a counted miss)? Used for the evening banner. */
export function atRiskToday(state: StreakState, now: Date, ctx: StreakContext = defaultContext): boolean {
  const today = istDayKey(now);
  if (state.current === 0 || state.lastCheckInDay === today || ctx.protectedDays.has(today)) return false;
  const ev = evaluateThrough(state, addDays(today, -1), ctx).state;
  if (ev.current === 0) return false;
  return ev.emptyRun + 1 >= ctx.allowedGap;
}

/** Offline snaps count for the day they were captured if they reach the server within 12 hours (PRD 16.4). */
export const OFFLINE_LIMIT_HOURS = 12;

export function acceptQueuedSnap(capturedAt: Date, receivedAt: Date): { ok: true; day: DayKey } | { ok: false; reason: 'too_late' | 'from_future' } {
  const h = hoursBetween(capturedAt, receivedAt);
  if (h < -5 / 60) return { ok: false, reason: 'from_future' }; // allow 5 minutes of clock skew
  if (h > OFFLINE_LIMIT_HOURS) return { ok: false, reason: 'too_late' };
  return { ok: true, day: istDayKey(capturedAt) };
}

/** Pause for travel: up to 3 days per crop, once per crop, requested before it starts (PRD 2.4, 5.2). */
export const MAX_PAUSE_DAYS = 3;

export function planPause(opts: { alreadyUsed: boolean; days: number; startDay: DayKey; today: DayKey }): { ok: true; days: DayKey[] } | { ok: false; reason: 'used' | 'too_long' | 'invalid' | 'past' } {
  if (opts.alreadyUsed) return { ok: false, reason: 'used' };
  if (!Number.isInteger(opts.days) || opts.days < 1) return { ok: false, reason: 'invalid' };
  if (opts.days > MAX_PAUSE_DAYS) return { ok: false, reason: 'too_long' };
  if (daysBetween(opts.today, opts.startDay) < 0) return { ok: false, reason: 'past' };
  return { ok: true, days: dayRange(opts.startDay, addDays(opts.startDay, opts.days - 1)) };
}

/** Pause covers the whole garden and the streak, so it is allowed only while no growing crop has used its pause. */
export function canPause(active: ReadonlyArray<{ pauseUsed: boolean }>): 'ok' | 'used' | 'no_plants' {
  if (active.length === 0) return 'no_plants';
  return active.some((g) => g.pauseUsed) ? 'used' : 'ok';
}

/** Ending a pause early gives back today and the days after it; days already behind stay protected. */
export function pauseAfterResume(paused: readonly DayKey[], today: DayKey): DayKey[] {
  return paused.filter((d) => daysBetween(d, today) > 0);
}

/**
 * Streak Freezes (PRD 5.2, 16.4; founder, 29 Dec 2026): used on their own on a missed day. One free Freeze arrives
 * each IST calendar month and they never stack: a grower holds at most one. Not bought with credits, not gifted.
 */
export const FREEZE_CAP = 1;

/**
 * This month's Freeze: the first time a grower is seen in a new IST month, one arrives if they hold none. Idempotent
 * within a month; a recorded month later than today (a skewed clock) grants nothing.
 */
export function monthlyFreeze(x: { freezes: number; grantedMonth: string | null }, today: DayKey): { freezes: number; grantedMonth: string; granted: boolean } {
  const month = today.slice(0, 7);
  const held = Math.max(0, Math.min(FREEZE_CAP, Number.isFinite(x.freezes) ? Math.floor(x.freezes) : 0));
  if (x.grantedMonth !== null && x.grantedMonth >= month) return { freezes: held, grantedMonth: x.grantedMonth, granted: false };
  if (held >= FREEZE_CAP) return { freezes: held, grantedMonth: month, granted: false };
  return { freezes: FREEZE_CAP, grantedMonth: month, granted: true };
}

/** The IST day the next monthly Freeze can arrive: the 1st of next month. */
export function nextFreezeOn(today: DayKey): DayKey {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-01`;
}

// ── Repair a broken streak with rewarded videos (founder, 29 Dec 2026) ─────────────────────────────────────

/** Videos to watch, all the way through, to repair a break. */
export const REPAIR_ADS = 2;
/** Hours after the break (IST midnight after the missed day) the repair stays open. */
export const REPAIR_WINDOW_HOURS = 48;
/** At most one repair in this many days. */
export const REPAIR_EVERY_DAYS = 7;

/** The last break: how long the streak was, the day that was missed, and when the reset took effect. */
export interface StreakBreak { lost: number; missedDay: DayKey; at: string }

export type RepairCheck =
  | { ok: true; lost: number; missedDay: DayKey; until: string }
  | { ok: false; reason: 'none' | 'expired' | 'missed_more' | 'weekly'; nextOn?: DayKey };

/**
 * Can this break be repaired now? Only a streak that broke on one missed day, within REPAIR_WINDOW_HOURS of the
 * reset, with every day since (up to yesterday) snapped or protected, and no repair in the last REPAIR_EVERY_DAYS.
 */
export function repairCheck(x: {
  lastBreak: StreakBreak | null;
  lastRepairOn: DayKey | null;
  /** IST days with a counted check-in since the break (any older ones may be left out). */
  checkedDays: ReadonlySet<DayKey>;
  protectedDays: ReadonlySet<DayKey>;
}, now: Date): RepairCheck {
  const b = x.lastBreak;
  if (!b || !Number.isInteger(b.lost) || b.lost < 1) return { ok: false, reason: 'none' };
  const at = new Date(b.at).getTime();
  if (!Number.isFinite(at)) return { ok: false, reason: 'none' };
  const until = at + REPAIR_WINDOW_HOURS * 3_600_000;
  if (now.getTime() >= until) return { ok: false, reason: 'expired' };
  const today = istDayKey(now);
  if (daysBetween(b.missedDay, today) < 1) return { ok: false, reason: 'none' };
  for (let d = addDays(b.missedDay, 1); daysBetween(d, today) > 0; d = addDays(d, 1)) {
    if (!x.checkedDays.has(d) && !x.protectedDays.has(d)) return { ok: false, reason: 'missed_more' };
  }
  if (x.lastRepairOn && daysBetween(x.lastRepairOn, today) < REPAIR_EVERY_DAYS) {
    return { ok: false, reason: 'weekly', nextOn: addDays(x.lastRepairOn, REPAIR_EVERY_DAYS) };
  }
  return { ok: true, lost: b.lost, missedDay: b.missedDay, until: new Date(until).toISOString() };
}

/**
 * Repair: the missed day keeps the streak (like a Freeze), so the days before it and any counted since join up again.
 * Call only after repairCheck said ok and the videos were verified by the server.
 */
export function applyRepair(state: StreakState, b: StreakBreak): StreakState {
  if (!Number.isInteger(b.lost) || b.lost < 1) throw new Error('Nothing to repair');
  const current = b.lost + Math.max(0, state.current);
  return {
    ...state,
    frozenDays: [...state.frozenDays],
    repairedDays: [...new Set([...(state.repairedDays ?? []), b.missedDay])].sort(),
    current,
    longest: Math.max(state.longest, current),
    lastResetAt: null,
    comebackClaimed: true,
  };
}

/** Streak days still needed to beat the longest streak (0 when the current run is the longest). */
export function daysToBeatBest(current: number, longest: number): number {
  if (current <= 0 || current < longest) return Math.max(longest, 0) - Math.max(current, 0) + 1;
  return 0;
}

/** A streak that ended: how many days it ran and its last counted day. */
export interface StreakRun { days: number; endedOn: DayKey }

/** How many ended runs are kept for the podium (the newest first). */
export const RUNS_KEPT = 12;

/**
 * Keep an ended run (from a 'reset' event: the streak lost `lost` days and the missed day was `missedDay`, so its
 * last counted day is the day before). Runs of 0 days are not kept; the newest comes first and only RUNS_KEPT stay.
 */
export function keepRun(runs: readonly StreakRun[], lost: number, missedDay: DayKey): StreakRun[] {
  if (!Number.isInteger(lost) || lost <= 0) return [...runs];
  return [{ days: lost, endedOn: addDays(missedDay, -1) }, ...runs].slice(0, RUNS_KEPT);
}

/** One spot on the streak podium: first, second or third place. */
export interface PodiumRun { place: 1 | 2 | 3; days: number; now: boolean; endedOn: DayKey | null }

/**
 * The three longest runs for the streak podium: the current run (when it has days) and the ended ones, longest
 * first. On a tie the current run goes higher, then the newer run. Fewer than three come back when there are fewer.
 */
export function podiumRuns(current: number, runs: readonly StreakRun[]): PodiumRun[] {
  const all: Array<{ days: number; now: boolean; endedOn: DayKey | null }> = [];
  if (current > 0) all.push({ days: Math.floor(current), now: true, endedOn: null });
  for (const r of runs) if (r.days > 0) all.push({ days: Math.floor(r.days), now: false, endedOn: r.endedOn });
  all.sort((a, b) => b.days - a.days || Number(b.now) - Number(a.now) || (b.endedOn ?? '').localeCompare(a.endedOn ?? ''));
  return all.slice(0, 3).map((r, i) => ({ ...r, place: (i + 1) as 1 | 2 | 3 }));
}

/** One block of the Now-vs-Best ice pair: the taller block (place 1) holds the longer run. */
export interface PairSpot { kind: 'now' | 'best' | 'before'; place: 1 | 2; days: number; endedOn: DayKey | null }

/**
 * The streak page's two ice blocks (founder, 31 Dec 2026: "Now vs Best", replacing the three-run podium). Now always
 * stands on the left, the run to beat on the right.
 * - Behind your best: Now (short block) and Best (tall block), and `toBeat` days to a new best.
 * - At or past your best (a record, `record`): Now on the tall block, and the best you had before it, if any, as
 *   "before" on the short one; `toBeat` is 0.
 * - No past run and no streak: Now at 0 and no second block (`right` null: an empty outline stands there).
 * `longest` is the all-time best the server keeps (it can be older than the runs kept), so Best never shows less.
 * Bad numbers count as 0.
 */
export function nowVsBest(current: number, longest: number, runs: readonly StreakRun[]): {
  left: PairSpot; right: PairSpot | null; record: boolean; toBeat: number;
} {
  const now = Number.isFinite(current) && current > 0 ? Math.floor(current) : 0;
  let ended: StreakRun | null = null;
  for (const r of runs) {
    if (!r || !Number.isFinite(r.days) || r.days <= 0) continue;
    if (!ended || r.days > ended.days || (r.days === ended.days && r.endedOn > ended.endedOn)) ended = r;
  }
  const endedDays = ended ? Math.floor(ended.days) : 0;
  const all = Number.isFinite(longest) && longest > 0 ? Math.floor(longest) : 0;
  // The best that is not today's run: the longest ended run, or the server's all-time best when it is longer than now.
  const pastBest = Math.max(endedDays, all > now ? all : 0);
  const pastOn = ended && endedDays === pastBest ? ended.endedOn : null;
  if (now > 0 && now >= pastBest) {
    return {
      left: { kind: 'now', place: 1, days: now, endedOn: null },
      right: pastBest > 0 ? { kind: 'before', place: 2, days: pastBest, endedOn: pastOn } : null,
      record: true,
      toBeat: 0,
    };
  }
  return {
    left: { kind: 'now', place: 2, days: now, endedOn: null },
    right: pastBest > 0 ? { kind: 'best', place: 1, days: pastBest, endedOn: pastOn } : null,
    record: false,
    toBeat: pastBest > 0 ? pastBest - now + 1 : 1,
  };
}

/** After a failed crop, a restart within 48 hours keeps the streak (PRD 5.5): the next 2 days are protected. */
export function failureGraceDays(failedOn: DayKey): DayKey[] {
  return [addDays(failedOn, 1), addDays(failedOn, 2)];
}

/**
 * After a harvest with no other plant growing, the streak rests while the next crop is set up (PRD 16.4): the
 * next HARVEST_REST_DAYS days are protected. Starting a plant ends the rest; days already behind stay protected.
 */
export const HARVEST_REST_DAYS = 3;

export function harvestRestDays(harvestedOn: DayKey): DayKey[] {
  return Array.from({ length: HARVEST_REST_DAYS }, (_, i) => addDays(harvestedOn, i + 1));
}

/** The rest the Garden explains: none while a plant grows; otherwise the last protected day and how many are left. */
export function harvestRest(x: { harvestedOn: DayKey | null; activePlants: number; today: DayKey }): { until: DayKey; daysLeft: number } | null {
  if (!x.harvestedOn || x.activePlants > 0) return null;
  const until = addDays(x.harvestedOn, HARVEST_REST_DAYS);
  const daysLeft = daysBetween(x.today, until);
  return daysLeft >= 0 && daysBetween(x.harvestedOn, x.today) >= 0 ? { until, daysLeft } : null;
}
