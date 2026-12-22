import { formatIstClock, istDayKey, type ChatCandidate, type ChatMessage, type ChatSummary, type Locale, type MessageKey } from '@nel/shared';
import { shortDay } from '../../lib/dates';
import { placeLabel } from '../../lib/place';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** "You · Day 4" and "Karthik · Day 5"; "harvested" once a plant has ended. */
export function dayPair(c: Pick<ChatSummary, 'myDay' | 'theirDay' | 'peer'>, t: T): { mine: string; theirs: string } {
  return {
    mine: c.myDay === null ? t('chat.youDone') : t('chat.you', { n: c.myDay }),
    theirs: c.theirDay === null ? t('chat.themDone', { name: c.peer.nickname }) : t('chat.them', { name: c.peer.nickname, n: c.theirDay }),
  };
}

/** The last line of a chat as Messages shows it: the quick question's words, a snap, or the text. */
export function previewOf(c: Pick<ChatSummary, 'lastText' | 'lastChip' | 'lastMine'>, t: T): string {
  const body = c.lastText || (c.lastChip ? t(`chat.q.${c.lastChip}` as MessageKey) : t('chat.snapOnly'));
  return c.lastMine ? t('chat.youSaid', { text: body }) : body;
}

/** Today: the clock time. Earlier: the day. */
export function whenText(iso: string, locale: Locale, now: Date = new Date()): string {
  const at = new Date(iso);
  return istDayKey(at) === istDayKey(now) ? formatIstClock(at) : shortDay(istDayKey(at), locale);
}

/** "Today", "Yesterday" or "16 Dec" above a run of messages. */
export function dayText(day: string, locale: Locale, t: T, now: Date = new Date()): string {
  const today = istDayKey(now);
  const y = istDayKey(new Date(now.getTime() - 86_400_000));
  return day === today ? t('in.today') : day === y ? t('in.yesterday') : shortDay(day, locale);
}

/** A candidate's line: "Day 5 · Bengaluru · 1–5 km" (never finer than city and band). */
export function candidateLine(c: ChatCandidate, t: T): string {
  const place = c.city ? placeLabel(t, c.city, c.band) : '';
  return [t('chat.dayOnly', { n: c.day }), place].filter(Boolean).join(' · ');
}

export function messageWords(m: ChatMessage, t: T): { chip?: string; text: string } {
  return { chip: m.chip ? t(`chat.q.${m.chip}` as MessageKey) : undefined, text: m.text };
}
