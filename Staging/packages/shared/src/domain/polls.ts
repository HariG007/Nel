/**
 * Polls, Notify me and the ideas board (PRD 7.6; S34). Pure rules on IST: who may vote, when results show, how
 * percentages round, when the marketplace poll comes back, and how far a poll is from its build threshold.
 */
import { daysBetween, type DayKey } from './time.ts';

export type PollKind = 'marketplace' | 'grower_sell' | 'plant' | 'festival';
export type PollAudience = 'all' | 'growers';

/** Before anything is built: this share of active users in the city wants it, and this many tap Notify me. */
export interface PollThreshold { cityPct: number; notify: number }

export interface PollLike {
  kind: PollKind;
  audience: PollAudience;
  closesAt: string;
  myVote: string | null;
}

export function pollOpen(p: Pick<PollLike, 'closesAt'>, now: Date): boolean {
  return now.toISOString() < p.closesAt;
}

export type VoteCheck = { ok: true } | { ok: false; reason: 'closed' | 'voted' | 'not_for_you' };

/** One vote per phone-verified account per poll, while it is open; grower questions are for growers only. */
export function canVote(p: PollLike, o: { role: 'grower' | 'watcher'; now: Date }): VoteCheck {
  if (p.audience === 'growers' && o.role !== 'grower') return { ok: false, reason: 'not_for_you' };
  if (p.myVote) return { ok: false, reason: 'voted' };
  if (!pollOpen(p, o.now)) return { ok: false, reason: 'closed' };
  return { ok: true };
}

/** Results only after you vote (so they do not steer the vote), or once the poll has closed. */
export function resultsVisible(p: Pick<PollLike, 'myVote' | 'closesAt'>, now: Date): boolean {
  return p.myVote !== null || !pollOpen(p, now);
}

/** Notify me is for things that might be built (the marketplace and selling), not for plant or theme picks. */
export function hasNotify(kind: PollKind): boolean {
  return kind === 'marketplace' || kind === 'grower_sell';
}

/** Whole percentages that always add up to 100 (largest remainder); all zero when nobody has voted. */
export function percents(votes: readonly number[]): number[] {
  const total = votes.reduce((a, b) => a + b, 0);
  if (!total) return votes.map(() => 0);
  const raw = votes.map((v) => (v * 100) / total);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; out[i]! += 1; left -= 1; }
  return out;
}

export const MARKET_PROMPT_EVERY_DAYS = 14;
export const MARKET_PROMPT_FROM_DAY = 5;

/**
 * The marketplace poll as a card in My Garden: once a plant reaches Day 5 or after a first harvest, not again
 * within 2 weeks of being shown or closed, and never once you have voted.
 */
export function marketPromptDue(o: { maxDay: number; harvests: number; voted: boolean; lastShownOn: DayKey | null; today: DayKey; open: boolean }): boolean {
  if (o.voted || !o.open) return false;
  if (o.maxDay < MARKET_PROMPT_FROM_DAY && o.harvests < 1) return false;
  return !o.lastShownOn || daysBetween(o.lastShownOn, o.today) >= MARKET_PROMPT_EVERY_DAYS;
}

export interface ThresholdProgress { cityPct: number; notify: number; pctMet: boolean; notifyMet: boolean; met: boolean }

/** How close a poll is to its build threshold in your city: the share wanting it and the Notify me taps. */
export function thresholdProgress(o: { wanting: number; activeInCity: number; notifyCount: number }, t: PollThreshold): ThresholdProgress {
  const cityPct = o.activeInCity > 0 ? Math.min(100, Math.round((o.wanting * 100) / o.activeInCity)) : 0;
  const pctMet = cityPct >= t.cityPct;
  const notifyMet = o.notifyCount >= t.notify;
  return { cityPct, notify: o.notifyCount, pctMet, notifyMet, met: pctMet && notifyMet };
}

// ── Ideas board ─────────────────────────────────────────────────────────────

export type IdeaStatus = 'considering' | 'planned' | 'building' | 'shipped';
export const IDEA_STATUS_ORDER: readonly IdeaStatus[] = ['building', 'planned', 'considering', 'shipped'];

/** Building first, then planned, then ideas being considered by votes, and what shipped at the end. */
export function sortIdeas<T extends { status: IdeaStatus; votes: number; id: string }>(ideas: readonly T[]): T[] {
  return [...ideas].sort((a, b) =>
    IDEA_STATUS_ORDER.indexOf(a.status) - IDEA_STATUS_ORDER.indexOf(b.status) || b.votes - a.votes || (a.id < b.id ? -1 : 1));
}

/** One upvote per account per idea; shipped ideas take no more votes. */
export function canUpvote(status: IdeaStatus): boolean {
  return status !== 'shipped';
}
