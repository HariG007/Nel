/**
 * Step by step (founder, 2 Jan 2027): every section is open to look around from day one; a few actions ask for a
 * little progress first, so a new grower learns one thing at a time. Tapping one of them before it opens shows a
 * simple sheet (a badge, a title, one short line and "Snap").
 *
 *   Cheer, Follow ............ after the first snap
 *   Spend credits ............ after 3 snaps
 *   Play (the daily game) .... after 5 snaps
 *   Your place on the board .. at the first harvest, or a 7-day streak
 *
 * Who never sees a step: watchers (watching is why they came), and growers the server marks as past them (existing
 * growers, or anyone who already did these things). Undoing is never gated (unfollowing, taking a cheer back).
 * The server decides and enforces the same rules; the app only explains them. A reading the app cannot parse
 * leaves everything open, because the server still refuses what is not allowed.
 */
import type { Role } from '../services/types.ts';

export const STEP_ACTIONS = ['cheer', 'follow', 'spend', 'play', 'board'] as const;
export type StepAction = (typeof STEP_ACTIONS)[number];

/** What opens an action: a number of snap days, or the first harvest (or a streak of this many days). */
export type StepRule = { snaps: number } | { harvestOrStreak: number };

export const STEP_RULES: Readonly<Record<StepAction, StepRule>> = {
  cheer: { snaps: 1 },
  follow: { snaps: 1 },
  spend: { snaps: 3 },
  play: { snaps: 5 },
  board: { harvestOrStreak: 7 },
};

/** The server's reading of a grower's progress (on Me). `all` is true when no step applies to them any more. */
export interface StepProgress {
  all: boolean;
  /** Days with a snap that counted, ever (not the current streak). */
  snaps: number;
  harvests: number;
  /** The longest streak reached, ever. */
  longestStreak: number;
}

const OPEN: StepProgress = { all: true, snaps: 0, harvests: 0, longestStreak: 0 };

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(100_000, Math.floor(v)) : 0);

/**
 * Reads the progress from the account. Watchers and an account with no (or a broken) reading get everything open:
 * an older server without steps keeps today's app behaviour.
 */
export function readSteps(me: { role?: Role; steps?: unknown; harvests?: unknown; streak?: { longest?: unknown } } | null | undefined): StepProgress {
  if (!me || me.role === 'watcher') return OPEN;
  const raw = me.steps;
  if (!raw || typeof raw !== 'object') return OPEN;
  const r = raw as Record<string, unknown>;
  if (r.all === true) return OPEN;
  if (r.all !== false) return OPEN;
  return {
    all: false,
    snaps: count(r.snaps),
    harvests: Math.max(count(r.harvests), count(me.harvests)),
    longestStreak: Math.max(count(r.longestStreak), count(me.streak?.longest)),
  };
}

/** True when the action is open for this grower. */
export function stepOpen(action: StepAction, p: StepProgress): boolean {
  if (p.all) return true;
  const rule = STEP_RULES[action];
  if (!rule) return true;
  if ('snaps' in rule) return p.snaps >= rule.snaps;
  return p.harvests >= 1 || p.longestStreak >= rule.harvestOrStreak;
}

/** What the sheet's badge says: the first snap, how many more snaps, or the first harvest. */
export type StepBadge = { kind: 'firstSnap' } | { kind: 'moreSnaps'; n: number } | { kind: 'harvest' };

/** Why an action is not open yet, for the sheet; null when it is open. */
export function stepLock(action: StepAction, p: StepProgress): { action: StepAction; badge: StepBadge } | null {
  if (stepOpen(action, p)) return null;
  const rule = STEP_RULES[action];
  if ('snaps' in rule) {
    const left = Math.max(1, rule.snaps - p.snaps);
    return { action, badge: p.snaps === 0 && rule.snaps === 1 ? { kind: 'firstSnap' } : { kind: 'moreSnaps', n: left } };
  }
  return { action, badge: { kind: 'harvest' } };
}

/** Actions that became open between two readings (for the one-time "You can cheer now"). */
export function newlyOpen(before: StepProgress, after: StepProgress): StepAction[] {
  return STEP_ACTIONS.filter((a) => !stepOpen(a, before) && stepOpen(a, after));
}

/** The server's refusal code when the app asks for an action that is not open yet. */
export const STEP_LOCKED = 'step_locked';
