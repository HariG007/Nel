/**
 * The Following, Nearby and Discover tabs of Watch (PRD 6.1, 6.2; S10 to S12), and follow requests to a
 * followers-only account. Pure: the screen and the server order and filter the same way.
 */
import { bandRank, DISTANCE_BANDS, type DistanceBand } from './area.ts';

export interface ListedPost {
  growerId: string;
  city: string;
  distanceBand: DistanceBand | null;
  plantId: string;
  stage: string;
  language: string;
  postedAt: string;
}

const newestFirst = (a: { postedAt: string }, b: { postedAt: string }) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : 0);

/** Following: growers you follow, newest check-in first (S10). */
export function followingOrder<T extends { postedAt: string }>(items: readonly T[]): T[] {
  return [...items].sort(newestFirst);
}

/** Nearby: only growers in your city, nearest band first, then newest (S11). Browse-only accounts get none. */
export function nearbyPosts<T extends ListedPost>(items: readonly T[], myCity: string | null, band: DistanceBand | 'all' = 'all'): T[] {
  if (!myCity) return [];
  return items
    .filter((x) => x.city === myCity && x.distanceBand !== null && (band === 'all' || x.distanceBand === band))
    .sort((a, b) => bandRank(a.distanceBand) - bandRank(b.distanceBand) || newestFirst(a, b));
}

/** How many nearby growers in each band, for the band chips; every band is listed, empty ones with 0. */
export function bandCounts(items: readonly ListedPost[], myCity: string | null): Record<DistanceBand, number> {
  const out = Object.fromEntries(DISTANCE_BANDS.map((b) => [b, 0])) as Record<DistanceBand, number>;
  if (!myCity) return out;
  const seen = new Set<string>();
  for (const x of items) {
    if (x.city !== myCity || x.distanceBand === null || seen.has(x.growerId)) continue;
    seen.add(x.growerId);
    out[x.distanceBand] += 1;
  }
  return out;
}

export interface DiscoverFilter { plant: string | 'all'; stage: string | 'all'; language: string | 'all' }
export const DISCOVER_ALL: DiscoverFilter = { plant: 'all', stage: 'all', language: 'all' };

/** Whether a post passes the Discover filters; the list keeps the server's ranked order (founder, 31 Dec 2026). */
export function matchesDiscover(x: Pick<ListedPost, 'plantId' | 'stage' | 'language'>, f: DiscoverFilter): boolean {
  return (f.plant === 'all' || x.plantId === f.plant) && (f.stage === 'all' || x.stage === f.stage) && (f.language === 'all' || x.language === f.language);
}

/** Discover: everything you can see, narrowed by plant, stage and language (S12), newest first. */
export function discoverPosts<T extends ListedPost>(items: readonly T[], f: DiscoverFilter): T[] {
  return items
    .filter((x) => (f.plant === 'all' || x.plantId === f.plant) && (f.stage === 'all' || x.stage === f.stage) && (f.language === 'all' || x.language === f.language))
    .sort(newestFirst);
}

/**
 * The choices to offer in each Discover row, from the posts there are, with counts under the other two filters (so
 * a choice never leads to an empty list). Stages keep growth order; plants and languages, the most posts first.
 */
export function discoverFacets(items: readonly ListedPost[], f: DiscoverFilter, stageOrder: readonly string[]): {
  plant: Array<{ key: string; count: number }>; stage: Array<{ key: string; count: number }>; language: Array<{ key: string; count: number }>;
} {
  const count = (field: 'plantId' | 'stage' | 'language', others: DiscoverFilter) => {
    const m = new Map<string, number>();
    for (const x of discoverPosts(items, others)) m.set(x[field], (m.get(x[field]) ?? 0) + 1);
    return [...m.entries()].map(([key, n]) => ({ key, count: n }));
  };
  const byCount = (a: { key: string; count: number }, b: { key: string; count: number }) => b.count - a.count || a.key.localeCompare(b.key);
  return {
    plant: count('plantId', { ...f, plant: 'all' }).sort(byCount),
    stage: count('stage', { ...f, stage: 'all' }).sort((a, b) => stageOrder.indexOf(a.key) - stageOrder.indexOf(b.key)),
    language: count('language', { ...f, language: 'all' }).sort(byCount),
  };
}

/** A choice that no longer has posts (after a refresh) falls back to all, so the list never ends up empty by itself. */
export function settleFilter(f: DiscoverFilter, facets: ReturnType<typeof discoverFacets>): DiscoverFilter {
  const has = (list: Array<{ key: string }>, v: string) => v === 'all' || list.some((x) => x.key === v);
  return {
    plant: has(facets.plant, f.plant) ? f.plant : 'all',
    stage: has(facets.stage, f.stage) ? f.stage : 'all',
    language: has(facets.language, f.language) ? f.language : 'all',
  };
}

export interface FollowRequest { id: string; fromId: string; nickname: string; city: string | null; at: string }

/**
 * Follow requests reach followers-only accounts (PRD 6.2). They are listed newest first while the account is
 * followers-only; a public account has none to show (anyone can follow it). Declining is silent: the other person
 * is not told.
 */
export function requestsToShow(requests: readonly FollowRequest[], privacy: 'public' | 'followers' | 'private'): FollowRequest[] {
  if (privacy === 'public') return [];
  return [...requests].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
