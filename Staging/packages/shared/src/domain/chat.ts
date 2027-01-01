/**
 * Grower chat (PRD 7.13): quick questions between two growers of the same plant. Private, opt-in, short: text up to
 * 200 characters, quick-question chips, a struggle tag on the first message, today's snap by reference (no new
 * media). The first message is a request the other grower accepts. Watchers cannot start chats; they use Plant SOS.
 * Contact details are masked automatically; location is never shared.
 */
import { IST_OFFSET_MIN, istDayKey } from './time.ts';

export const CHAT_MAX_CHARS = 200;
export const CHAT_NEW_PER_DAY = 5;
export const CHAT_MESSAGES_PER_DAY = 20;
export const CHAT_CLOSE_DAYS = 7;
export const CHAT_DELETE_DAYS = 30;
/** Reply notifications a day; the rest wait in the inbox (PRD 9.1). */
export const CHAT_NOTIFY_PER_DAY = 3;
/** Growers who harvested this plant in the last 30 days can still be asked. */
export const CHAT_HARVEST_WINDOW_DAYS = 30;
export const CHAT_SUGGESTIONS = 5;

export const STRUGGLE_TAGS = ['mold', 'yellow', 'leggy', 'pests', 'not_sprouting', 'wilting'] as const;
export type StruggleTag = (typeof STRUGGLE_TAGS)[number];

/** Quick questions (chips), in the app language: the wording lives in the translations. */
export const QUICK_QUESTIONS = ['water', 'sprout', 'light', 'harvest', 'cover', 'soil'] as const;
export type QuickQuestion = (typeof QUICK_QUESTIONS)[number];

export type ChatStatus = 'request_in' | 'request_out' | 'open' | 'closed' | 'declined';

export type ChatStartCheck =
  | { ok: true; needsAccept: true }
  | { ok: false; reason: 'watcher' | 'self' | 'blocked' | 'not_same_plant' | 'not_connected' | 'requests_off' | 'daily_cap' | 'exists' };

/**
 * Who can start a chat (PRD 7.13): a grower, with someone growing the same plant now (or who harvested it in the last
 * 30 days), who either follows each other or is in the same city. Followers-only and private growers have requests
 * off unless they follow you back. Every chat starts as a request.
 */
export function canStartChat(x: {
  myRole: 'grower' | 'watcher'; self: boolean; blocked: boolean; samePlant: boolean; mutualFollow: boolean; sameCity: boolean;
  theirPrivacy: 'public' | 'followers' | 'private'; newChatsToday: number; existing: boolean;
}): ChatStartCheck {
  if (x.self) return { ok: false, reason: 'self' };
  if (x.myRole !== 'grower') return { ok: false, reason: 'watcher' };
  if (x.blocked) return { ok: false, reason: 'blocked' };
  if (x.existing) return { ok: false, reason: 'exists' };
  if (!x.samePlant) return { ok: false, reason: 'not_same_plant' };
  if (!x.mutualFollow && x.theirPrivacy !== 'public') return { ok: false, reason: 'requests_off' };
  if (!x.mutualFollow && !x.sameCity) return { ok: false, reason: 'not_connected' };
  if (x.newChatsToday >= CHAT_NEW_PER_DAY) return { ok: false, reason: 'daily_cap' };
  return { ok: true, needsAccept: true };
}

/** Growing the same plant now, or harvested it within the window. */
export function samePlantWindow(theirs: ReadonlyArray<{ plantId: string; status: string; endedOn?: string | null }>, plantId: string, today: string): boolean {
  return theirs.some((p) => p.plantId === plantId && (
    (p.status !== 'harvested' && p.status !== 'failed')
    || (p.status === 'harvested' && !!p.endedOn && daysBetweenKeys(p.endedOn, today) <= CHAT_HARVEST_WINDOW_DAYS)
  ));
}

function daysBetweenKeys(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

const PHONE = /(?:\+?91[\s-]?)?(?:\d[\s-]?){9}\d/g;
const URL = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:com|in|net|org|io|co|app|me|link|ly)\b\S*/gi;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g;
const UPI = /\b[\w.-]{2,}@[a-z]{2,}\b/gi;

/** Phone numbers, links, email addresses and UPI IDs become "•••" (anti-scam and privacy). */
export function maskContacts(text: string): { text: string; masked: boolean } {
  let masked = false;
  const out = text
    .replace(EMAIL, () => { masked = true; return '•••'; })
    .replace(UPI, () => { masked = true; return '•••'; })
    .replace(URL, () => { masked = true; return '•••'; })
    .replace(PHONE, () => { masked = true; return '•••'; });
  return { text: out, masked };
}

export type MessageCheck = { ok: true; text: string; masked: boolean } | { ok: false; reason: 'empty' | 'too_long' | 'daily_cap' | 'closed' | 'pending' };

/** A message as it will be sent: trimmed, masked, within 200 characters and the day's 20. */
export function checkMessage(x: { text: string; sentToday: number; status: ChatStatus; mine: boolean }): MessageCheck {
  if (x.status === 'closed' || x.status === 'declined') return { ok: false, reason: 'closed' };
  // While a request waits, the asker has said their piece; the other grower answers by accepting.
  if (x.status === 'request_out' || x.status === 'request_in') return { ok: false, reason: 'pending' };
  const t = x.text.trim().replace(/\s+/g, ' ');
  if (!t) return { ok: false, reason: 'empty' };
  if ([...t].length > CHAT_MAX_CHARS) return { ok: false, reason: 'too_long' };
  if (x.sentToday >= CHAT_MESSAGES_PER_DAY) return { ok: false, reason: 'daily_cap' };
  const m = maskContacts(t);
  return { ok: true, text: m.text, masked: m.masked };
}

/** A chat closes after 7 days without messages; its messages are deleted 30 days after the last one. */
export function chatState(lastAt: string, now: Date): 'open' | 'closed' | 'deleted' {
  const days = (now.getTime() - new Date(lastAt).getTime()) / 86_400_000;
  if (days >= CHAT_DELETE_DAYS) return 'deleted';
  if (days >= CHAT_CLOSE_DAYS) return 'closed';
  return 'open';
}

/** Whether a reply may notify now: at most 3 a day, never in quiet hours (IST "HH:MM" range, may cross midnight). */
export function chatNotifyAllowed(x: { sentToday: number; quiet: { start: string; end: string } }, now: Date): boolean {
  if (x.sentToday >= CHAT_NOTIFY_PER_DAY) return false;
  const ist = new Date(now.getTime() + IST_OFFSET_MIN * 60_000);
  const m = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const toMin = (hhmm: string) => { const [h, mm] = hhmm.split(':').map(Number); return (h ?? 0) * 60 + (mm ?? 0); };
  const s = toMin(x.quiet.start); const e = toMin(x.quiet.end);
  const quiet = s <= e ? m >= s && m < e : m >= s || m < e;
  return !quiet;
}

/** Up to 5 growers to ask on a plant's page: same plant, nearer in days first, then mutual follows, then city. */
export function chatSuggestions<G extends { id: string; day: number; mutual: boolean; sameCity: boolean }>(growers: readonly G[], myDay: number): G[] {
  return [...growers]
    .sort((a, b) => Math.abs(a.day - myDay) - Math.abs(b.day - myDay) || Number(b.mutual) - Number(a.mutual) || Number(b.sameCity) - Number(a.sameCity))
    .slice(0, CHAT_SUGGESTIONS);
}

/** Messages a person sent in this chat today (IST day). */
export function sentToday(messages: ReadonlyArray<{ mine: boolean; at: string }>, now: Date): number {
  const d = istDayKey(now);
  return messages.filter((m) => m.mine && istDayKey(new Date(m.at)) === d).length;
}

/** The struggle tag a Plant Doctor symptom starts a chat with ("Ask someone growing this"); null when none fits. */
export function tagForSymptom(symptom: string | null | undefined): StruggleTag | null {
  switch (symptom) {
    case 'fuzz': case 'slimy': case 'smell': return 'mold';
    case 'yellow': case 'brown_tips': return 'yellow';
    case 'leggy': return 'leggy';
    case 'bugs': case 'holes': case 'lines': return 'pests';
    case 'not_sprouting': case 'no_roots': return 'not_sprouting';
    case 'wilting': case 'stem': return 'wilting';
    default: return null;
  }
}

/** Messages in runs per IST day, oldest first, for the day labels in a chat. */
export function chatDays<M extends { at: string }>(messages: readonly M[]): Array<{ day: string; messages: M[] }> {
  const out: Array<{ day: string; messages: M[] }> = [];
  for (const m of messages) {
    const d = istDayKey(new Date(m.at));
    const last = out.at(-1);
    if (last && last.day === d) last.messages.push(m);
    else out.push({ day: d, messages: [m] });
  }
  return out;
}

/** Whether "Attach today's snap" can be offered: the plant has today's check-in photo (chat stores no new media). */
export function canAttachSnap(lastSnapOn: string | null | undefined, now: Date): boolean {
  return !!lastSnapOn && lastSnapOn === istDayKey(now);
}
