/**
 * Sprout Credits ledger (PRD 10.2, 16.8). Append-only; every entry has a reason.
 * Credits have no cash value. Grants are idempotent by reference, so a retried
 * request never pays twice. Spending is blocked while the balance is negative
 * (possible only after a fraud reversal).
 */

import { LADDER, tierOnLadder } from './ladder.ts';

export type CreditReason =
  | 'first_harvest' | 'harvest' | 'streak_7' | 'honest_failure' | 'tip_helped' | 'friend_day3'
  | 'festival_quest' | 'watcher_streak_week' | 'poll_vote' | 'game_bonus' | 'level_up'
  | 'spend_freeze' | 'spend_gift_freeze' | 'spend_reel_template' | 'spend_garden_item' | 'spend_game_energy' | 'spend_tier_unlock' | 'spend_partner_coupon'
  | 'gift_refund'
  | 'fraud_reversal' | 'admin_adjustment';

export interface LedgerEntry {
  id: string;
  at: string; // ISO server time
  amount: number; // positive grant, negative spend
  reason: CreditReason;
  ref: string; // idempotency key, for example "harvest:grow_123"
  note?: string;
  /** What the entry was about, for the history: the plant, or the grower a Freeze was gifted to. */
  meta?: { plantId?: string; nickname?: string };
}

/** What the earn list shows; a harvest pays more for a longer crop (ladder.ts harvestCredits), shown as "from". */
export const CREDIT_EARN: Partial<Record<CreditReason, number>> = {
  first_harvest: LADDER.credits.firstHarvest, harvest: LADDER.credits.harvestShort, streak_7: 10, honest_failure: 10, friend_day3: 20, watcher_streak_week: 10,
  level_up: LADDER.credits.levelEasy,
};

export const CREDIT_PRICE = {
  // No Freeze prices (founder, 29 Dec 2026): Freezes are free, one a month, never bought or gifted.
  reelTemplate: 20, gameEnergy: 10,
  tier: { 1: tierOnLadder(1).credits, 2: tierOnLadder(2).credits, 3: tierOnLadder(3).credits, 4: tierOnLadder(4).credits } as Record<1 | 2 | 3 | 4, number>,
} as const;

export function balance(ledger: readonly LedgerEntry[]): number {
  return ledger.reduce((sum, e) => sum + e.amount, 0);
}

export type LedgerResult =
  | { ok: true; ledger: LedgerEntry[]; entry: LedgerEntry; duplicate: boolean }
  | { ok: false; reason: 'insufficient' | 'negative_balance' | 'invalid_amount' | 'needs_note' };

function hasRef(ledger: readonly LedgerEntry[], ref: string): LedgerEntry | undefined {
  return ledger.find((e) => e.ref === ref);
}

export function grant(ledger: readonly LedgerEntry[], e: Omit<LedgerEntry, 'id'> & { id?: string }): LedgerResult {
  if (!Number.isInteger(e.amount) || e.amount <= 0) return { ok: false, reason: 'invalid_amount' };
  const dup = hasRef(ledger, e.ref);
  if (dup) return { ok: true, ledger: [...ledger], entry: dup, duplicate: true };
  const entry: LedgerEntry = { ...e, id: e.id ?? `cr_${ledger.length + 1}` };
  return { ok: true, ledger: [...ledger, entry], entry, duplicate: false };
}

export function spend(ledger: readonly LedgerEntry[], e: Omit<LedgerEntry, 'id' | 'amount'> & { id?: string; cost: number }): LedgerResult {
  if (!Number.isInteger(e.cost) || e.cost <= 0) return { ok: false, reason: 'invalid_amount' };
  const dup = hasRef(ledger, e.ref);
  if (dup) return { ok: true, ledger: [...ledger], entry: dup, duplicate: true };
  const bal = balance(ledger);
  if (bal < 0) return { ok: false, reason: 'negative_balance' };
  if (bal < e.cost) return { ok: false, reason: 'insufficient' };
  const { cost, ...rest } = e;
  const entry: LedgerEntry = { ...rest, amount: -cost, id: e.id ?? `cr_${ledger.length + 1}` };
  return { ok: true, ledger: [...ledger, entry], entry, duplicate: false };
}

/** Fraud reversal or admin adjustment: may make the balance negative; a note is required. */
export function adjust(ledger: readonly LedgerEntry[], e: Omit<LedgerEntry, 'id'> & { id?: string; reason: 'fraud_reversal' | 'admin_adjustment' }): LedgerResult {
  if (!Number.isInteger(e.amount) || e.amount === 0) return { ok: false, reason: 'invalid_amount' };
  if (!e.note || e.note.trim().length < 3) return { ok: false, reason: 'needs_note' };
  const dup = hasRef(ledger, e.ref);
  if (dup) return { ok: true, ledger: [...ledger], entry: dup, duplicate: true };
  const entry: LedgerEntry = { ...e, id: e.id ?? `cr_${ledger.length + 1}` };
  return { ok: true, ledger: [...ledger, entry], entry, duplicate: false };
}
