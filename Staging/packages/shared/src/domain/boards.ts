/**
 * Leaderboards (PRD 10.3, S47): scopes, the watcher score, monthly reset, rank movement, reward eligibility,
 * Rising Stars, the Hall of Fame and how a board is laid out (podium, list, you). Pure rules on IST server time;
 * the server applies the same ones. The grower score and its tie-breakers live in progression.ts.
 */
import { addDays, istDayKey, istStartOfDay, daysBetween, IST_OFFSET_MIN, type DayKey } from './time.ts';

export type BoardWho = 'grower' | 'watcher';
export type BoardScope = 'city' | 'state' | 'friends' | 'rising' | 'plant' | 'society' | 'college';

/** In the order the chips show. Society and college are opt-in; Rising Stars is accounts under 30 days old. */
export const BOARD_SCOPES: readonly BoardScope[] = ['city', 'state', 'friends', 'rising', 'plant', 'society', 'college'];
export const OPT_IN_SCOPES: readonly BoardScope[] = ['society', 'college'];
/** Boards that need an area: a browse-only account (no location) sees Friends and College only (PRD 3.1). */
export const AREA_SCOPES: readonly BoardScope[] = ['city', 'state', 'rising', 'plant', 'society'];
/** Boards others can see you on. Private mode or the Public boards switch takes you off these (PRD 10.3, 15.4). */
export const PUBLIC_SCOPES: readonly BoardScope[] = ['city', 'state', 'rising', 'plant', 'society', 'college'];

export const RISING_MAX_DAYS = 30;
export const REWARD_MIN_DAYS = 14;
export const HALL_SIZE = 10;
/** Rows a board lists before jumping to the rows around you. */
export const BOARD_TOP = 20;

// ── Watcher score (Garden Guardians) ────────────────────────────────────────────────────────────────────────

export interface WatcherMonth {
  userId: string;
  /** Watcher streak days this month. */
  streakDays: number;
  /** Distinct growers cheered this month. */
  distinctGrowers: number;
  predictions: number;
  correct: number;
  rescues: number;
  helpfulTips: number;
  lastCheerAt: Date | null;
}

/**
 * DRAFT weights (the PRD names the parts, not the weights): 3 a streak day (max 31), 1 a distinct grower
 * cheered (max 60), 0 to 10 for prediction accuracy once 10 or more predictions are made, 10 a rescue, 5 a tip
 * marked Helped.
 */
export const WATCHER_POINTS = { streakDay: 3, maxStreakDays: 31, grower: 1, maxGrowers: 60, accuracy: 10, minPredictions: 10, rescue: 10, tip: 5 } as const;

const whole = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export function watcherScore(w: WatcherMonth): number {
  const P = WATCHER_POINTS;
  const preds = whole(w.predictions);
  const acc = preds >= P.minPredictions ? Math.round((Math.min(whole(w.correct), preds) / preds) * P.accuracy) : 0;
  return P.streakDay * Math.min(P.maxStreakDays, whole(w.streakDays))
    + P.grower * Math.min(P.maxGrowers, whole(w.distinctGrowers))
    + acc + P.rescue * whole(w.rescues) + P.tip * whole(w.helpfulTips);
}

/** Watcher ranking: score, then more streak days, then more growers cheered, then the earlier last cheer. */
export function rankWatchers(rows: readonly WatcherMonth[]): Array<{ userId: string; score: number; rank: number }> {
  const byTime = (a: Date | null, b: Date | null) => (a && b ? a.getTime() - b.getTime() : a ? -1 : b ? 1 : 0);
  const scored = rows.map((r) => ({ r, score: watcherScore(r) }));
  const cmp = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    b.score - a.score || whole(b.r.streakDays) - whole(a.r.streakDays) || whole(b.r.distinctGrowers) - whole(a.r.distinctGrowers) || byTime(a.r.lastCheerAt, b.r.lastCheerAt);
  scored.sort(cmp);
  const out: Array<{ userId: string; score: number; rank: number }> = [];
  scored.forEach((x, i) => {
    const prev = scored[i - 1];
    out.push({ userId: x.r.userId, score: x.score, rank: prev && cmp(prev, x) === 0 ? out[i - 1]!.rank : i + 1 });
  });
  return out;
}

// ── The month ───────────────────────────────────────────────────────────────────────────────────────────────

/** The board's month (IST) and when it resets: 00:00 IST on the 1st of the next month. */
export function boardMonth(now: Date): { month: string; resetsAt: Date; daysLeft: number; hoursLeft: number } {
  const today = istDayKey(now);
  const [y, m] = today.split('-').map(Number) as [number, number];
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const resetsAt = new Date(Date.UTC(ny, nm - 1, 1) - IST_OFFSET_MIN * 60_000);
  const ms = Math.max(0, resetsAt.getTime() - now.getTime());
  return { month: `${y}-${String(m).padStart(2, '0')}`, resetsAt, daysLeft: Math.floor(ms / 86_400_000), hoursLeft: Math.floor(ms / 3_600_000) };
}

/** The closed months before this one, newest first ("2026-11", "2026-10" …). */
export function pastMonths(now: Date, count: number): string[] {
  const [y, m] = boardMonth(now).month.split('-').map(Number) as [number, number];
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    const k = (y * 12 + (m - 1)) - i;
    out.push(`${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`);
  }
  return out;
}

// ── Rows ────────────────────────────────────────────────────────────────────────────────────────────────────

export type RankMove = { kind: 'up' | 'down'; by: number } | { kind: 'same' } | { kind: 'new' };

/** Movement since yesterday's board. A row with no rank yesterday is new. */
export function rankMove(prev: number | null, rank: number): RankMove {
  if (prev === null || !Number.isFinite(prev)) return { kind: 'new' };
  if (prev === rank) return { kind: 'same' };
  return prev > rank ? { kind: 'up', by: prev - rank } : { kind: 'down', by: rank - prev };
}

export function isRising(joinedOn: DayKey, today: DayKey): boolean {
  return daysBetween(joinedOn, today) < RISING_MAX_DAYS;
}

/** Rewards need an account at least 14 days old and no open fraud flag (PRD 10.3); admins confirm at month close. */
export type RewardCheck = { ok: true } | { ok: false; reason: 'new_account'; inDays: number } | { ok: false; reason: 'flagged' };
export function rewardEligible(o: { joinedOn: DayKey; today: DayKey; flagged: boolean }): RewardCheck {
  if (o.flagged) return { ok: false, reason: 'flagged' };
  const age = daysBetween(o.joinedOn, o.today);
  return age >= REWARD_MIN_DAYS ? { ok: true } : { ok: false, reason: 'new_account', inDays: REWARD_MIN_DAYS - age };
}

/** Which boards can show for this account: opt-in groups need joining, area boards need an area. */
export type ScopeState = 'ok' | 'join' | 'no_area' | 'small';

/** A society or college board opens at this many people, so nobody in a tiny group is singled out (PRD 16.8). */
export const BOARD_MIN_PEOPLE = 5;

export function scopeState(scope: BoardScope, o: { browseOnly: boolean; joined: ReadonlySet<BoardScope>; members?: number | null }): ScopeState {
  if (o.browseOnly && AREA_SCOPES.includes(scope)) return 'no_area';
  if (OPT_IN_SCOPES.includes(scope) && !o.joined.has(scope)) return 'join';
  if (OPT_IN_SCOPES.includes(scope) && (o.members ?? 0) < BOARD_MIN_PEOPLE) return 'small';
  return 'ok';
}

/**
 * Boards settle for late offline syncs (PRD 16.8): last month's results are final this many hours after the IST
 * month end. Snaps synced after that count toward the new month.
 */
export const BOARD_SETTLE_HOURS = 6;

/** While last month is still settling: which month, and when its results are final. Null otherwise. */
export function boardSettling(now: Date): { month: string; finalAt: Date } | null {
  const start = istStartOfDay(monthStart(now));
  const finalAt = new Date(start.getTime() + BOARD_SETTLE_HOURS * 3_600_000);
  if (now.getTime() >= finalAt.getTime()) return null;
  const prev = new Date(start.getTime() - 60_000);
  return { month: boardMonth(prev).month, finalAt };
}

/** Whether you appear on this board for others. You always see your own score. */
export function shownOnBoard(scope: BoardScope, o: { privateMode: boolean; publicBoards: boolean }): boolean {
  if (!PUBLIC_SCOPES.includes(scope)) return true;
  return !o.privateMode && o.publicBoards;
}

export interface RankedRow { rank: number; userId: string }

/**
 * How a board shows: the first three on the podium (by position; tied ranks keep their shared number), the
 * next rows up to BOARD_TOP, and when you are further down, a break and the rows around you (one above, you,
 * one below).
 */
export function boardLayout<R extends RankedRow>(rows: readonly R[], meId: string | null, top = BOARD_TOP): {
  podium: [R | null, R | null, R | null];
  list: R[];
  around: R[];
  meIndex: number;
} {
  const podium: [R | null, R | null, R | null] = [rows[0] ?? null, rows[1] ?? null, rows[2] ?? null];
  const list = rows.slice(3, Math.max(3, top));
  const meIndex = meId ? rows.findIndex((r) => r.userId === meId) : -1;
  const around = meIndex >= top ? rows.slice(Math.max(top, meIndex - 1), meIndex + 2) : [];
  return { podium, list, around, meIndex };
}

/** Days until the board resets, for "Resets in N days" (under a day: hours). */
export function resetLabelParts(now: Date): { unit: 'days' | 'hours'; n: number } {
  const b = boardMonth(now);
  return b.daysLeft >= 1 ? { unit: 'days', n: b.daysLeft } : { unit: 'hours', n: Math.max(1, b.hoursLeft) };
}

/** Points to pass the row above you: one more than the gap (a tie goes to the tie-breakers). */
export function pointsToPass(mine: number, above: number | null): number | null {
  if (above === null || !Number.isFinite(above)) return null;
  return Math.max(1, Math.floor(above) - Math.floor(mine) + 1);
}

/** Where you stand among everyone on the board: "top N percent" (1 is the very top). */
export function topPercent(rank: number, total: number): number {
  if (!(total > 0) || !(rank > 0)) return 100;
  return Math.max(1, Math.min(100, Math.ceil((rank / total) * 100)));
}

export function monthStart(now: Date): DayKey {
  const t = istDayKey(now);
  return addDays(t, -(Number(t.slice(8, 10)) - 1));
}

// ── Rank reveal (PRD 28a) ───────────────────────────────────────────────────────────────────────────────────

/** How the reveal on the Ranks tab looks for a rank: the pedestal's finish and the number's colour. */
export type RevealTier = 'gold' | 'silver' | 'bronze' | 'top10' | 'ranked' | 'unranked' | 'hidden';

/**
 * 1st gold, 2nd silver, 3rd bronze, 4th to 10th green, everyone else ranked. No rank yet is "unranked" (your
 * first rank is waiting); off public boards with points is "hidden" (only you see your place).
 */
export function revealTier(rank: number | null, score = 0): RevealTier {
  if (rank === null || !Number.isFinite(rank) || rank < 1) return score > 0 ? 'hidden' : 'unranked';
  if (rank === 1) return 'gold';
  if (rank === 2) return 'silver';
  if (rank === 3) return 'bronze';
  if (rank <= 10) return 'top10';
  return 'ranked';
}

/** Where the rank number starts rolling down from: a little above the rank, never more than 60 steps. */
export function revealFrom(rank: number): number {
  const r = Math.max(1, Math.floor(rank));
  return r + Math.min(60, Math.max(9, Math.round(r * 1.5)));
}

/** The longest the Ranks tab waits for your rank before it just opens the board (low network never hangs it). */
export const REVEAL_WAIT_MS = 1200;
/** How long the revealed rank stays before the board opens by itself. */
export const REVEAL_HOLD_MS = 1500;

/**
 * Whether to play the reveal when the Ranks tab opens: once per app session, never in Lite mode, with Reduce
 * Motion or a screen reader on.
 */
export function shouldReveal(o: { playedThisSession: boolean; lite: boolean; reduceMotion: boolean; screenReader: boolean }): boolean {
  return !o.playedThisSession && !o.lite && !o.reduceMotion && !o.screenReader;
}
