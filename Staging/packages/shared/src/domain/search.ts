/**
 * Search (Part 34): plants by any of their names, growers by nickname, problems by symptom. Plants match in all
 * three languages at once and by the names people type in English letters (kothamalli, vendhayam, keerai), so a
 * Tamil reader typing in English still finds them. Growers are found by nickname only, never by place, and
 * private or blocked growers never appear (PRD 15.7, 16.2).
 */
import type { PlantId, Plant } from './plants.ts';

export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_GROWERS = 10;
/** Searches a person can run a minute before the server says wait (PRD 16.2: no scraping growers). */
export const SEARCH_PER_MINUTE = 30;
export const RECENT_SEARCHES = 6;

/** Lower case, NFC, no Latin accents or punctuation, single spaces. Tamil and Kannada letters stay as they are. */
export function normalizeSearch(q: string): string {
  return q
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
    .toLowerCase()
    .replace(/[.,;:!?'"()[\]{}\-_/\\|·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Names people type in English letters for each plant: Tamil, Kannada and Hindi kitchen words (draft, expert to add). */
export const PLANT_ALIASES: Readonly<Partial<Record<PlantId, readonly string[]>>> = {
  mustard: ['kadugu', 'sasive', 'sarson', 'rai'],
  sunflower: ['suryakanthi', 'sooryakanthi'],
  methi: ['vendhayam', 'venthayam', 'menthya', 'fenugreek'],
  radish: ['mullangi', 'moolangi', 'mooli'],
  moong: ['pasi payaru', 'pachai payaru', 'hesaru', 'green gram', 'mung'],
  onion: ['vengayam', 'eerulli', 'spring onion', 'scallion'],
  coriander: ['kothamalli', 'kothamali', 'kottambari', 'kothambari', 'dhaniya', 'dhania', 'cilantro'],
  palak: ['pasalai', 'spinach', 'palya'],
  keerai: ['amaranth', 'thandu keerai', 'dantu', 'dantina soppu', 'harive'],
  pudina: ['mint', 'pudhina', 'podina'],
  tulsi: ['thulasi', 'tulasi', 'holy basil', 'basil'],
  wheatgrass: ['godhumai pul', 'godhi', 'gehun'],
  chilli: ['milagai', 'menasinakai', 'mirchi', 'chili'],
  ctomato: ['thakkali', 'tomato', 'cherry'],
  okra: ['vendakkai', 'bende', 'bhindi', 'bhendi', 'ladies finger'],
  brinjal: ['kathirikai', 'badane', 'baingan', 'eggplant'],
  curry: ['karuveppilai', 'karibevu', 'kadi patta', 'curry leaves'],
  lemongrass: ['elumichai pul', 'nimbe hullu', 'lemon grass'],
};

/** How well a text matches: 3 when a word starts with the query, 2 when it contains it, 0 otherwise. */
function scoreText(text: string, q: string): number {
  const n = normalizeSearch(text);
  if (!n || !q) return 0;
  if (n.startsWith(q) || n.split(' ').some((w) => w.startsWith(q))) return 3;
  return n.includes(q) ? 2 : 0;
}

/** A plant's best score across its three names (3 or 2) and its typed-in-English names (1 less). */
export function plantScore(plant: Pick<Plant, 'id' | 'name'>, query: string): number {
  const q = normalizeSearch(query);
  if (q.length < 1) return 0;
  const names = Math.max(scoreText(plant.name.en, q), scoreText(plant.name.ta, q), scoreText(plant.name.kn, q));
  const alias = Math.max(0, ...(PLANT_ALIASES[plant.id] ?? []).map((a) => scoreText(a, q))) - 1;
  return Math.max(names, alias, 0);
}

/** Plants for a query, best first; ties keep catalogue order (launch plants before locked ones). */
export function searchPlants<P extends Pick<Plant, 'id' | 'name'>>(plants: readonly P[], query: string): P[] {
  return plants
    .map((p, i) => ({ p, i, s: plantScore(p, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}

/** A grower shows only when they are findable: not private, not blocked either way. */
export function growerFindable(g: { privacy: 'public' | 'followers' | 'private'; blocked: boolean }): boolean {
  return g.privacy !== 'private' && !g.blocked;
}

/** Growers by nickname for a query of at least 2 letters: prefix matches first, then contains; at most 10. */
export function searchGrowers<G extends { nickname: string; privacy: 'public' | 'followers' | 'private'; blocked: boolean }>(
  growers: readonly G[], query: string,
): G[] {
  const q = normalizeSearch(query);
  if (q.length < SEARCH_MIN_CHARS) return [];
  return growers
    .filter(growerFindable)
    .map((g, i) => ({ g, i, s: scoreText(g.nickname, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.g.nickname.localeCompare(b.g.nickname) || a.i - b.i)
    .slice(0, SEARCH_MAX_GROWERS)
    .map((x) => x.g);
}

/** Whether another grower search fits in the last minute (PRD 16.2: rate limits stop someone combing the list). */
export function searchAllowed(times: readonly number[], now: number): boolean {
  return times.filter((t) => now - t < 60_000).length < SEARCH_PER_MINUTE;
}

/** Recent searches: newest first, no repeats (by normalized text), at most 6, nothing shorter than 2 letters. */
export function rememberSearch(recent: readonly string[], query: string): string[] {
  const q = query.trim().replace(/\s+/g, ' ');
  if (normalizeSearch(q).length < SEARCH_MIN_CHARS) return [...recent];
  const key = normalizeSearch(q);
  return [q, ...recent.filter((r) => normalizeSearch(r) !== key)].slice(0, RECENT_SEARCHES);
}

/** Labels matching a query (symptoms in the app language, for the Problems section). */
export function matchLabels<K extends string>(labels: ReadonlyArray<readonly [K, string]>, query: string): K[] {
  const q = normalizeSearch(query);
  if (q.length < SEARCH_MIN_CHARS) return [];
  return labels.filter(([, l]) => scoreText(l, q) > 0).sort((a, b) => scoreText(b[1], q) - scoreText(a[1], q)).map(([k]) => k);
}
