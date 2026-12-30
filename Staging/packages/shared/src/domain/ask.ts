/**
 * Ask a farmer, v1 (founder, 30 Dec 2026). A grower asks one question at a time about a plant; a verified farmer or
 * horticulturist answers, usually within a few days; answers stay readable for everyone. Three states only:
 * asked, a farmer is looking, answered. No live session, no votes to spend, no monthly count (the live session is
 * kept switched off for v2).
 *
 * Pure functions on IST days. The server sends the limits; anything odd falls back to the defaults, so a bad value
 * can never lock people out or let a wall of text through.
 */
import { addDays, istDayKey, type DayKey } from './time.ts';
import { maskContacts } from './chat.ts';
import { similar } from './learn.ts';
import { cleanPostText } from './talk.ts';

export const ASK_STATES = ['asked', 'looking', 'answered'] as const;
export type AskState = (typeof ASK_STATES)[number];

export interface AskLimits {
  /** "Usually within N days": what the app promises, and the day it shows. */
  answerWithinDays: number;
  /** Open (not yet answered) questions a person can have at once. */
  maxOpen: number;
  minChars: number;
  maxChars: number;
}

export const ASK_DEFAULTS: AskLimits = { answerWithinDays: 3, maxOpen: 1, minChars: 10, maxChars: 200 };

const BOUNDS: Record<keyof AskLimits, readonly [min: number, max: number]> = {
  answerWithinDays: [1, 14],
  maxOpen: [1, 3],
  minChars: [3, 40],
  maxChars: [80, 500],
};

/** The server's limits, each kept only if it is a whole number in its safe range; min never above max. */
export function clampAskLimits(raw: unknown): AskLimits {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = { ...ASK_DEFAULTS };
  for (const k of Object.keys(BOUNDS) as Array<keyof AskLimits>) {
    const v = src[k];
    const [lo, hi] = BOUNDS[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi) out[k] = v;
  }
  if (out.minChars >= out.maxChars) { out.minChars = ASK_DEFAULTS.minChars; out.maxChars = ASK_DEFAULTS.maxChars; }
  return out;
}

/** A state the app does not know yet reads as "asked": the question is in, nothing more is claimed. */
export function parseAskState(raw: unknown): AskState {
  return typeof raw === 'string' && (ASK_STATES as readonly string[]).includes(raw) ? (raw as AskState) : 'asked';
}

/** Where a question is on the three dots: 0 asked, 1 a farmer is looking, 2 answered. */
export function askStep(state: AskState): 0 | 1 | 2 {
  return state === 'answered' ? 2 : state === 'looking' ? 1 : 0;
}

export type FarmerAskCheck =
  | { ok: true; text: string; masked: boolean }
  | { ok: false; reason: 'paused' | 'too_short' | 'too_long' | 'open' | 'duplicate'; duplicateOf?: string };

/**
 * A question as it will be sent: cleaned (control and invisible characters out, spaces folded), contacts masked,
 * within the length, only when the person has no question still open, and, unless they chose "Ask anyway", not a
 * near-copy of one already answered (then they are shown that answer).
 */
export function checkAsk(x: {
  text: unknown; paused: boolean; openMine: number; limits: AskLimits;
  answered: ReadonlyArray<{ id: string; question: string }>; force?: boolean;
}): FarmerAskCheck {
  if (x.paused) return { ok: false, reason: 'paused' };
  const t = cleanPostText(typeof x.text === 'string' ? x.text : '', 2);
  const n = [...t].length;
  if (n < x.limits.minChars) return { ok: false, reason: 'too_short' };
  if (n > x.limits.maxChars) return { ok: false, reason: 'too_long' };
  if (x.openMine >= x.limits.maxOpen) return { ok: false, reason: 'open' };
  if (!x.force) {
    const dup = x.answered.find((a) => similar(a.question, t));
    if (dup) return { ok: false, reason: 'duplicate', duplicateOf: dup.id };
  }
  const m = maskContacts(t);
  return { ok: true, text: m.text, masked: m.masked };
}

/** Edit and Take back work only on your own question, and only before a farmer starts on it. */
export function canChangeAsk(q: { mine: boolean; state: AskState }): boolean {
  return q.mine && q.state === 'asked';
}

/** The IST day the answer is promised by: the day asked plus the server's "within N days". */
export function answerByDay(askedAt: string, limits: Pick<AskLimits, 'answerWithinDays'>): DayKey {
  return addDays(istDayKey(new Date(askedAt)), limits.answerWithinDays);
}

/** Answered questions for everyone: your plants first, then the most "me too", then the newest. */
export function orderAnswered<T extends { plantId: string | null; meToo: number; answeredAt: string }>(items: readonly T[], myPlants: readonly string[]): T[] {
  const mine = new Set(myPlants);
  const rank = (i: T) => (i.plantId && mine.has(i.plantId) ? 0 : 1);
  return [...items].sort((a, b) => rank(a) - rank(b) || b.meToo - a.meToo || b.answeredAt.localeCompare(a.answeredAt));
}

/** "Murugan, Kavitha and 4 more": the first two first names, then how many others. */
export function farmerNames(names: readonly string[], total: number): { first: string[]; more: number } {
  const clean = names.map((n) => n.replace(/^(Dr\.?|Mr\.?|Ms\.?|Mrs\.?)\s+/i, '').trim().split(/\s+/)[0] ?? '').filter(Boolean);
  const first = clean.slice(0, 2);
  return { first, more: Math.max(0, Math.max(total, names.length) - first.length) };
}
