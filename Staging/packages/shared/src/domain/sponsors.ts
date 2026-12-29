/**
 * Sponsor banners (founder, 29 Dec 2026): Nel's own ads, sold to verified brands of fertiliser, seeds and soil, and
 * shown to the growers a brand chose (city, the plants they grow, role). No ad network and no tracking: the server
 * picks one banner by these rules and the phone only shows it.
 *
 * Verification: a brand shows only with a certificate on file (an FCO registration for fertiliser, a seed licence,
 * an organic or lab certificate for soil), a signed declaration of no harmful chemicals, and a check that has not
 * run out. Every banner says "Sponsored". A grower can hide a brand, and "Show partner suggestions" (Settings, PRD
 * 22.7) turns them all off.
 *
 * A banner opens the brand's page on Nel's marketing website. The website is not live yet, so the app shows the
 * brand's verification in a sheet instead (SPONSOR_SITE_LIVE). Links are built here from a page slug, never taken
 * whole from the server.
 */
import type { LocalName, PlantId } from './plants.ts';
import { daysBetween, type DayKey } from './time.ts';

export const SPONSOR_KINDS = ['fertiliser', 'seeds', 'soil'] as const;
export type SponsorKind = (typeof SPONSOR_KINDS)[number];
export const SPONSOR_SLOTS = ['garden', 'watch'] as const;
export type SponsorSlot = (typeof SPONSOR_SLOTS)[number];

/** False until the marketing website is up: a banner then opens an in-app sheet. */
export const SPONSOR_SITE_LIVE = false;
export const SPONSOR_SITE = 'https://nel.app';
/** The Watch feed shows its one sponsor card after this many posts (weather stakes follow every third). */
export const SPONSOR_FEED_AFTER = 4;
/** A check runs out a year after it was done. */
export const SPONSOR_CHECK_DAYS = 365;

export interface Sponsor {
  id: string;
  brand: string;
  kind: SponsorKind;
  /** The certificate on file: its kind and number, as shown to growers. */
  certificate: { kind: 'fco' | 'seed_licence' | 'organic' | 'lab'; number: string } | null;
  /** The brand signed that the product has no harmful chemicals (no banned or restricted pesticides). */
  noHarmfulChemicals: boolean;
  /** The IST day Nel last checked the paperwork. */
  checkedOn: DayKey | null;
  /** The brand's page on the website: lower case letters, digits and hyphens. */
  page: string;
}

export interface SponsorTarget {
  /** Pilot cities; empty or missing: every city. */
  cities?: readonly string[];
  /** Shown to growers growing one of these now; empty or missing: everyone. */
  plants?: readonly PlantId[];
  roles?: readonly ('grower' | 'watcher')[];
}

export interface SponsorBanner {
  id: string;
  sponsorId: string;
  slots: readonly SponsorSlot[];
  title: LocalName;
  body: LocalName;
  cta: LocalName;
  startsOn: DayKey;
  endsOn: DayKey;
  target: SponsorTarget;
}

export interface SponsorViewer {
  userId: string;
  city: string | null;
  role: 'grower' | 'watcher';
  growing: readonly PlantId[];
  /** Settings: Show partner suggestions. */
  partnerSuggestions: boolean;
  hiddenSponsors: readonly string[];
}

/** What the app shows: one banner with its brand's checked paperwork. */
export interface SponsorPlacement {
  banner: SponsorBanner;
  sponsor: Sponsor;
}

const PAGE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A brand may show: certificate on file, no harmful chemicals declared, a check within the last year. */
export function sponsorVerified(s: Sponsor, today: DayKey): boolean {
  if (!s.certificate || !s.certificate.number.trim() || !s.noHarmfulChemicals || !s.checkedOn) return false;
  if (!(SPONSOR_KINDS as readonly string[]).includes(s.kind)) return false;
  // The certificate must fit what is sold: fertiliser needs its FCO registration.
  if (s.kind === 'fertiliser' && s.certificate.kind !== 'fco' && s.certificate.kind !== 'organic') return false;
  if (s.kind === 'seeds' && s.certificate.kind !== 'seed_licence' && s.certificate.kind !== 'organic') return false;
  const age = daysBetween(s.checkedOn, today);
  return age >= 0 && age < SPONSOR_CHECK_DAYS;
}

/** Whether this viewer may see this banner in this slot today. */
export function sponsorEligible(b: SponsorBanner, s: Sponsor | undefined, v: SponsorViewer, slot: SponsorSlot, today: DayKey): boolean {
  if (!s || s.id !== b.sponsorId || !sponsorVerified(s, today)) return false;
  if (!v.partnerSuggestions || v.hiddenSponsors.includes(s.id)) return false;
  if (!b.slots.includes(slot) || today < b.startsOn || today > b.endsOn) return false;
  if (!b.title.en.trim() || !b.cta.en.trim()) return false;
  const t = b.target;
  if (t.cities?.length && (!v.city || !t.cities.includes(v.city))) return false;
  if (t.roles?.length && !t.roles.includes(v.role)) return false;
  if (t.plants?.length && !t.plants.some((p) => v.growing.includes(p))) return false;
  return true;
}

/** A small stable hash, so the pick stays the same all day for a person (no banner jumping between visits). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * The one banner for a slot: among eligible ones, the most specific targeting wins (a plant beats a city beats
 * everyone), then a fair, stable rotation by person and day. Null when none may show.
 */
export function pickSponsor(banners: readonly SponsorBanner[], sponsors: readonly Sponsor[], v: SponsorViewer, slot: SponsorSlot, today: DayKey): SponsorPlacement | null {
  const byId = new Map(sponsors.map((s) => [s.id, s]));
  const fit = banners.filter((b) => sponsorEligible(b, byId.get(b.sponsorId), v, slot, today));
  if (!fit.length) return null;
  const spec = (b: SponsorBanner) => (b.target.plants?.length ? 2 : 0) + (b.target.cities?.length ? 1 : 0);
  const best = Math.max(...fit.map(spec));
  const top = fit.filter((b) => spec(b) === best).sort((a, b) => (a.id < b.id ? -1 : 1));
  const banner = top[hash(`${v.userId}:${today}:${slot}`) % top.length]!;
  return { banner, sponsor: byId.get(banner.sponsorId)! };
}

/** The brand's page on the website, or null when the slug is not safe or the website is not live. */
export function sponsorPageUrl(s: Pick<Sponsor, 'page'>, live = SPONSOR_SITE_LIVE): string | null {
  if (!live || !PAGE.test(s.page) || s.page.length > 60) return null;
  return `${SPONSOR_SITE}/partners/${s.page}`;
}
