/**
 * Grow Talk (founder, 30 Dec 2026; first called Grow Talk, renamed to plain English so every language reads it the same): an open, text-only community. Every plant has up to ten rooms, one per category
 * (seeds, watering, mould, harvest, recipes…), each with one fixed question, one reference picture (normal next
 * to problem) and an expert-checked summary. Growers reply in short typed posts; experts attach a verdict note
 * (Works, Partly, Myth); "Paati says" myth cards test old wisdom against experts.
 *
 * Built to last without code changes: categories, questions, pictures, symptom chips, myth cards and every limit
 * come from the server as content (`parseTalkCatalog`). The app keeps only safe defaults and hard bounds, drops
 * anything it does not understand (a new category key, an unknown reply kind, an icon it lacks) and never trusts a
 * limit outside its bounds. Pure rules on IST; the server runs the same checks.
 */
import { maskContacts } from './chat.ts';
import { similar } from './learn.ts';
import { istDayKey } from './time.ts';
import type { PlantId } from './plants.ts';
import type { Locale } from '../theme/tokens.ts';

/** The kinds of post. A kind the app does not know is shown as a plain note, never dropped. */
export const POST_KINDS = ['worked', 'try', 'avoid', 'question', 'paati', 'note'] as const;
export type PostKind = (typeof POST_KINDS)[number];
/** What a person can choose when writing (`note` is the fallback for kinds added later). */
export const WRITE_KINDS: readonly PostKind[] = ['worked', 'try', 'avoid', 'question', 'paati'];

export const VERDICTS = ['works', 'partly', 'myth'] as const;
export type Verdict = (typeof VERDICTS)[number];

export const BADGES = ['expert', 'mentor', 'grower', 'new'] as const;
export type TalkBadge = (typeof BADGES)[number];

export interface TalkLimits {
  /** Characters in a post (after cleaning). */
  minChars: number;
  maxChars: number;
  /** Line breaks kept in a post. */
  maxLines: number;
  /** Posts a person may write in a day (IST), across all rooms. */
  postsPerDay: number;
  /** Seconds between two posts in the same room. */
  cooldownSec: number;
  /** "Helped me" taps a day. */
  helpedPerDay: number;
  /** Reports a day. */
  reportsPerDay: number;
  /** Posts per page. */
  pageSize: number;
  /** Symptom chips on one question. */
  maxSymptoms: number;
}

/** What the app uses when the server says nothing (or nonsense). */
export const TALK_DEFAULTS: TalkLimits = {
  minChars: 2, maxChars: 280, maxLines: 4, postsPerDay: 20, cooldownSec: 30, helpedPerDay: 60, reportsPerDay: 10, pageSize: 20, maxSymptoms: 4,
};

/** The widest any server value may set a limit; outside this the default is kept. */
const BOUNDS: Record<keyof TalkLimits, [number, number]> = {
  minChars: [1, 20], maxChars: [40, 500], maxLines: [0, 10], postsPerDay: [1, 200], cooldownSec: [0, 600],
  helpedPerDay: [1, 500], reportsPerDay: [1, 50], pageSize: [5, 50], maxSymptoms: [0, 8],
};

/** Server limits made safe: each a whole number within its bounds, else the default; min never above max. */
export function clampLimits(raw: unknown): TalkLimits {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = { ...TALK_DEFAULTS };
  for (const k of Object.keys(BOUNDS) as Array<keyof TalkLimits>) {
    const v = src[k];
    const [lo, hi] = BOUNDS[k];
    if (typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= lo && v <= hi) out[k] = v;
  }
  if (out.minChars > out.maxChars) { out.minChars = TALK_DEFAULTS.minChars; out.maxChars = TALK_DEFAULTS.maxChars; }
  return out;
}

/** A word in the three app languages; Tamil and Kannada fall back to English when missing. */
export type L3 = { en: string; ta?: string; kn?: string };
export function pick3(x: L3 | null | undefined, locale: Locale): string {
  if (!x) return '';
  const v = locale === 'en' ? x.en : x[locale];
  return (typeof v === 'string' && v.trim() ? v : x.en ?? '').trim();
}

/** A room key the server sends: lowercase letters, digits and underscores, 2 to 40 long. */
const KEY = /^[a-z][a-z0-9_]{1,39}$/;
export const isTalkKey = (k: unknown): k is string => typeof k === 'string' && KEY.test(k);

const MAX_CATEGORIES = 12;
const MAX_MYTHS = 60;
const MAX_TEXT = 400;

export interface CatalogCategory { key: string; order: number; icon: string; title: L3 }
export interface CatalogRoom {
  id: string; plantId: PlantId; category: string; order: number; question: L3;
  /** The reference picture: what normal looks like next to the problem. Labels only in the catalog; the app maps refs to its bundled art. */
  picture: { normal: L3; problem: L3; ref: string } | null;
  symptoms: Array<{ key: string; label: L3 }>;
  summary: { text: L3; by: string; org: string; checkedOn: string } | null;
}
export interface CatalogMyth { id: string; category: string; plantIds: PlantId[]; claim: L3; verdict: Verdict; note: L3; by: string; org: string; checkedOn: string }
export interface TalkCatalog { version: number; limits: TalkLimits; categories: CatalogCategory[]; rooms: CatalogRoom[]; myths: CatalogMyth[] }

const asL3 = (v: unknown): L3 | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const s = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, MAX_TEXT) : undefined);
  const en = s(o.en);
  if (!en) return null;
  const ta = s(o.ta); const kn = s(o.kn);
  return { en, ...(ta ? { ta } : {}), ...(kn ? { kn } : {}) };
};
const asDate = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const asName = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 60) : '');

/**
 * The catalog as the app will use it. Tolerant by design: a bad entry is skipped, not fatal, so content can change
 * on the server any day and an older app still shows everything it understands. Rooms must point at a known plant
 * and a known category; categories and rooms are ordered by `order`, then key; ids are unique.
 */
export function parseTalkCatalog(raw: unknown, plants: ReadonlySet<string>): TalkCatalog {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const version = typeof o.version === 'number' && Number.isInteger(o.version) && o.version > 0 ? o.version : 1;
  const seenCat = new Set<string>();
  const categories: CatalogCategory[] = [];
  for (const c of Array.isArray(o.categories) ? o.categories : []) {
    if (!c || typeof c !== 'object') continue;
    const x = c as Record<string, unknown>;
    const title = asL3(x.title);
    if (!isTalkKey(x.key) || seenCat.has(x.key) || !title) continue;
    seenCat.add(x.key);
    categories.push({ key: x.key, order: typeof x.order === 'number' && Number.isFinite(x.order) ? x.order : 99, icon: typeof x.icon === 'string' ? x.icon.slice(0, 40) : '', title });
    if (categories.length >= MAX_CATEGORIES) break;
  }
  categories.sort((a, b) => a.order - b.order || a.key.localeCompare(b.key));
  const seenRoom = new Set<string>();
  const perPlant = new Map<string, number>();
  const rooms: CatalogRoom[] = [];
  for (const r of Array.isArray(o.rooms) ? o.rooms : []) {
    if (!r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    const question = asL3(x.question);
    if (!isTalkKey(x.id) || seenRoom.has(x.id) || typeof x.plantId !== 'string' || !plants.has(x.plantId)) continue;
    if (typeof x.category !== 'string' || !seenCat.has(x.category) || !question) continue;
    const n = perPlant.get(x.plantId) ?? 0;
    if (n >= MAX_CATEGORIES) continue;
    perPlant.set(x.plantId, n + 1);
    seenRoom.add(x.id);
    const p = x.picture && typeof x.picture === 'object' ? (x.picture as Record<string, unknown>) : null;
    const normal = p ? asL3(p.normal) : null; const problem = p ? asL3(p.problem) : null;
    const s = x.summary && typeof x.summary === 'object' ? (x.summary as Record<string, unknown>) : null;
    const sText = s ? asL3(s.text) : null;
    const symptoms: CatalogRoom['symptoms'] = [];
    const seenSym = new Set<string>();
    for (const sy of Array.isArray(x.symptoms) ? x.symptoms : []) {
      const y = sy && typeof sy === 'object' ? (sy as Record<string, unknown>) : null;
      const label = y ? asL3(y.label) : null;
      if (!y || !isTalkKey(y.key) || seenSym.has(y.key) || !label) continue;
      seenSym.add(y.key);
      symptoms.push({ key: y.key, label });
      if (symptoms.length >= 12) break;
    }
    rooms.push({
      id: x.id, plantId: x.plantId as PlantId, category: x.category, order: typeof x.order === 'number' && Number.isFinite(x.order) ? x.order : 99, question,
      picture: normal && problem ? { normal, problem, ref: typeof p?.ref === 'string' ? p.ref.slice(0, 60) : '' } : null,
      symptoms,
      summary: sText ? { text: sText, by: asName(s?.by), org: asName(s?.org), checkedOn: asDate(s?.checkedOn) } : null,
    });
  }
  const catOrder = new Map(categories.map((c, i) => [c.key, i]));
  rooms.sort((a, b) => a.plantId.localeCompare(b.plantId) || (catOrder.get(a.category) ?? 99) - (catOrder.get(b.category) ?? 99) || a.order - b.order);
  const seenMyth = new Set<string>();
  const myths: CatalogMyth[] = [];
  for (const m of Array.isArray(o.myths) ? o.myths : []) {
    if (!m || typeof m !== 'object') continue;
    const x = m as Record<string, unknown>;
    const claim = asL3(x.claim); const note = asL3(x.note);
    if (!isTalkKey(x.id) || seenMyth.has(x.id) || !claim || !note || !VERDICTS.includes(x.verdict as Verdict)) continue;
    if (typeof x.category !== 'string' || !seenCat.has(x.category)) continue;
    seenMyth.add(x.id);
    myths.push({
      id: x.id, category: x.category, claim, note, verdict: x.verdict as Verdict, by: asName(x.by), org: asName(x.org), checkedOn: asDate(x.checkedOn),
      plantIds: (Array.isArray(x.plantIds) ? x.plantIds : []).filter((p): p is PlantId => typeof p === 'string' && plants.has(p)),
    });
    if (myths.length >= MAX_MYTHS) break;
  }
  return { version, limits: clampLimits(o.limits), categories, rooms, myths };
}

/**
 * A post as it will be stored: Unicode-normalised, with control, zero-width and direction-override characters
 * removed (they hide text or flip it to spoof), runs of spaces folded, at most `maxLines` line breaks, trimmed.
 */
export function cleanPostText(raw: string, maxLines: number): string {
  if (typeof raw !== 'string') return '';
  let s = raw.normalize('NFC')
    // C0/C1 controls except tab and newline, zero-width, word joiner, BOM, bidi embeddings, overrides and isolates.
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n');
  let lines = 0;
  s = s.replace(/\n/g, () => (++lines <= maxLines ? '\n' : ' '));
  return s.trim();
}

export type PostCheck =
  | { ok: true; text: string; masked: boolean; symptoms: string[] }
  | { ok: false; reason: 'too_short' | 'too_long' | 'daily_cap' | 'cooldown' | 'gate' | 'kind' | 'duplicate' | 'paused'; waitSec?: number; duplicateOf?: string };

/** Who may write: a paused account never; someone without a counted snap yet only reads (the cheapest spam stop). */
export type PostGate = 'ok' | 'first_snap' | 'paused';

/**
 * A post before it goes: the person may write, the kind fits (Paati says and questions only start a thread, a
 * reply is any other kind), the text is long enough and not too long, the day's and the room's pace allow it,
 * it is not a near-copy of the person's own recent post here, symptom chips are known and few, contacts masked.
 */
export function checkPost(x: {
  text: string; kind: PostKind; isReply: boolean; gate: PostGate; limits: TalkLimits; now: Date;
  postedToday: number; lastInRoomAt: string | null; myRecent: ReadonlyArray<{ id: string; text: string }>;
  symptoms?: readonly string[]; allowedSymptoms?: ReadonlySet<string>;
}): PostCheck {
  if (x.gate === 'paused') return { ok: false, reason: 'paused' };
  if (x.gate !== 'ok') return { ok: false, reason: 'gate' };
  if (!WRITE_KINDS.includes(x.kind) || (x.isReply && (x.kind === 'paati' || x.kind === 'question'))) return { ok: false, reason: 'kind' };
  const t = cleanPostText(x.text, x.limits.maxLines);
  const len = [...t].length;
  if (len < x.limits.minChars) return { ok: false, reason: 'too_short' };
  if (len > x.limits.maxChars) return { ok: false, reason: 'too_long' };
  if (x.postedToday >= x.limits.postsPerDay) return { ok: false, reason: 'daily_cap' };
  if (x.lastInRoomAt) {
    const since = (x.now.getTime() - new Date(x.lastInRoomAt).getTime()) / 1000;
    if (Number.isFinite(since) && since >= 0 && since < x.limits.cooldownSec) return { ok: false, reason: 'cooldown', waitSec: Math.ceil(x.limits.cooldownSec - since) };
  }
  const dup = x.myRecent.find((p) => similar(p.text, t));
  if (dup) return { ok: false, reason: 'duplicate', duplicateOf: dup.id };
  const allowed = x.allowedSymptoms ?? new Set<string>();
  const symptoms = x.kind === 'question' && !x.isReply
    ? [...new Set((x.symptoms ?? []).filter((s) => allowed.has(s)))].slice(0, x.limits.maxSymptoms)
    : [];
  const m = maskContacts(t);
  return { ok: true, text: m.text, masked: m.masked, symptoms };
}

/** The badge by a name: a verified expert; a mentor (3 harvests of this plant and 10 helpful posts); a grower (1 harvest); new. */
export function badgeFor(x: { expert: boolean; harvests: number; helpedPosts: number }): TalkBadge {
  if (x.expert) return 'expert';
  if (x.harvests >= 3 && x.helpedPosts >= 10) return 'mentor';
  if (x.harvests >= 1) return 'grower';
  return 'new';
}

export type HelpCheck = { ok: true } | { ok: false; reason: 'own' | 'daily_cap' };
/** "Helped me": never on your own post; taking it back is always free; new taps count against the day's cap. */
export function canHelp(x: { mine: boolean; on: boolean; already: boolean; helpedToday: number; limits: TalkLimits }): HelpCheck {
  if (!x.on || x.already) return { ok: true };
  if (x.mine) return { ok: false, reason: 'own' };
  if (x.helpedToday >= x.limits.helpedPerDay) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}

export type TalkSort = 'helpful' | 'newest' | 'city';
const BADGE_WEIGHT: Record<TalkBadge, number> = { expert: 3, mentor: 2, grower: 1.4, new: 1 };

export interface RankablePost { id: string; helped: number; badge: TalkBadge; createdAt: string; solved: boolean; hasNote: boolean; city: string | null }

/**
 * The order of posts. Helpful: solved and expert-noted first, then helpful taps weighted by who wrote them
 * (an expert's word counts more than a first-timer's), gently fading with age (half after 60 days) so old
 * answers do not sit on top for ever. Newest: by time. My city: that city's posts first, each half by helpful.
 * Ties break on time, then id, so the order never jumps between loads.
 */
export function rankPosts<T extends RankablePost>(posts: readonly T[], sort: TalkSort, ctx: { now: Date; city: string | null }): T[] {
  const age = (p: T) => Math.max(0, (ctx.now.getTime() - new Date(p.createdAt).getTime()) / 86_400_000);
  const score = (p: T) => (p.solved ? 1000 : 0) + (p.hasNote ? 500 : 0) + (Math.log1p(Math.max(0, p.helped)) * BADGE_WEIGHT[p.badge] * 10) / (1 + age(p) / 60);
  const tie = (a: T, b: T) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
  const byHelpful = (a: T, b: T) => score(b) - score(a) || tie(a, b);
  const list = [...posts];
  if (sort === 'newest') return list.sort(tie);
  if (sort === 'city' && ctx.city) {
    const c = ctx.city.trim().toLowerCase();
    const here = (p: T) => (p.city ?? '').trim().toLowerCase() === c;
    return list.sort((a, b) => Number(here(b)) - Number(here(a)) || byHelpful(a, b));
  }
  return list.sort(byHelpful);
}

/** The month a post was written, as "YYYY-MM" on IST: replies show "Chennai · Dec" so a summer tip is read as one. */
export const postMonth = (at: string | Date): string => istDayKey(typeof at === 'string' ? new Date(at) : at).slice(0, 7);

/** "New since you last looked": posts after the last visit, never counting your own. */
export function newSince(posts: ReadonlyArray<{ createdAt: string; mine: boolean }>, lastSeenAt: string | null): number {
  if (!lastSeenAt) return 0;
  const t = new Date(lastSeenAt).getTime();
  if (!Number.isFinite(t)) return 0;
  return posts.filter((p) => !p.mine && new Date(p.createdAt).getTime() > t).length;
}

/** A guess on a myth card: right, or close (Partly when the truth is Works or Myth, or the other way), or wrong. */
export function mythGuess(truth: Verdict, guess: Verdict): 'right' | 'close' | 'wrong' {
  if (truth === guess) return 'right';
  if (truth === 'partly' || guess === 'partly') return 'close';
  return 'wrong';
}

/** The myth cards for a plant: its own first, then the ones for every plant; already answered ones last. */
export function mythsFor<M extends { id: string; plantIds: readonly string[] }>(myths: readonly M[], plantId: string | null, answered: ReadonlySet<string>): M[] {
  const mine = (m: M) => (plantId && m.plantIds.includes(plantId) ? 0 : m.plantIds.length === 0 ? 1 : 2);
  return myths
    .filter((m) => !plantId || m.plantIds.length === 0 || m.plantIds.includes(plantId))
    .map((m, i) => ({ m, i }))
    .sort((a, b) => Number(answered.has(a.m.id)) - Number(answered.has(b.m.id)) || mine(a.m) - mine(b.m) || a.i - b.i)
    .map((x) => x.m);
}

/** An opaque page cursor: the position, checked on the way back in (a bad cursor starts from the top). */
export const encodeCursor = (n: number): string => `p${Math.max(0, Math.floor(n))}`;
export function decodeCursor(c: string | null | undefined): number {
  if (typeof c !== 'string') return 0;
  const m = c.match(/^p(\d{1,6})$/);
  return m ? Number(m[1]) : 0;
}

/** Days on Nel after which someone without a counted snap may post (a watcher who never grows can still help). */
export const TALK_NEW_ACCOUNT_DAYS = 7;

/** Whether this person may write: never while paused; after a first counted snap, or after a week on Nel. */
export function talkGate(x: { paused: boolean; countedSnaps: number; joinedOn: string | null; now: Date }): PostGate {
  if (x.paused) return 'paused';
  if (x.countedSnaps > 0) return 'ok';
  if (!x.joinedOn || !/^\d{4}-\d{2}-\d{2}$/.test(x.joinedOn)) return 'first_snap';
  const days = (new Date(`${istDayKey(x.now)}T00:00:00Z`).getTime() - new Date(`${x.joinedOn}T00:00:00Z`).getTime()) / 86_400_000;
  return Number.isFinite(days) && days >= TALK_NEW_ACCOUNT_DAYS ? 'ok' : 'first_snap';
}
