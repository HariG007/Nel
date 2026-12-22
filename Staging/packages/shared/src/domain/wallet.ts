/**
 * The Sprout Credits wallet (PRD 10.2, 16.8, S48): what the person sees of their ledger, and the rules for gifting
 * a Streak Freeze (PRD 2.4, 7.x). Pure functions on IST time; the server applies the same rules.
 */
import { CREDIT_PRICE, type CreditReason, type LedgerEntry } from './credits.ts';
import { addDays, daysBetween, istDayKey, type DayKey } from './time.ts';
import { LIMITS } from './limits.ts';

// ── Kinds of entries ────────────────────────────────────────────────────────────────────────────────────────

export type EntryKind = 'earn' | 'spend' | 'refund' | 'correction';

export function entryKind(e: Pick<LedgerEntry, 'reason' | 'amount'>): EntryKind {
  if (e.reason === 'gift_refund') return 'refund';
  if (e.reason === 'fraud_reversal' || (e.reason === 'admin_adjustment' && e.amount < 0)) return 'correction';
  return e.amount < 0 ? 'spend' : 'earn';
}

export type LedgerFilter = 'all' | 'earned' | 'spent';
export const LEDGER_FILTERS: readonly LedgerFilter[] = ['all', 'earned', 'spent'];

/** Earned = money in (grants and refunds); spent = money out (spends and corrections). */
export function matchesFilter(e: LedgerEntry, f: LedgerFilter): boolean {
  if (f === 'all') return true;
  return f === 'earned' ? e.amount > 0 : e.amount < 0;
}

/** Newest first; ties broken by id so the order never jumps between pages. */
export function sortLedger(ledger: readonly LedgerEntry[]): LedgerEntry[] {
  return [...ledger].sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
}

export const LEDGER_PAGE = 20;

export interface LedgerPage { entries: LedgerEntry[]; next: string | null; total: number }

/**
 * One page of history, newest first. The cursor is the id of the last entry already shown, so an entry added
 * while the person scrolls never shifts or repeats what they have.
 */
export function ledgerPage(ledger: readonly LedgerEntry[], q: { filter: LedgerFilter; cursor: string | null; limit?: number }): LedgerPage {
  const limit = Math.max(1, Math.min(50, Math.floor(q.limit ?? LEDGER_PAGE)));
  const all = sortLedger(ledger).filter((e) => matchesFilter(e, q.filter));
  let start = 0;
  if (q.cursor) {
    const i = all.findIndex((e) => e.id === q.cursor);
    start = i < 0 ? all.length : i + 1;
  }
  const entries = all.slice(start, start + limit);
  const next = start + limit < all.length ? entries[entries.length - 1]!.id : null;
  return { entries, next, total: all.length };
}

// ── Summary ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface WalletWeek { start: DayKey; earned: number; spent: number }

export interface WalletSummary {
  balance: number;
  /** Below zero only after a correction: spending is paused until it is back to zero or more (PRD 16.8). */
  negative: boolean;
  monthEarned: number;
  monthSpent: number;
  lifetimeEarned: number;
  /** The last WALLET_WEEKS weeks (Monday to Sunday, IST), oldest first, this week last. */
  weeks: WalletWeek[];
}

export const WALLET_WEEKS = 8;

/** Monday of the IST week that holds `day`. */
export function weekStart(day: DayKey): DayKey {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sunday
  return addDays(day, -((dow + 6) % 7));
}

export function walletSummary(ledger: readonly LedgerEntry[], now: Date): WalletSummary {
  const today = istDayKey(now);
  const month = today.slice(0, 7);
  const thisWeek = weekStart(today);
  const weeks: WalletWeek[] = Array.from({ length: WALLET_WEEKS }, (_, i) => ({ start: addDays(thisWeek, -7 * (WALLET_WEEKS - 1 - i)), earned: 0, spent: 0 }));
  let balance = 0, monthEarned = 0, monthSpent = 0, lifetimeEarned = 0;
  for (const e of ledger) {
    balance += e.amount;
    const day = istDayKey(new Date(e.at));
    if (e.amount > 0) lifetimeEarned += e.amount;
    if (day.slice(0, 7) === month) {
      if (e.amount > 0) monthEarned += e.amount; else monthSpent += -e.amount;
    }
    const gap = daysBetween(weekStart(day), thisWeek);
    if (gap >= 0 && gap % 7 === 0 && gap / 7 < WALLET_WEEKS) {
      const w = weeks[WALLET_WEEKS - 1 - gap / 7]!;
      if (e.amount > 0) w.earned += e.amount; else w.spent += -e.amount;
    }
  }
  return { balance, negative: balance < 0, monthEarned, monthSpent, lifetimeEarned, weeks };
}

/** History grouped by IST day for headings: "today", "yesterday" or the day itself. Keeps the order given. */
export function groupByDay<T extends { at: string }>(entries: readonly T[], now: Date): Array<{ key: DayKey; label: 'today' | 'yesterday' | 'date'; items: T[] }> {
  const today = istDayKey(now);
  const out: Array<{ key: DayKey; label: 'today' | 'yesterday' | 'date'; items: T[] }> = [];
  for (const e of entries) {
    const key = istDayKey(new Date(e.at));
    const last = out[out.length - 1];
    if (last && last.key === key) { last.items.push(e); continue; }
    out.push({ key, label: key === today ? 'today' : key === addDays(today, -1) ? 'yesterday' : 'date', items: [e] });
  }
  return out;
}

// ── Spending ────────────────────────────────────────────────────────────────────────────────────────────────

export type SpendCheck = { ok: true; after: number } | { ok: false; reason: 'negative' | 'credits'; short: number };

/** Can the person spend `cost` now, and what is left after. A negative balance blocks every spend. */
export function canSpend(balance: number, cost: number): SpendCheck {
  if (balance < 0) return { ok: false, reason: 'negative', short: cost - balance };
  if (balance < cost) return { ok: false, reason: 'credits', short: cost - balance };
  return { ok: true, after: balance - cost };
}

// ── Gifting a Streak Freeze ─────────────────────────────────────────────────────────────────────────────────

/** A followed grower asked for help keeping a streak (they opted in; PRD 2.4). */
export const GIFT_MIN_STREAK = 5;

export interface GiftRecipient {
  id: string;
  streak: number;
  freezes: number;
  /** They turned on "Ask followers for a Freeze" and today's snap is still due. */
  asked: boolean;
  lastGiftReceivedOn: DayKey | null;
}

export type GiftCheck =
  | { ok: true; after: number }
  | { ok: false; reason: 'self' | 'not_asked' | 'too_short' | 'has_freeze' | 'recently_gifted' | 'negative' | 'credits'; nextOn?: DayKey };

/**
 * Who can be gifted: someone else, who asked, with a streak of 5 or more and no Freeze, who has not received a
 * gift in the last 30 days; the giver needs 30 credits and a balance that is not negative.
 */
export function canGiftFreeze(o: { giverId: string; balance: number; recipient: GiftRecipient; today: DayKey }): GiftCheck {
  const r = o.recipient;
  if (r.id === o.giverId) return { ok: false, reason: 'self' };
  if (!r.asked) return { ok: false, reason: 'not_asked' };
  if (r.streak < GIFT_MIN_STREAK) return { ok: false, reason: 'too_short' };
  if (r.freezes > 0) return { ok: false, reason: 'has_freeze' };
  if (r.lastGiftReceivedOn && daysBetween(r.lastGiftReceivedOn, o.today) < LIMITS.freezeGiftWindowDays) {
    return { ok: false, reason: 'recently_gifted', nextOn: addDays(r.lastGiftReceivedOn, LIMITS.freezeGiftWindowDays) };
  }
  const spend = canSpend(o.balance, CREDIT_PRICE.giftFreeze);
  if (!spend.ok) return { ok: false, reason: spend.reason };
  return { ok: true, after: spend.after };
}

/**
 * A gifted Freeze waits with the grower. It is used if their streak would break; if they snap in time it is not
 * needed and the giver gets the credits back (PRD 2.4).
 */
export type GiftOutcome = 'waiting' | 'used' | 'refunded';
export function settleGift(o: { giftedOn: DayKey; today: DayKey; snappedOnGiftDay: boolean }): GiftOutcome {
  if (o.today <= o.giftedOn) return 'waiting';
  return o.snappedOnGiftDay ? 'refunded' : 'used';
}

/** Reasons a person can read, grouped for icons and copy. */
export const EARN_REASONS: readonly CreditReason[] = ['first_harvest', 'harvest', 'streak_7', 'honest_failure', 'tip_helped', 'friend_day3', 'festival_quest', 'watcher_streak_week', 'poll_vote', 'game_bonus'];
