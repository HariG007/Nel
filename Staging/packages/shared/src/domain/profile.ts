/**
 * Grower profiles (PRD 6.2, 6.3, 7.9, 16.6): what a watcher may see, the follow button, intro stories, the Wall of
 * cheers, and report, mute and block. Pure rules; the server applies the same ones.
 */
import { isCheerReaction, isCustomCheer, type CheerReaction } from './watch.ts';
import { cleanPostText } from './talk.ts';
import { normalizeSearch } from './search.ts';

export type ProfilePrivacy = 'public' | 'followers' | 'private';
export type ProfileFollow = 'none' | 'following' | 'requested';

/** What the profile screen may show this viewer. Blocking hides content both ways (PRD 16.6). */
export type ProfileAccess = 'full' | 'locked' | 'blocked';

export function profileAccess(p: { privacy: ProfilePrivacy; follow: ProfileFollow; blocked: boolean; blockedMe?: boolean }): ProfileAccess {
  if (p.blocked || p.blockedMe) return 'blocked';
  if (p.privacy !== 'public' && p.follow !== 'following') return 'locked';
  return 'full';
}

/** The follow button: Follow, Request (followers-only and private growers approve), Requested, Following. */
export type FollowAction = 'follow' | 'request' | 'requested' | 'following';
export function followAction(p: { privacy: ProfilePrivacy; follow: ProfileFollow }): FollowAction {
  if (p.follow === 'following') return 'following';
  if (p.follow === 'requested') return 'requested';
  return p.privacy === 'public' ? 'follow' : 'request';
}

/** Anti-spam (PRD 6.2): follow requests to followers-only growers are rate-limited per day. */
export const FOLLOW_REQUESTS_PER_DAY = 20;

// ---------------------------------------------------------------------------------------------------------------
// Intro story (7.9): a 3-card story (who I am, why I grow, what I'm growing) or a 30 to 60 second video.

export const INTRO_CARDS = ['who', 'why', 'what'] as const;
export type IntroCard = (typeof INTRO_CARDS)[number];
export const INTRO_CARD_MAX = 140;
export const INTRO_VIDEO_SECONDS = { min: 30, max: 60 } as const;

export type IntroStory =
  | { kind: 'cards'; cards: Partial<Record<IntroCard, string>>; featured: boolean }
  | { kind: 'video'; url: string; seconds: number; posterUrl: string | null; featured: boolean };

export type IntroCheck = { ok: true } | { ok: false; reason: 'empty' | 'too_long' | 'contact' | 'video_length'; card?: IntroCard };

/** Each intro answer is at most this many lines (founder, 30 Dec 2026): extra line breaks fold into spaces. */
export const INTRO_MAX_LINES = 4;

/** No phone numbers, @handles or e-mail in a public story: no home or contact reveal (PRD 7.9, 16.1). */
const CONTACT = /(\+?\d[\d\s-]{7,}\d)|(@[a-z0-9_.]{2,})|([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i;
/**
 * No links of any shape: a scheme, www., a bare domain on a common ending ("nel.app", "bit.ly/x"), chat links
 * (wa.me, t.me), or a link hidden behind a dot written as a word ("nel dot com").
 */
const LINK = /([a-z][a-z0-9+.-]*:\/\/)|(\bwww\.)|(\b[a-z0-9-]{2,}\s*(\.|\(dot\)|\[dot\]|\sdot\s)\s*(com|in|net|org|io|app|me|ly|co|xyz|link|site|shop|info|online|store|gg|tv|to|page|bio)\b)|(\b(wa|t)\.me\b)|((javascript|data|vbscript)\s*:)/i;
/** No markup: HTML tags, Markdown links or images, or template braces. */
const MARKUP = /(<\s*\/?\s*[a-z!][^>]*>)|(!?\[[^\]]*\]\([^)]*\))|(\{\{|\}\}|\$\{)/i;

/** An answer as it will be saved: Unicode-normalised, invisible and control characters out, spaces folded, 4 lines. */
export function cleanIntroText(raw: unknown): string {
  return cleanPostText(typeof raw === 'string' ? raw : '', INTRO_MAX_LINES - 1);
}

export type IntroFieldCheck = { ok: true; text: string } | { ok: false; reason: 'too_long' | 'link' | 'contact' | 'markup' };

/**
 * One intro answer, checked the same way here and on the server: cleaned, within INTRO_CARD_MAX characters, and with
 * no link, contact or markup. Plain words are never blocked (the server stores text as data, never as code, so a
 * word like "select" is just a word).
 */
export function checkIntroField(raw: unknown): IntroFieldCheck {
  const text = cleanIntroText(raw);
  if ([...text].length > INTRO_CARD_MAX) return { ok: false, reason: 'too_long' };
  if (LINK.test(text)) return { ok: false, reason: 'link' };
  if (CONTACT.test(text)) return { ok: false, reason: 'contact' };
  if (MARKUP.test(text)) return { ok: false, reason: 'markup' };
  return { ok: true, text };
}

/**
 * Any short public text (an intro answer, a feed post's line): cleaned to at most `maxLines` lines, within `maxChars`,
 * with no link, contact or markup. The same check runs on the server.
 */
export function checkPublicText(raw: unknown, maxChars: number, maxLines: number): IntroFieldCheck {
  const text = cleanPostText(typeof raw === 'string' ? raw : '', Math.max(0, maxLines - 1));
  if ([...text].length > maxChars) return { ok: false, reason: 'too_long' };
  if (LINK.test(text)) return { ok: false, reason: 'link' };
  if (CONTACT.test(text)) return { ok: false, reason: 'contact' };
  if (MARKUP.test(text)) return { ok: false, reason: 'markup' };
  return { ok: true, text };
}

export function checkIntro(story: IntroStory): IntroCheck {
  if (story.kind === 'video') {
    return story.seconds >= INTRO_VIDEO_SECONDS.min && story.seconds <= INTRO_VIDEO_SECONDS.max ? { ok: true } : { ok: false, reason: 'video_length' };
  }
  const filled = INTRO_CARDS.filter((k) => cleanIntroText(story.cards[k]).length > 0);
  if (!filled.length) return { ok: false, reason: 'empty' };
  for (const k of filled) {
    const c = checkIntroField(story.cards[k]);
    if (!c.ok) return { ok: false, reason: c.reason === 'too_long' ? 'too_long' : 'contact', card: k };
  }
  return { ok: true };
}

/** The cards to show, in order, skipping empty ones. */
export function introCards(story: IntroStory | null): Array<{ key: IntroCard; text: string }> {
  if (!story || story.kind !== 'cards') return [];
  return INTRO_CARDS.flatMap((k) => { const text = (story.cards[k] ?? '').trim(); return text ? [{ key: k, text }] : []; });
}

// ---------------------------------------------------------------------------------------------------------------
// Wall of cheers (6.3)

export interface WallSummary {
  total: number;
  /** Stickers, most first; ties keep the sticker order. */
  stickers: Array<{ reaction: CheerReaction; count: number }>;
}

const ORDER: readonly CheerReaction[] = ['heart', 'adore', 'amazing', 'bravo', 'aww'];

/**
 * The wall: every preset (even at nothing), then each emoji given through "+" that has cheers, most first; a tie keeps
 * the presets' order, and custom emojis after them. A key that is not a real cheer is ignored.
 */
export function wallSummary(wall: Readonly<Record<string, number>>): WallSummary {
  const count = (k: string) => Math.max(0, Math.floor(Number.isFinite(wall[k]) ? wall[k]! : 0));
  const custom = Object.keys(wall).filter((k) => isCustomCheer(k) && isCheerReaction(k) && count(k) > 0) as CheerReaction[];
  const rank = (r: CheerReaction) => { const i = ORDER.indexOf(r); return i < 0 ? ORDER.length + custom.indexOf(r) : i; };
  const stickers = [...ORDER, ...custom].map((reaction) => ({ reaction, count: count(reaction) }))
    .sort((a, b) => b.count - a.count || rank(a.reaction) - rank(b.reaction));
  return { total: stickers.reduce((s, x) => s + x.count, 0), stickers };
}

/** Top cheerers show only when the grower opted in, and never a blocked or hidden name (PRD 6.3, 16.6). */
export function shownCheerers(top: readonly string[] | null, hidden: ReadonlySet<string>, max = 3): string[] {
  if (!top) return [];
  return top.filter((n) => !hidden.has(n)).slice(0, max);
}

// ---------------------------------------------------------------------------------------------------------------
// Reports (16.6)

export const REPORT_REASONS = ['spam', 'unsafe', 'location', 'impersonation', 'self_harm', 'other'] as const;
/** After this many distinct reporters, a profile or post is hidden until a moderator looks at it. */
export const AUTO_HIDE_REPORTS = 3;

export function autoHidden(reporters: ReadonlySet<string>): boolean {
  return reporters.size >= AUTO_HIDE_REPORTS;
}

// ---------------------------------------------------------------------------------------------------------------
// Grow this too (6.6)

/** The original grower earns this when the new plant reaches Day 3 (draft amount). */
export const INSPIRATION_XP = 50;
export const INSPIRATION_DAY = 3;

/** Inspiration XP needs distinct accounts and devices, Day 3 reached, and is paid once per new plant (PRD 6.6). */
export function inspirationEarned(o: { inspirerId: string; starterId: string; sameDevice: boolean; newPlantDay: number; alreadyPaid: boolean }): boolean {
  return o.inspirerId !== o.starterId && !o.sameDevice && o.newPlantDay >= INSPIRATION_DAY && !o.alreadyPaid;
}

// ---------------------------------------------------------------------------------------------------------------
// Followers and following (founder, 30 Dec 2026): one search over both lists.

export interface PersonLike { nickname: string; city: string | null }

/**
 * People whose nickname or city matches every word of the query (case, accents and extra spaces ignored), names
 * that start with the query first, then the rest in their own order. An empty query returns the list as it is.
 */
export function searchPeople<T extends PersonLike>(people: readonly T[], query: unknown): T[] {
  const q = normalizeSearch(typeof query === 'string' ? query.slice(0, 60) : '');
  if (!q) return [...people];
  const words = q.split(' ').filter(Boolean);
  const hits = people.filter((p) => {
    const hay = normalizeSearch(`${p.nickname} ${p.city ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
  const starts = (p: T) => (normalizeSearch(p.nickname).startsWith(q) ? 0 : 1);
  return hits.map((p, i) => ({ p, i })).sort((a, b) => starts(a.p) - starts(b.p) || a.i - b.i).map((x) => x.p);
}
