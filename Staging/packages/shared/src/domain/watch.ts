/**
 * Watch helpers on top of the cheer limits in limits.ts (PRD 6.1, 6.3, 6.4).
 * Counting rules (one per grower per day, daily cap, 3 for the watcher streak) stay in limits.ts.
 */
import { istDayKey, istMinuteOfDay } from './time.ts';
import { LIMITS, type Cheer } from './limits.ts';

/**
 * The quick cheers (founder, 27 Dec 2026, after LinkedIn's reactions and WhatsApp's "+"): five presets, and any
 * single emoji through "+". Still no free-text comments: a cheer is one emoji, checked on the server.
 *   heart (the plain tap) · adore · amazing · bravo · aww (support on a tough day)
 */
export const CHEER_REACTIONS = ['heart', 'adore', 'amazing', 'bravo', 'aww'] as const;
export type PresetCheer = (typeof CHEER_REACTIONS)[number];
/** Any one emoji picked through "+", stored as "e:" and the emoji. */
export type CustomCheer = `e:${string}`;
export type CheerReaction = PresetCheer | CustomCheer;
/** Each preset as an emoji, the phone's own (Noto on Android). */
export const CHEER_EMOJI: Record<PresetCheer, string> = {
  heart: '\u{1F49A}', adore: '\u{1F60D}', amazing: '\u{1F929}', bravo: '\u{1F44F}', aww: '\u{1F622}',
};
/** The cheer a plain tap or a double-tap sends. */
export const DEFAULT_CHEER: PresetCheer = 'heart';
/** Ready under "+", one tap each: the garden's own and a few happy ones. */
export const SUGGESTED_EMOJI: readonly string[] = ['\u{1F331}', '\u{1F33F}', '\u{1F33B}', '\u{1F525}', '\u{1F4AA}', '\u{1F64C}', '\u{1F973}', '\u{1F4A7}'];

const isPreset = (x: unknown): x is PresetCheer => typeof x === 'string' && (CHEER_REACTIONS as readonly string[]).includes(x);
/** A cheer the app and the server accept: a preset, or "e:" and exactly one emoji. */
export function isCheerReaction(x: unknown): x is CheerReaction {
  if (isPreset(x)) return true;
  return typeof x === 'string' && x.startsWith('e:') && isSingleEmoji(x.slice(2));
}
export function isCustomCheer(x: string): x is CustomCheer {
  return x.startsWith('e:');
}
/** The emoji a cheer shows. */
export function cheerEmoji(r: CheerReaction): string {
  return isPreset(r) ? CHEER_EMOJI[r] : r.slice(2);
}
/** A custom cheer from one emoji, or null if it is not exactly one emoji. */
export function customCheer(emoji: string): CustomCheer | null {
  return isSingleEmoji(emoji) ? `e:${emoji}` : null;
}
/** Every cheer on a plant, presets and custom alike. */
export function cheerTotal(counts: Readonly<Record<string, number>>): number {
  return Object.values(counts).reduce((n, c) => n + (Number.isFinite(c) && c > 0 ? c : 0), 0);
}

// One emoji, as the keyboard sends it: a base pictograph with an optional skin tone and presentation selector,
// joined to more of the same by zero-width joiners (a family, a profession); or a flag (two regional letters, or a
// black flag with tag letters); or a keycap (0 to 9, # or *, an optional selector, then the keycap mark). Code points,
// so it needs no Unicode tables the phone's engine may lack. Anything else (a letter, two emojis, a space) is refused.
const ZWJ = 0x200d, VS16 = 0xfe0f, KEYCAP = 0x20e3, TAG_END = 0xe007f;
const isBase = (c: number) =>
  (c >= 0x1f000 && c <= 0x1faff && !(c >= 0x1f1e6 && c <= 0x1f1ff) && !(c >= 0x1f3fb && c <= 0x1f3ff))
  || (c >= 0x2600 && c <= 0x27bf) || (c >= 0x2300 && c <= 0x23ff) || (c >= 0x2b00 && c <= 0x2bff)
  || (c >= 0x2190 && c <= 0x21ff) || (c >= 0x25a0 && c <= 0x25ff) || c === 0x2934 || c === 0x2935
  || c === 0x3030 || c === 0x303d || c === 0x3297 || c === 0x3299 || c === 0x00a9 || c === 0x00ae || c === 0x2122
  || c === 0x203c || c === 0x2049 || c === 0x2139 || c === 0x24c2;
const isTone = (c: number) => c >= 0x1f3fb && c <= 0x1f3ff;
const isFlagLetter = (c: number) => c >= 0x1f1e6 && c <= 0x1f1ff;
const isTag = (c: number) => c >= 0xe0020 && c <= 0xe007e;
const isKeycapBase = (c: number) => (c >= 0x30 && c <= 0x39) || c === 0x23 || c === 0x2a;

/** Exactly one emoji (up to 10 code points), nothing before or after it. */
export function isSingleEmoji(s: string): boolean {
  if (typeof s !== 'string' || s.length === 0 || s.length > 28) return false;
  const cp = Array.from(s, (ch) => ch.codePointAt(0)!);
  if (cp.length > 10) return false;
  return emojiLength(cp, 0) === cp.length;
}

/** How many code points the emoji starting at `i` takes, or 0 if none starts there. */
function emojiLength(cp: readonly number[], i: number): number {
  const at = (k: number) => cp[k] ?? -1;
  // A flag: two regional letters.
  if (isFlagLetter(at(i))) return isFlagLetter(at(i + 1)) ? 2 : 0;
  // A keycap.
  if (isKeycapBase(at(i))) {
    let k = i + 1;
    if (at(k) === VS16) k++;
    return at(k) === KEYCAP ? k + 1 - i : 0;
  }
  if (!isBase(at(i))) return 0;
  let k = i + 1;
  const tail = () => { if (isTone(at(k))) k++; if (at(k) === VS16) k++; };
  tail();
  // A subdivision flag: the black flag, tag letters, the end tag.
  if (isTag(at(k))) { while (isTag(at(k))) k++; return at(k) === TAG_END ? k + 1 - i : 0; }
  while (at(k) === ZWJ && isBase(at(k + 1))) { k += 2; tail(); }
  return k - i;
}

/** The first emoji in what was typed (the keyboard may send more, or text around it), or null. */
export function firstEmoji(text: string): string | null {
  if (typeof text !== 'string' || !text) return null;
  const cp = Array.from(text.slice(0, 64), (ch) => ch.codePointAt(0)!);
  for (let i = 0; i < cp.length; i++) {
    const n = emojiLength(cp, i);
    if (n > 0) return String.fromCodePoint(...cp.slice(i, i + n));
  }
  return null;
}

/**
 * Distinct growers cheered on the IST day of `now`, toward the watcher-streak day. On a quiet day the target scales
 * down to the growers who posted (PRD 16.6 cold start), never below 1.
 */
export function watcherProgress(cheers: readonly Cheer[], now: Date, available?: number): { growers: number; target: number; done: boolean } {
  const today = istDayKey(now);
  const growers = new Set(cheers.filter((c) => istDayKey(c.at) === today).map((c) => c.growerId)).size;
  const target = available === undefined ? LIMITS.cheersCountingForStreak : Math.max(1, Math.min(LIMITS.cheersCountingForStreak, available));
  return { growers: Math.min(growers, target), target, done: growers >= target };
}

/** Your own plants never take your cheers (PRD 6.4 anti-gaming). */
export function isOwnPost(growerId: string, myId: string): boolean {
  return growerId === myId;
}

/** Server time on the Live capture badge, in IST: "7:40 am". */
export function formatIstClock(at: Date): string {
  const m = istMinuteOfDay(at);
  const h24 = Math.floor(m / 60);
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'am' : 'pm'}`;
}

/**
 * Changing your cheer (founder, 24 Dec 2026, like LinkedIn): today's cheer on a plant can be swapped for another
 * (a preset or any emoji), taken back with a tap, and given again. What a tap or a pick does, from what is on record today:
 * - 'new': nothing today, so a fresh cheer (it counts towards the cap and the watcher streak);
 * - 'change': a different cheer (no new count);
 * - 'remove': taken back (it leaves the plant's count and today's progress, but still uses one of the day's cheers,
 *   and a watcher-streak day already earned stays earned);
 * - 'restore': given again after taking it back (no new count);
 * - 'same': nothing to do.
 */
export type CheerChange = 'new' | 'change' | 'remove' | 'restore' | 'same';
export function cheerChange(current: { reaction: CheerReaction; removed: boolean } | null, next: CheerReaction | null): CheerChange {
  if (!current) return next ? 'new' : 'same';
  if (current.removed) return next ? 'restore' : 'same';
  if (!next) return 'remove';
  return next === current.reaction ? 'same' : 'change';
}

// ── Today's digest (founder, 31 Dec 2026) ──────────────────────────────────────────────────────────────────

/**
 * The "N snapped today" card shows only when more than three people I follow snapped today: below that their snap
 * days stay as ordinary rows in the feed (one card for one or two people is noise). The server may send its own
 * minimum; a bad one falls back to this.
 */
export const DIGEST_MIN = 4;

export function digestMin(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 2 && raw <= 50 ? raw : DIGEST_MIN;
}

/**
 * Splits Today into the digest and the rest: snap-day rows from people I follow (not me) go to the digest when there
 * are at least `min` of them, else everything stays in the feed, in order. One pass; the input is not changed.
 */
export function splitDigest<T extends { id: string; kind: string; growerId: string }>(
  items: readonly T[], o: { meId: string | null; following: ReadonlySet<string>; min?: unknown },
): { digest: T[]; rest: T[] } {
  const min = digestMin(o.min);
  const digest: T[] = [];
  const rest: T[] = [];
  for (const f of items) {
    if (f.kind === 'status' && f.growerId !== o.meId && o.following.has(f.growerId)) digest.push(f);
    else rest.push(f);
  }
  if (digest.length >= min) return { digest, rest };
  return { digest: [], rest: [...items] };
}
