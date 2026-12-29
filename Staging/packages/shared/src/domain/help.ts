/**
 * Help (S52): the questions people ask, grouped by topic, searched on the phone in whatever language the app is in.
 * The words live in i18n (`help.q.<id>`, `help.a.<id>`); this file holds the order and the search. Pure.
 */

export const HELP_TOPICS = ['streaks', 'snaps', 'plants', 'credits', 'watching', 'shop', 'privacy', 'account'] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

export const FAQ: ReadonlyArray<{ id: string; topic: HelpTopic }> = [
  { id: 'counts', topic: 'streaks' },
  { id: 'missed', topic: 'streaks' },
  { id: 'travel', topic: 'streaks' },
  { id: 'live', topic: 'snaps' },
  { id: 'nonet', topic: 'snaps' },
  { id: 'morning', topic: 'snaps' },
  { id: 'unlock', topic: 'plants' },
  { id: 'failed', topic: 'plants' },
  { id: 'credits', topic: 'credits' },
  { id: 'cash', topic: 'credits' },
  { id: 'cheer', topic: 'watching' },
  { id: 'shop', topic: 'shop' },
  { id: 'location', topic: 'privacy' },
  { id: 'private', topic: 'privacy' },
  { id: 'phone', topic: 'account' },
  { id: 'delete', topic: 'account' },
];

/** Lower case, no accents, single spaces: so "STREAK  freeze" finds "Streak Freeze". Tamil and Kannada pass as they are. */
export function normalizeText(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Entries whose question or answer holds every word typed, questions that match first. Empty search: all of them. */
export function searchFaq<T extends { q: string; a: string }>(entries: readonly T[], query: string): T[] {
  const words = normalizeText(query).split(' ').filter(Boolean);
  if (!words.length) return [...entries];
  const scored = entries
    .map((e, i) => {
      const q = normalizeText(e.q);
      const all = `${q} ${normalizeText(e.a)}`;
      if (!words.every((w) => all.includes(w))) return null;
      return { e, i, inQ: words.filter((w) => q.includes(w)).length };
    })
    .filter((x): x is { e: T; i: number; inQ: number } => x !== null);
  scored.sort((a, b) => b.inQ - a.inQ || a.i - b.i);
  return scored.map((x) => x.e);
}

/** The legal pages (S53, PRD 20.5), in the order they are listed. */
export const LEGAL_DOCS = ['privacy', 'terms', 'guidelines', 'credits', 'safety', 'notices'] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
