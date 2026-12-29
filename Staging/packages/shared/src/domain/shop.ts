/**
 * Grow shop (founder, 29 Dec 2026): things to grow with, picked by Nel and bought on Amazon through Nel's Amazon
 * Associates links. Nel never sells, never shows a price (Play policy: no prices for things bought outside the
 * app), and never takes payment: a tap opens Amazon (its app when installed, else the browser).
 *
 * Safety: a link leaves the app only when it is https, to an allowlisted Amazon host, with no user name, port or
 * fragment, and carries Nel's own tracking tag. Links are built here from a product's ASIN or search words, never
 * taken as whole URLs from the server, so a tampered catalogue cannot send anyone elsewhere.
 * The Associates disclosure lives in Legal (Terms) and Help, not on the shop screen (founder, 29 Dec 2026).
 */
import type { LocalName, PlantId } from './plants.ts';
import { normalizeSearch, PLANT_ALIASES } from './search.ts';
import { PLANTS } from './plants.ts';

export const SHOP_CATEGORIES = ['kits', 'seeds', 'soil', 'feed', 'pots', 'water', 'tools'] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number];

/** Where a product opens on Amazon: a product page by ASIN, or a search when Nel has not picked one listing. */
export type ShopLink = { kind: 'dp'; asin: string } | { kind: 'search'; q: string };

export interface ShopProduct {
  id: string;
  category: ShopCategory;
  name: LocalName;
  /** The plants it is for; empty means any plant. */
  plants: readonly PlantId[];
  link: ShopLink;
  /** The product photo from Amazon's image host (Product Advertising API), or none: the app then shows a placeholder. */
  image?: string | null;
}

export interface Shop {
  /** The city for "Popular in …"; null when the grower skipped their area. Never finer than the city. */
  city: string | null;
  /** Products, most popular in the city first. */
  products: ShopProduct[];
  /** Nel's Associates tracking tag. */
  tag: string;
}

export const SHOP_HOSTS = ['www.amazon.in', 'amazon.in', 'm.amazon.in', 'amzn.to'] as const;
export const SHOP_PICKS_MAX = 3;
export const SHOP_QUERY_MAX = 60;
export const SHOP_POPULAR_MAX = 12;

const ASIN = /^[A-Z0-9]{10}$/;
/** Amazon India tracking ids end in -21. */
const TAG = /^[a-z0-9][a-z0-9-]{1,30}-21$/;

export function isShopTag(tag: string): boolean {
  return TAG.test(tag);
}

/**
 * Whether a URL may leave the app: https, an allowlisted host (exactly, lower case), no credentials, no port,
 * no fragment, no spaces or control characters. Parsed by hand: React Native's URL is incomplete on some engines.
 */
export function isSafeShopUrl(url: string): boolean {
  if (typeof url !== 'string' || url.length > 2048) return false;
  const m = /^https:\/\/([a-z0-9.-]+)(\/[^\s#\\]*)?$/.exec(url);
  if (!m) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(url)) return false;
  return (SHOP_HOSTS as readonly string[]).includes(m[1]!);
}

/** Product photos come only from Amazon's image host, over https, as jpg, png or webp. */
export const SHOP_IMAGE_HOSTS = ['m.media-amazon.com'] as const;
export function isSafeShopImage(url: string | null | undefined): url is string {
  if (typeof url !== 'string' || url.length > 512) return false;
  const m = /^https:\/\/([a-z0-9.-]+)\/images\/[A-Za-z0-9._%+-]+(\/[A-Za-z0-9._%+-]+)*\.(jpg|jpeg|png|webp)$/.exec(url);
  return !!m && (SHOP_IMAGE_HOSTS as readonly string[]).includes(m[1]!);
}

/** The Amazon link for a product with Nel's tag, or null when the product or tag is not valid. */
export function shopUrl(link: ShopLink, tag: string): string | null {
  if (!isShopTag(tag)) return null;
  let url: string;
  if (link.kind === 'dp') {
    if (!ASIN.test(link.asin)) return null;
    url = `https://www.amazon.in/dp/${link.asin}?tag=${tag}`;
  } else {
    const q = link.q.replace(/\s+/g, ' ').trim();
    if (!q || q.length > SHOP_QUERY_MAX) return null;
    url = `https://www.amazon.in/s?k=${encodeURIComponent(q)}&tag=${tag}`;
  }
  return isSafeShopUrl(url) ? url : null;
}

/** Words a category is found by, in English letters (the chips' own labels are matched in the app's language). */
const CATEGORY_WORDS: Record<ShopCategory, readonly string[]> = {
  kits: ['kit', 'kits', 'starter', 'set'],
  seeds: ['seed', 'seeds', 'vidhai', 'beeja'],
  soil: ['soil', 'cocopeat', 'coco peat', 'mix', 'mann', 'mannu'],
  feed: ['fertiliser', 'fertilizer', 'compost', 'manure', 'uram', 'gobbara', 'feed'],
  pots: ['pot', 'pots', 'tray', 'trays', 'grow bag', 'planter'],
  water: ['water', 'watering', 'spray', 'sprayer', 'mist', 'can'],
  tools: ['tool', 'tools', 'scissors', 'shears', 'trowel'],
};

function score(text: string, q: string): number {
  const n = normalizeSearch(text);
  if (!n) return 0;
  if (n.startsWith(q) || n.split(' ').some((w) => w.startsWith(q))) return 3;
  return n.includes(q) ? 2 : 0;
}

/**
 * Products for a query and a category, best first; ties keep the popularity order. A product matches by its name
 * (in any language), its category's words, or a plant it is for (by any of that plant's names), so "kothamalli"
 * finds coriander seeds and the herb kit.
 */
export function searchShop(products: readonly ShopProduct[], query: string, category: ShopCategory | 'all' = 'all', categoryLabels: Partial<Record<ShopCategory, string>> = {}): ShopProduct[] {
  const inCat = category === 'all' ? products : products.filter((p) => p.category === category);
  const q = normalizeSearch(query.slice(0, SHOP_QUERY_MAX));
  if (!q) return [...inCat];
  const plantHit = new Map<PlantId, number>();
  for (const pl of PLANTS) {
    const s = Math.max(score(pl.name.en, q), score(pl.name.ta, q), score(pl.name.kn, q), ...(PLANT_ALIASES[pl.id] ?? []).map((a) => score(a, q)));
    if (s > 0) plantHit.set(pl.id, s);
  }
  return inCat
    .map((p, i) => {
      const name = Math.max(score(p.name.en, q), score(p.name.ta, q), score(p.name.kn, q));
      const cat = Math.max(0, ...CATEGORY_WORDS[p.category].map((w) => score(w, q)), score(categoryLabels[p.category] ?? '', q)) - 1;
      const plant = Math.max(0, ...p.plants.map((id) => plantHit.get(id) ?? 0)) - 1;
      return { p, i, s: Math.max(name, cat, plant) };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}

/** The shop's two tabs (founder, 29 Dec 2026): whole kits, and single products. */
export const SHOP_TABS = ['products', 'kits'] as const;
export type ShopTab = (typeof SHOP_TABS)[number];
export const shopTabOf = (c: ShopCategory): ShopTab => (c === 'kits' ? 'kits' : 'products');

/**
 * Products in one tab, one category (products tab only; 'all' for every one) and for one plant. With a plant, the
 * products made for it come first, then those for any plant; products for other plants are left out.
 */
export function filterShop(products: readonly ShopProduct[], f: { tab: ShopTab; category?: ShopCategory | 'all'; plant?: PlantId | null }): ShopProduct[] {
  const cat = f.tab === 'kits' ? 'all' : f.category ?? 'all';
  const inTab = products.filter((p) => shopTabOf(p.category) === f.tab && (cat === 'all' || p.category === cat));
  if (!f.plant) return inTab;
  const plant = f.plant;
  return [...inTab.filter((p) => p.plants.includes(plant)), ...inTab.filter((p) => p.plants.length === 0)];
}

/** Plants at least one product names, in catalogue order: the choices of the plant filter. */
export function shopPlantsOf(products: readonly ShopProduct[]): PlantId[] {
  const named = new Set(products.flatMap((p) => p.plants));
  return PLANTS.filter((p) => named.has(p.id)).map((p) => p.id);
}

/** Categories that have at least one product, in the shop's order. */
export function shopCategoriesOf(products: readonly ShopProduct[]): ShopCategory[] {
  const have = new Set(products.map((p) => p.category));
  return SHOP_CATEGORIES.filter((c) => have.has(c));
}

/**
 * Up to 3 picks for growing a plant: a kit made for it, its seeds, then one thing to grow it in or feed it with.
 * Only products that name the plant, or are for any plant; at most one per category; popularity breaks ties.
 */
export function shopPicksFor(products: readonly ShopProduct[], plant: PlantId, max = SHOP_PICKS_MAX): ShopProduct[] {
  const rank = (p: ShopProduct): number => {
    const named = p.plants.includes(plant);
    if (!named && p.plants.length) return -1;
    if (p.category === 'kits') return named ? 6 : -1;
    if (p.category === 'seeds') return named ? 5 : -1;
    const base = p.category === 'soil' ? 3 : p.category === 'pots' ? 2 : p.category === 'feed' ? 1 : 0;
    return base + (named ? 0.5 : 0);
  };
  const seen = new Set<ShopCategory>();
  return products
    .map((p, i) => ({ p, i, r: rank(p) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .filter((x) => (seen.has(x.p.category) ? false : (seen.add(x.p.category), true)))
    .slice(0, Math.max(0, max))
    .map((x) => x.p);
}

/**
 * Drops products with a bad link, a duplicate id or an unknown category, so one bad row never breaks the shop. A photo
 * from anywhere but Amazon's image host is dropped too (the product stays, with its placeholder).
 */
export function cleanShop(products: readonly ShopProduct[], tag: string): ShopProduct[] {
  const ids = new Set<string>();
  return products
    .filter((p) => {
      if (!p || typeof p.id !== 'string' || ids.has(p.id)) return false;
      if (!(SHOP_CATEGORIES as readonly string[]).includes(p.category)) return false;
      if (!p.name?.en || shopUrl(p.link, tag) === null) return false;
      ids.add(p.id);
      return true;
    })
    .map((p) => (p.image == null || isSafeShopImage(p.image) ? p : { ...p, image: null }));
}
