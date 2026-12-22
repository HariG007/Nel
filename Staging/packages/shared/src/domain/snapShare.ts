/**
 * Send a snap to people (PRD 7.14; S61, S62). A grower sends one counted check-in photo to people who follow them:
 * a pointer to the photo, the plant and Day N, and an optional short note. Never a location. Pure, on IST; the
 * server's send_snap applies the same rules.
 */
import { normalizeText } from './help.ts';
import { addDays, daysBetween, type DayKey } from './time.ts';

export const SNAP_PER_SEND = 10;
export const SNAP_PER_DAY = 30;
export const SNAP_NOTE_MAX = 80;
export const SNAP_WINDOW_DAYS = 7;
export const SNAP_KEEP_DAYS = 30;
export const SNAP_NOTE_CHIPS = ['first_leaves', 'grown', 'guess'] as const;

/**
 * Masks what could reach someone off Nel or move money: phone numbers, links, emails and UPI IDs. Spaces are tidied
 * and the note is cut to its limit by characters (Tamil and Kannada count right).
 */
export function maskNote(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim();
  s = s.replace(/\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, '•••'); // email
  s = s.replace(/\b[\w.-]{2,}@[a-z]{2,}\b/gi, '•••'); // UPI ID (name@bank)
  s = s.replace(/\b(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:com|in|net|org|app|io|co|link|me|xyz)(?:\/\S*)?/gi, '•••'); // links
  s = s.replace(/(?:\+?\d[\s-]?){7,}\d/g, '•••'); // phone numbers and long digit runs
  return [...s].slice(0, SNAP_NOTE_MAX).join('');
}

/** A counted snap can be sent on its day and for 6 days after. */
export function snapSendable(takenOn: DayKey, today: DayKey): boolean {
  const age = daysBetween(takenOn, today);
  return age >= 0 && age < SNAP_WINDOW_DAYS;
}

export function snapExpiresOn(sentOn: DayKey): DayKey {
  return addDays(sentOn, SNAP_KEEP_DAYS);
}

export interface SendCheckInput {
  to: readonly string[];
  me: string;
  followers: ReadonlySet<string>;
  /** Blocked in either direction. */
  blocked: ReadonlySet<string>;
  /** Already got this very snap from you. */
  alreadySent: ReadonlySet<string>;
  /** People you have sent to today (any snap). */
  sentToday: number;
  takenOn: DayKey;
  today: DayKey;
}

export type SendSkip = 'not_follower' | 'blocked' | 'already' | 'self';

export type SendCheck =
  | { ok: true; deliver: string[]; skipped: Array<{ id: string; reason: SendSkip }> }
  | { ok: false; reason: 'none' | 'too_many' | 'daily_limit' | 'too_old' };

/**
 * Who this send reaches. Duplicates in the pick collapse to one. Not a follower, blocked, yourself or already sent:
 * skipped, never an error. More than 10, or more than today's room: the whole send waits, so nobody is dropped
 * silently.
 */
export function checkSnapSend(i: SendCheckInput): SendCheck {
  if (!snapSendable(i.takenOn, i.today)) return { ok: false, reason: 'too_old' };
  const picked = [...new Set(i.to)];
  if (!picked.length) return { ok: false, reason: 'none' };
  if (picked.length > SNAP_PER_SEND) return { ok: false, reason: 'too_many' };
  const deliver: string[] = [];
  const skipped: Array<{ id: string; reason: SendSkip }> = [];
  for (const id of picked) {
    if (id === i.me) skipped.push({ id, reason: 'self' });
    else if (i.blocked.has(id)) skipped.push({ id, reason: 'blocked' });
    else if (!i.followers.has(id)) skipped.push({ id, reason: 'not_follower' });
    else if (i.alreadySent.has(id)) skipped.push({ id, reason: 'already' });
    else deliver.push(id);
  }
  if (i.sentToday + deliver.length > SNAP_PER_DAY) return { ok: false, reason: 'daily_limit' };
  return { ok: true, deliver, skipped };
}

export interface Pickable { id: string; nickname: string; city: string | null; lastSentAt: string | null }

/**
 * The picker's order: people you sent to before (most recent first, at most 6), then everyone A to Z. A search keeps
 * the same order, filtered by every typed word against the nickname and city.
 */
export function orderTargets<T extends Pickable>(people: readonly T[], query: string): { recent: T[]; all: T[] } {
  const words = normalizeText(query).split(' ').filter(Boolean);
  const hit = (p: T) => !words.length || words.every((w) => normalizeText(`${p.nickname} ${p.city ?? ''}`).includes(w));
  const az = people.filter(hit).sort((a, b) => a.nickname.localeCompare(b.nickname));
  const recent = words.length ? [] : people.filter((p) => p.lastSentAt).sort((a, b) => (a.lastSentAt! < b.lastSentAt! ? 1 : -1)).slice(0, 6);
  return { recent, all: az };
}

/** "Meena", "Meena and Karthik", "Meena, Karthik and 3 others": the toast after sending (words come from i18n). */
export function sentSummary(names: readonly string[]): { kind: 'one'; a: string } | { kind: 'two'; a: string; b: string } | { kind: 'many'; a: string; b: string; more: number } | { kind: 'none' } {
  if (!names.length) return { kind: 'none' };
  if (names.length === 1) return { kind: 'one', a: names[0]! };
  if (names.length === 2) return { kind: 'two', a: names[0]!, b: names[1]! };
  return { kind: 'many', a: names[0]!, b: names[1]!, more: names.length - 2 };
}
