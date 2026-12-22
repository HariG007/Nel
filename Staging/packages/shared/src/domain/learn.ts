/**
 * Learning Hub and Ask a farmer (PRD 7.8): curated learnings from real agri people, and a monthly Q&A where users
 * ask and upvote questions, the admin picks some and the answers are published in the Hub. Pure rules on IST.
 */
import { maskContacts } from './chat.ts';
import { normalizeSearch } from './search.ts';
import { istDayKey, IST_OFFSET_MIN } from './time.ts';
import type { PlantId } from './plants.ts';
import type { Locale } from '../theme/tokens.ts';

export const LEARN_KINDS = ['video', 'field_tip', 'interview', 'myth', 'seasonal'] as const;
export type LearnKind = (typeof LEARN_KINDS)[number];

export const SEASONS = ['summer', 'monsoon', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

export const LEARN_REGIONS = ['bengaluru', 'tamil_nadu'] as const;
export type LearnRegion = (typeof LEARN_REGIONS)[number];

/** Saved items per account. */
export const LEARN_SAVED_MAX = 200;

/** Ask a farmer: questions are short, a person asks a few a month and upvotes a handful a day. */
export const QNA_MIN_CHARS = 10;
export const QNA_MAX_CHARS = 140;
export const QNA_PER_MONTH = 3;
export const QNA_VOTES_PER_DAY = 10;
/** Questions for this month's session close this many days before it. */
export const QNA_CLOSE_DAYS_BEFORE = 2;

/**
 * Seasons as South Indian growers feel them: summer March to May, the monsoon June to September, the cool season
 * October to February (the north-east monsoon rains in Tamil Nadu fall inside it).
 */
export function seasonOf(now: Date): Season {
  const m = Number(istDayKey(now).slice(5, 7));
  if (m >= 3 && m <= 5) return 'summer';
  if (m >= 6 && m <= 9) return 'monsoon';
  return 'winter';
}

/** The Hub region for a city: Bengaluru, or anywhere in Tamil Nadu; null elsewhere (region filter hidden). */
const TN_CITIES = new Set(['chennai', 'coimbatore', 'madurai', 'tiruchirappalli', 'trichy', 'salem', 'tirunelveli', 'erode', 'vellore', 'thanjavur', 'hosur']);
export function regionOf(city: string | null | undefined): LearnRegion | null {
  const c = (city ?? '').trim().toLowerCase();
  if (!c) return null;
  if (c === 'bengaluru' || c === 'bangalore') return 'bengaluru';
  return TN_CITIES.has(c) ? 'tamil_nadu' : null;
}

/**
 * A YouTube video id from a link the admin pasted, or null. Only youtube.com and youtu.be links count (no other
 * host is ever embedded or opened from the Hub), and an id is exactly 11 URL-safe characters.
 */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  // Parsed by hand: no URL class on every runtime, and a strict pattern is safer than a lenient parser.
  const m = url.trim().match(/^https:\/\/([^/?#@\s]+)(\/[^?#\s]*)?(\?[^#\s]*)?(#\S*)?$/i);
  if (!m) return null;
  const host = m[1]!.toLowerCase().replace(/^(www|m)\./, '');
  const path = m[2] ?? '/';
  const query = m[3] ?? '';
  let id: string | null = null;
  if (host === 'youtu.be') id = path.slice(1).split('/')[0] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (path === '/watch') id = query.slice(1).split('&').map((kv) => kv.split('=')).find(([k]) => k === 'v')?.[1] ?? null;
    else id = path.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** Privacy-enhanced embed (no cookies until play) and the plain watch link for Lite mode and the YouTube app. */
export function youtubeLinks(id: string, lang: Locale): { embed: string; watch: string } {
  const hl = lang === 'en' ? 'en' : lang;
  return {
    embed: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1&cc_load_policy=1&cc_lang_pref=${hl}&hl=${hl}`,
    watch: `https://www.youtube.com/watch?v=${id}`,
  };
}

/**
 * How a video shows: embedded, a link out in Lite mode (no player loads, so no data until the person chooses), or
 * unavailable offline (the text stays readable).
 */
export type VideoMode = 'embed' | 'link' | 'offline';
export function videoMode(x: { lite: boolean; online: boolean }): VideoMode {
  if (!x.online) return 'offline';
  return x.lite ? 'link' : 'embed';
}

export interface LearnFacets { plantId: PlantId | null; season: Season | null; region: LearnRegion | null; language: Locale | null; savedOnly: boolean }

export interface LearnFacetItem {
  id: string; kind: LearnKind; plantIds: readonly PlantId[]; seasons: readonly Season[]; regions: readonly LearnRegion[];
  language: Locale; subtitles: readonly Locale[]; saved: boolean; pinned: boolean; publishedAt: string; title: string; summary: string;
}

/**
 * Filters by crop, season, region and language. An item with no plants, seasons or regions applies to all of them.
 * A language filter keeps items spoken in it or subtitled in it.
 */
export function filterLearn<T extends LearnFacetItem>(items: readonly T[], f: LearnFacets): T[] {
  return items.filter((it) =>
    (!f.savedOnly || it.saved)
    && (!f.plantId || !it.plantIds.length || it.plantIds.includes(f.plantId))
    && (!f.season || !it.seasons.length || it.seasons.includes(f.season))
    && (!f.region || !it.regions.length || it.regions.includes(f.region))
    && (!f.language || it.language === f.language || it.subtitles.includes(f.language)));
}

/**
 * Hub order: pinned by an expert or the admin first, then what fits my plants, then this season, then my language,
 * then newest. Ties keep the order they came in.
 */
export function orderLearn<T extends LearnFacetItem>(items: readonly T[], ctx: { myPlants: readonly PlantId[]; season: Season; locale: Locale }): T[] {
  const score = (it: T) =>
    (it.pinned ? 8 : 0)
    + (it.plantIds.some((p) => ctx.myPlants.includes(p)) ? 4 : 0)
    + (it.seasons.includes(ctx.season) ? 2 : 0)
    + (it.language === ctx.locale || it.subtitles.includes(ctx.locale) ? 1 : 0);
  return items.map((it, i) => ({ it, i, s: score(it) }))
    .sort((a, b) => b.s - a.s || b.it.publishedAt.localeCompare(a.it.publishedAt) || a.i - b.i)
    .map((x) => x.it);
}

/** Search inside the Hub: title and summary words, in any of the three languages. */
export function searchLearn<T extends LearnFacetItem>(items: readonly T[], query: string): T[] {
  const q = normalizeSearch(query);
  if (!q) return [...items];
  const words = q.split(' ');
  return items.filter((it) => {
    const hay = normalizeSearch(`${it.title} ${it.summary}`);
    return words.every((w) => hay.includes(w));
  });
}

export type SaveCheck = { ok: true } | { ok: false; reason: 'full' };
export function canSave(savedCount: number, alreadySaved: boolean): SaveCheck {
  if (alreadySaved) return { ok: true };
  return savedCount >= LEARN_SAVED_MAX ? { ok: false, reason: 'full' } : { ok: true };
}

/** Whether the person reads this item in their language: spoken in it, or subtitled. */
export function readsIn(it: Pick<LearnFacetItem, 'language' | 'subtitles'>, locale: Locale): 'spoken' | 'subtitled' | 'other' {
  if (it.language === locale) return 'spoken';
  return it.subtitles.includes(locale) ? 'subtitled' : 'other';
}

// Ask a farmer ----------------------------------------------------------------------------------------------------

export type SessionStatus = 'upcoming' | 'live' | 'done';

/** A session's state by the clock: live from its start for its length (default an hour), done after. */
export function sessionStatus(startsAt: string, now: Date, minutes = 60): SessionStatus {
  const s = new Date(startsAt).getTime();
  const t = now.getTime();
  if (t < s) return 'upcoming';
  return t < s + minutes * 60_000 ? 'live' : 'done';
}

/** Questions close QNA_CLOSE_DAYS_BEFORE days before the session (at IST midnight of that day). */
export function questionsCloseAt(startsAt: string): Date {
  const day = istDayKey(new Date(startsAt));
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - QNA_CLOSE_DAYS_BEFORE) - IST_OFFSET_MIN * 60_000);
}

export type AskCheck =
  | { ok: true; text: string; masked: boolean }
  | { ok: false; reason: 'too_short' | 'too_long' | 'monthly_cap' | 'closed' | 'duplicate'; duplicateOf?: string };

/**
 * A question as it will be posted: trimmed, contacts masked, 10 to 140 characters, 3 a month, before questions
 * close, and not a near-copy of one already asked (then the person is pointed to upvote that one).
 */
export function checkQuestion(x: {
  text: string; askedThisMonth: number; now: Date; sessionStartsAt: string; existing: ReadonlyArray<{ id: string; text: string }>;
}): AskCheck {
  if (x.now.getTime() >= questionsCloseAt(x.sessionStartsAt).getTime()) return { ok: false, reason: 'closed' };
  const t = x.text.trim().replace(/\s+/g, ' ');
  const n = [...t].length;
  if (n < QNA_MIN_CHARS) return { ok: false, reason: 'too_short' };
  if (n > QNA_MAX_CHARS) return { ok: false, reason: 'too_long' };
  if (x.askedThisMonth >= QNA_PER_MONTH) return { ok: false, reason: 'monthly_cap' };
  const dup = x.existing.find((q) => similar(q.text, t));
  if (dup) return { ok: false, reason: 'duplicate', duplicateOf: dup.id };
  const m = maskContacts(t);
  return { ok: true, text: m.text, masked: m.masked };
}

/** Two questions are near-copies when most of their words (3 letters or more) are the same. */
export function similar(a: string, b: string): boolean {
  const words = (s: string) => new Set(normalizeSearch(s).split(' ').filter((w) => [...w].length >= 3));
  const A = words(a); const B = words(b);
  if (A.size < 2 || B.size < 2) return normalizeSearch(a) === normalizeSearch(b);
  let same = 0;
  for (const w of A) if (B.has(w)) same += 1;
  return same / Math.max(A.size, B.size) >= 0.8;
}

export type QuestionVoteCheck = { ok: true } | { ok: false; reason: 'own' | 'daily_cap' | 'closed' };
export function canVoteQuestion(x: { mine: boolean; votedToday: number; alreadyVoted: boolean; closed: boolean }): QuestionVoteCheck {
  if (x.mine) return { ok: false, reason: 'own' };
  if (x.closed) return { ok: false, reason: 'closed' };
  // Taking a vote back is always allowed and does not count.
  if (!x.alreadyVoted && x.votedToday >= QNA_VOTES_PER_DAY) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}

/** The question board: picked and answered first (they lead to the session), then by votes, then oldest first. */
export function orderQuestions<Q extends { status: 'open' | 'picked' | 'answered'; votes: number; askedAt: string }>(qs: readonly Q[]): Q[] {
  const rank = { answered: 0, picked: 1, open: 2 } as const;
  return [...qs].sort((a, b) => rank[a.status] - rank[b.status] || b.votes - a.votes || a.askedAt.localeCompare(b.askedAt));
}

/** IST month key ("2026-12") for counting a person's questions. */
export function monthKey(now: Date): string {
  return istDayKey(now).slice(0, 7);
}
