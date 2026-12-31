/**
 * Watch's three feeds, ranked (founder, 31 Dec 2026). The shape follows how the large feeds work, made small and
 * explainable for Nel:
 *  1. Candidate sources: posts from people you follow (in-network) and from everyone else (out-of-network), cut to
 *     the freshest MAX_CANDIDATES and to the age window (X keeps posts under 48 hours; Nel's crops move slower).
 *  2. Scoring: one number per post from how recent it is (half-life decay), how cheered it is (log-damped, so a
 *     viral post cannot drown the rest), how close you are to the grower (follow, city and band, your plant,
 *     your language, people you have cheered), the kind of post, and whether you have already seen it.
 *  3. Heuristics: the most cheered post of the last day is always near the top; suggested posts are at most half of
 *     Today and never two in a row (Instagram); no grower twice in a row and at most PER_AUTHOR per page (X's author
 *     diversity, LinkedIn's re-ranker).
 *  4. A page is at most PAGE_MAX posts. Each refresh ranks again from now, so new posts rise and seen ones sink.
 * Pure, deterministic and O(n log n) on a bounded n; the server runs the same code. Every input is checked: a bad
 * date, a NaN count or a missing field gives a low score or a skipped post, never a crash or an endless loop.
 */
import { bandRank, type DistanceBand } from './area.ts';

export type FeedTab = 'today' | 'nearby' | 'discover';
export type FeedReason = 'yours' | 'following' | 'top' | 'nearby' | 'suggested';

export interface RankItem {
  id: string;
  kind: 'status' | 'milestone' | 'weekly';
  growerId: string;
  city: string;
  distanceBand: DistanceBand | null;
  plantId: string;
  language: string;
  postedAt: string;
  cheers: number;
  vitality: number;
  welcomeCrew: boolean;
}

export interface Viewer {
  meId: string;
  /** Null for browse-only accounts: no Nearby, and no city weight. */
  city: string | null;
  following: ReadonlySet<string>;
  myPlants: ReadonlySet<string>;
  language: string;
  /** Posts this viewer has already been shown (sent by the app after a refresh; capped). */
  seen?: ReadonlySet<string>;
  /** Growers this viewer has cheered lately, with how many times (capped weight). */
  cheered?: ReadonlyMap<string, number>;
}

/** The knobs, tunable by the server without an app update; `clampFeedLimits` keeps them sane. */
export const FEED_DEFAULTS = {
  pageMax: 20,
  /** Posts older than this leave the feeds (a status is only ever today's). */
  maxAgeHours: 96,
  statusAgeHours: 24,
  halfLifeHours: 18,
  perAuthor: 2,
  /** The most of Today that may be suggested (out-of-network) when there is enough from people you follow. */
  suggestedShare: 0.5,
  /** Cheers at which the engagement part is full (log scale). */
  cheerSaturation: 150,
  /** The top cheered post of the last day is placed no lower than this (0 = first). */
  topSlot: 2,
  maxCandidates: 1500,
} as const;
export type FeedLimits = { -readonly [K in keyof typeof FEED_DEFAULTS]: number };

const BOUNDS: Record<keyof FeedLimits, [number, number]> = {
  pageMax: [1, 50], maxAgeHours: [6, 24 * 14], statusAgeHours: [1, 48], halfLifeHours: [1, 24 * 7], perAuthor: [1, 10],
  suggestedShare: [0, 1], cheerSaturation: [5, 100_000], topSlot: [0, 10], maxCandidates: [20, 5000],
};

export function clampFeedLimits(raw: unknown): FeedLimits {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...FEED_DEFAULTS } as FeedLimits;
  for (const k of Object.keys(BOUNDS) as Array<keyof FeedLimits>) {
    const v = r[k];
    const [lo, hi] = BOUNDS[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi) out[k] = k === 'suggestedShare' ? v : Math.round(v);
  }
  return out;
}

const WEIGHTS = { recency: 0.45, engagement: 0.3, closeness: 0.25 } as const;
const KIND_WEIGHT: Record<RankItem['kind'], number> = { milestone: 1.15, weekly: 1, status: 0.7 };
const SEEN_FACTOR = 0.35;

const num = (n: unknown, fallback = 0) => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);
const timeOf = (iso: string) => { const t = Date.parse(iso); return Number.isFinite(t) ? t : NaN; };

/** How close the viewer is to the grower, 0 to 1. */
export function closeness(x: RankItem, v: Viewer): number {
  let c = 0;
  if (v.following.has(x.growerId)) c += 0.55;
  if (v.city && x.city === v.city) c += x.distanceBand ? 0.25 - bandRank(x.distanceBand) * 0.03 : 0.12;
  if (v.myPlants.has(x.plantId)) c += 0.12;
  if (x.language === v.language) c += 0.08;
  const times = Math.max(0, Math.min(5, num(v.cheered?.get(x.growerId))));
  c += times * 0.04;
  return Math.max(0, Math.min(1, c));
}

/** One post's score at `now`; NaN-free. Older than the window scores 0. */
export function scorePost(x: RankItem, v: Viewer, now: number, l: FeedLimits): number {
  const at = timeOf(x.postedAt);
  if (!Number.isFinite(at)) return 0;
  const hours = Math.max(0, (now - at) / 3_600_000);
  const recency = Math.pow(0.5, hours / l.halfLifeHours);
  const engagement = Math.min(1, Math.log1p(Math.max(0, num(x.cheers))) / Math.log1p(l.cheerSaturation));
  const quality = (Math.max(0, Math.min(100, num(x.vitality))) / 100) * 0.05;
  // A new grower's first days: the Welcome Crew's posts help an empty feed feel alive (PRD 6.1 cold start).
  const crew = x.welcomeCrew && v.following.size < 3 ? 0.05 : 0;
  const base = WEIGHTS.recency * recency + WEIGHTS.engagement * engagement + WEIGHTS.closeness * closeness(x, v) + quality + crew;
  const seen = v.seen?.has(x.id) ? SEEN_FACTOR : 1;
  return Math.max(0, base * KIND_WEIGHT[x.kind] * seen);
}

export interface Ranked<T> { item: T; score: number; reason: FeedReason }

/** Highest score first; ties go to the newer post, then the id, so the order never flickers. */
function byScore<T extends RankItem>(a: Ranked<T>, b: Ranked<T>): number {
  return b.score - a.score || (a.item.postedAt < b.item.postedAt ? 1 : a.item.postedAt > b.item.postedAt ? -1 : 0) || (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0);
}

/**
 * Takes the ranked list in order, keeping at most `perAuthor` posts a grower and never the same grower twice in a row
 * when anyone else is left. One forward pass with a small look-ahead: O(n · k).
 */
export function diversify<T extends RankItem>(list: readonly Ranked<T>[], perAuthor: number, max: number): Ranked<T>[] {
  const pool = list.slice();
  const out: Ranked<T>[] = [];
  const count = new Map<string, number>();
  const LOOK = 12;
  while (pool.length && out.length < max) {
    const last = out.length ? out[out.length - 1]!.item.growerId : null;
    let pick = -1;
    for (let i = 0; i < Math.min(pool.length, LOOK); i++) {
      const g = pool[i]!.item.growerId;
      if ((count.get(g) ?? 0) >= perAuthor) continue;
      if (g === last && pool.slice(i + 1, LOOK).some((p) => p.item.growerId !== last && (count.get(p.item.growerId) ?? 0) < perAuthor)) continue;
      pick = i;
      break;
    }
    if (pick === -1) {
      // Nothing usable in the window: drop over-cap posts from its front and look again (always shrinks the pool).
      const i = pool.findIndex((p) => (count.get(p.item.growerId) ?? 0) < perAuthor);
      if (i === -1) break;
      pick = i;
    }
    const [r] = pool.splice(pick, 1);
    out.push(r!);
    count.set(r!.item.growerId, (count.get(r!.item.growerId) ?? 0) + 1);
  }
  return out;
}

/** Puts suggested posts between in-network ones: at most `share` of the page, never two in a row, unless the network has run out. */
export function blend<T extends RankItem>(inNet: readonly Ranked<T>[], outNet: readonly Ranked<T>[], share: number, max: number): Ranked<T>[] {
  const out: Ranked<T>[] = [];
  let i = 0;
  let j = 0;
  let suggested = 0;
  while (out.length < max && (i < inNet.length || j < outNet.length)) {
    const lastSuggested = out.length > 0 && out[out.length - 1]!.reason === 'suggested';
    const roomForSuggested = suggested < Math.ceil(max * share) && !lastSuggested;
    const nextIn = inNet[i];
    const nextOut = outNet[j];
    const takeOut = nextOut !== undefined && (nextIn === undefined || (roomForSuggested && nextOut.score > nextIn.score));
    if (takeOut) { out.push(nextOut!); j++; suggested++; }
    else if (nextIn !== undefined) { out.push(nextIn); i++; }
    else break;
  }
  return out;
}

/**
 * One tab's page. Today: your fresh posts, the people you follow (their snap days too), then suggested posts to fill
 * it; Nearby: posts and snap days from your city, nearer first among equals; Discover: posts from people you do not follow yet.
 * Snap days (status): on Today only from people you follow; on Nearby from growers in your city; on Discover from
 * people you do not follow yet.
 */
export function buildFeed<T extends RankItem>(tab: FeedTab, items: readonly T[], v: Viewer, nowMs: number, rawLimits?: unknown): Array<T & { reason: FeedReason }> {
  const l = clampFeedLimits(rawLimits);
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const oldest = now - l.maxAgeHours * 3_600_000;
  const oldestStatus = now - l.statusAgeHours * 3_600_000;
  const soon = now + 5 * 60_000; // a clock a little ahead is fine; a post from the future is not
  const seenIds = new Set<string>();
  const fresh: T[] = [];
  for (const x of items) {
    if (!x || typeof x.id !== 'string' || typeof x.growerId !== 'string' || seenIds.has(x.id)) continue;
    const at = timeOf(x.postedAt);
    if (!Number.isFinite(at) || at > soon || at < (x.kind === 'status' ? oldestStatus : oldest)) continue;
    if (x.kind !== 'status' && x.kind !== 'milestone' && x.kind !== 'weekly') continue;
    seenIds.add(x.id);
    fresh.push(x);
  }
  // The freshest candidates only, so the work per request stays bounded however many people post.
  fresh.sort((a, b) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : 0));
  const pool = fresh.slice(0, l.maxCandidates);

  const rank = (list: T[], reason: (x: T) => FeedReason) => list.map((item) => ({ item, score: scorePost(item, v, now, l), reason: reason(item) })).sort(byScore);
  const mine = (x: T) => x.growerId === v.meId;
  const followed = (x: T) => v.following.has(x.growerId);

  let page: Ranked<T>[];
  if (tab === 'today') {
    const yours = rank(pool.filter((x) => mine(x) && x.kind !== 'status'), () => 'yours').slice(0, 1);
    const inNet = rank(pool.filter((x) => !mine(x) && followed(x)), () => 'following');
    const outNet = rank(pool.filter((x) => !mine(x) && !followed(x) && x.kind !== 'status'), () => 'suggested');
    const mixed = blend(diversify(inNet, l.perAuthor, l.pageMax), diversify(outNet, l.perAuthor, l.pageMax), l.suggestedShare, l.pageMax);
    page = [...yours, ...mixed].slice(0, l.pageMax);
  } else if (tab === 'nearby') {
    if (!v.city) return [];
    // Nearby is who grows near you: their snap days too, never anything finer than city and band.
    const near = pool.filter((x) => !mine(x) && x.city === v.city && x.distanceBand !== null);
    page = diversify(rank(near, () => 'nearby'), l.perAuthor, l.pageMax);
  } else {
    // Discover is everyone you do not follow yet, posts and snap days (city and band only), so its plant, stage
    // and language filters have growers to find.
    const others = pool.filter((x) => !mine(x) && !followed(x));
    page = diversify(rank(others, () => 'suggested'), l.perAuthor, l.pageMax);
  }
  page = liftTop(page, v, now, l);
  return page.map((r) => ({ ...r.item, reason: r.reason }));
}

/**
 * The most cheered post of the last day that belongs on this page is placed no lower than `topSlot` (a post the
 * whole community is cheering should not be missed), marked "top". It must already be on the page: this only moves.
 */
function liftTop<T extends RankItem>(page: Ranked<T>[], v: Viewer, now: number, l: FeedLimits): Ranked<T>[] {
  const dayAgo = now - 24 * 3_600_000;
  let best = -1;
  for (let i = 0; i < page.length; i++) {
    const x = page[i]!.item;
    if (x.kind === 'status' || x.growerId === v.meId || timeOf(x.postedAt) < dayAgo || num(x.cheers) <= 0) continue;
    if (best === -1 || num(x.cheers) > num(page[best]!.item.cheers)) best = i;
  }
  if (best <= l.topSlot) return best === -1 ? page : page.map((r, i) => (i === best && r.reason === 'suggested' ? { ...r, reason: 'top' } : r));
  const out = page.slice();
  const [top] = out.splice(best, 1);
  out.splice(Math.min(l.topSlot, out.length), 0, { ...top!, reason: top!.reason === 'suggested' ? 'top' : top!.reason });
  return out;
}

/** Up to `max` growers worth following when a feed is empty: the most cheered first, one card each, never you or people you follow. */
export function growersToWatch<T extends RankItem & { growerNickname?: string }>(items: readonly T[], v: Viewer, max = 3): T[] {
  const best = new Map<string, T>();
  for (const x of items) {
    if (!x || x.growerId === v.meId || v.following.has(x.growerId)) continue;
    const had = best.get(x.growerId);
    if (!had || num(x.cheers) > num(had.cheers)) best.set(x.growerId, x);
  }
  return [...best.values()].sort((a, b) => num(b.cheers) - num(a.cheers) || (a.growerId < b.growerId ? -1 : 1)).slice(0, Math.max(0, Math.min(10, max)));
}

/** The seen list the app sends: newest last, unique, at most `cap` ids of a sane shape. */
export const SEEN_CAP = 300;
export function cleanSeen(raw: unknown, cap = SEEN_CAP): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const have = new Set<string>();
  for (let i = raw.length - 1; i >= 0 && out.length < cap; i--) {
    const id = raw[i];
    if (typeof id !== 'string' || id.length === 0 || id.length > 64 || !/^[A-Za-z0-9_:.-]+$/.test(id) || have.has(id)) continue;
    have.add(id);
    out.push(id);
  }
  return out.reverse();
}
