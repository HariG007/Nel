/**
 * Plant insights (PRD 4.5, S58): market price and trend, weather care, pests and problems, home-made inputs and
 * the one sponsored fertiliser card. Pure rules on server time (IST). The data itself comes from the service
 * (Agmarknet nightly, IMD city forecast, admin notes); agronomy text stays Draft until the expert signs it off.
 */
import type { PlantId, FertiliserChoice } from './plants.ts';
import { getPlant } from './plants.ts';
import type { DayKey } from './time.ts';
import { daysBetween } from './time.ts';
import type { Problem, Source, Symptom } from './doctor.ts';
import { DOCTOR_SOURCES, NEL_GUIDE } from './doctor.ts';
import { feedingCard } from './hub.ts';

export type InsightTopic = 'price' | 'weather' | 'pests' | 'feeding';
export const INSIGHT_TOPICS: readonly InsightTopic[] = ['price', 'weather', 'pests', 'feeding'];

// ---------------------------------------------------------------------------------------------------------------
// Market price (4.5.2)

/** What the mandi price is compared against: the same leaf, or the mature crop for microgreens. */
export type MandiLabel = 'same' | 'mature_leaf' | 'mature_root';

/** Agmarknet / eNAM commodity per plant (4.5.2 table). Sunflower microgreens and moong sprouts are not traded. */
export const MANDI: Readonly<Partial<Record<PlantId, { commodity: string; label: MandiLabel }>>> = {
  coriander: { commodity: 'Coriander(Leaves)', label: 'same' },
  palak: { commodity: 'Spinach', label: 'same' },
  keerai: { commodity: 'Amaranthus', label: 'same' },
  pudina: { commodity: 'Mint(Pudina)', label: 'same' },
  methi: { commodity: 'Methi(Leaves)', label: 'mature_leaf' },
  mustard: { commodity: 'Mustard leaf', label: 'mature_leaf' },
  onion: { commodity: 'Onion Green', label: 'same' },
  radish: { commodity: 'Radish', label: 'mature_root' },
};

export function mandiFor(plantId: PlantId): { commodity: string; label: MandiLabel } | null {
  return MANDI[plantId] ?? null;
}

/** One daily report: Agmarknet's modal price in ₹ per quintal. */
export interface PricePoint { day: DayKey; modal: number }

export type PriceTrend = 'up' | 'down' | 'steady';

export interface PriceSummary {
  /** Latest modal price, ₹ per kg (Agmarknet reports per quintal: divided by 100). */
  perKg: number;
  /** This week's average against last week's, in whole percent. */
  changePct: number;
  trend: PriceTrend;
  /** Weekly averages in ₹ per kg, oldest first, for the 4-week line; null for a week with no report. */
  weeks: Array<number | null>;
  asOf: DayKey;
}

/** A report this many days old or older no longer counts for the city (4.5.2: then the state average). */
export const PRICE_STALE_DAYS = 7;
/** Within ±5% reads "steady". */
export const PRICE_STEADY_PCT = 5;

export function perKg(modalPerQuintal: number): number {
  return Math.round(modalPerQuintal) / 100;
}

/** ₹ per kg as the app shows it: whole rupees from ₹10, one decimal under. Every shown price goes through this. */
export function shownPerKg(perKgValue: number): number {
  return perKgValue >= 10 ? Math.round(perKgValue) : Math.round(perKgValue * 10) / 10;
}

/** Agmarknet's commodity name as people read it: "Coriander(Leaves)" → "Coriander (leaves)". */
export function commodityLabel(name: string): string {
  return name.trim().replace(/\s*\(\s*([^)]*?)\s*\)/g, (_m, inner: string) => ` (${inner.toLowerCase()})`).replace(/\s+/g, ' ');
}

function avg(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/**
 * Summarise up to 4 weeks of reports. Null when the newest report is a week old or more, or there is none.
 * Week buckets count back from today: days 0 to 6 are this week, 7 to 13 last week, and so on.
 */
export function priceSummary(points: readonly PricePoint[], today: DayKey): PriceSummary | null {
  const recent = points
    .map((p) => ({ ...p, ago: daysBetween(p.day, today) }))
    .filter((p) => p.ago >= 0 && p.ago < 28 && Number.isFinite(p.modal) && p.modal > 0)
    .sort((a, b) => a.ago - b.ago);
  const latest = recent[0];
  if (!latest || latest.ago >= PRICE_STALE_DAYS) return null;
  const weekAvg = (w: number) => avg(recent.filter((p) => Math.floor(p.ago / 7) === w).map((p) => p.modal));
  const weeks = [3, 2, 1, 0].map((w) => {
    const a = weekAvg(w);
    return a === null ? null : Math.round(a) / 100;
  });
  // The change is worked out from the two weekly prices exactly as shown, so a grower's own sum agrees with it.
  const now = weeks[3];
  const before = weeks[2];
  const a = now === null || now === undefined ? null : shownPerKg(now);
  const b = before === null || before === undefined ? null : shownPerKg(before);
  const changePct = a !== null && b !== null && b > 0 ? Math.round(((a - b) / b) * 100) : 0;
  const trend: PriceTrend = Math.abs(changePct) <= PRICE_STEADY_PCT ? 'steady' : changePct > 0 ? 'up' : 'down';
  return { perKg: perKg(latest.modal), changePct, trend, weeks, asOf: latest.day };
}

/** City first; no city report for a week means the state average with a note; still none hides the card. */
export function pickPrice(city: readonly PricePoint[], state: readonly PricePoint[], today: DayKey): { scope: 'city' | 'state'; summary: PriceSummary } | null {
  const c = priceSummary(city, today);
  if (c) return { scope: 'city', summary: c };
  const s = priceSummary(state, today);
  return s ? { scope: 'state', summary: s } : null;
}

// ---------------------------------------------------------------------------------------------------------------
// Weather care (4.5.3)

export type WeatherGroup = 'microgreens' | 'sprouts' | 'leafy' | 'pudina';

/** Spring onion follows the leafy-pot row until the expert writes its own (draft). */
export function weatherGroup(plantId: PlantId): WeatherGroup {
  if (plantId === 'moong') return 'sprouts';
  if (plantId === 'pudina') return 'pudina';
  if (plantId === 'coriander' || plantId === 'palak' || plantId === 'keerai' || plantId === 'onion') return 'leafy';
  return 'microgreens';
}

/** City forecast for one IST day. Never finer than the city. */
export interface DayForecast { day: DayKey; max: number; min: number; humidity: number; rainChance: number }

export type WeatherCondition = 'hot' | 'humid' | 'cold';

/** Above 35°C; humidity above 80% or a rain chance of 60% or more; a night below 18°C (the low, draft). */
export const WEATHER_LIMITS = { hot: 35, humid: 80, rain: 60, cold: 18 } as const;

export function weatherConditions(f: DayForecast): WeatherCondition[] {
  const out: WeatherCondition[] = [];
  if (f.max > WEATHER_LIMITS.hot) out.push('hot');
  if (f.humidity > WEATHER_LIMITS.humid || f.rainChance >= WEATHER_LIMITS.rain) out.push('humid');
  if (f.min < WEATHER_LIMITS.cold) out.push('cold');
  return out;
}

/** The 4.5.3 table, as published (draft for the expert). Null: no change for that group. */
export const WEATHER_TIPS: Readonly<Record<WeatherCondition, Record<WeatherGroup, string | null>>> = {
  hot: {
    microgreens: 'Extra evening mist; move out of afternoon sun.',
    sprouts: 'Rinse an extra time; keep in shade.',
    leafy: 'Water early morning; partial shade.',
    pudina: 'Keep soil moist; partial shade.',
  },
  humid: {
    microgreens: 'Mist less; keep air moving; watch for mold.',
    sprouts: 'Drain well after rinsing.',
    leafy: 'Water less; check drainage holes.',
    pudina: 'Water less; watch for rot.',
  },
  cold: {
    microgreens: 'Expect slower sprouting.',
    sprouts: 'Expect slower growth.',
    leafy: 'Expect slower growth.',
    pudina: null,
  },
};

/** The one tip for a day: heat first, then humidity, then cold. Null on a calm day. */
export function weatherTip(plantId: PlantId, f: DayForecast): { condition: WeatherCondition; tip: string } | null {
  const g = weatherGroup(plantId);
  for (const c of weatherConditions(f)) {
    const tip = WEATHER_TIPS[c][g];
    if (tip) return { condition: c, tip };
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// Pests and problems (4.5.4)

export interface PestEntry {
  problem: string;
  looks: string;
  fix: string;
  /** When to throw the crop away instead (food safety). */
  discard: string | null;
  /** A harmless look-alike, not a problem. */
  harmless?: boolean;
  /** The Plant Doctor symptom to start from. */
  symptom: Symptom;
  source: Source;
}

const S = DOCTOR_SOURCES;
export const VIKASPEDIA_NSKE: Source = {
  name: 'Vikaspedia: neem seed kernel extract (NSKE)',
  url: 'https://en.vikaspedia.in/viewcontent/agriculture/agri-inputs/bio-inputs/production-of-ipm-inputs/neem-seed-kernal-extract-nske?lgn=en',
};

const MOLD: PestEntry = {
  problem: 'Mold, damping off',
  looks: 'Fluffy white cobweb-like growth; seedlings collapse at the soil line.',
  fix: 'Trays with drainage, clean medium, less water, moving air, thinner sowing.',
  discard: 'Mold on a tray you eat raw: throw the tray away.',
  symptom: 'fuzz',
  source: S.lsuMicro,
};
const ROOT_HAIRS: PestEntry = {
  problem: 'Root hairs (not a problem)',
  looks: 'Fine, even white fuzz on the roots only; it lies flat once misted.',
  fix: 'Nothing to do. Plant Doctor checks root hairs against mold.',
  discard: null,
  harmless: true,
  symptom: 'fuzz',
  source: NEL_GUIDE,
};

/** The 4.5.4 table per plant. Pudina waits for the expert, so it has none and its card is hidden. */
export const PESTS: Readonly<Partial<Record<PlantId, readonly PestEntry[]>>> = {
  mustard: [MOLD, ROOT_HAIRS],
  methi: [MOLD, ROOT_HAIRS],
  radish: [MOLD, ROOT_HAIRS],
  sunflower: [MOLD, ROOT_HAIRS],
  moong: [{ problem: 'Spoiling', looks: 'Sour smell, slimy sprouts.', fix: 'Rinse at least every 12 hours, every 6 to 8 in hot weather, and drain fully.', discard: 'Sour, slimy or moldy: throw them away.', symptom: 'smell', source: S.vtSprouts }],
  keerai: [
    { problem: 'Leaf caterpillar', looks: 'Leaves webbed together with silk, drying up.', fix: 'Pick off and destroy the webbed leaves with the caterpillars.', discard: null, symptom: 'holes', source: S.tnauAmaranth },
    { problem: 'Stem weevil', looks: 'Zig-zag tunnels in the stem; the stem splits.', fix: 'Remove the affected plants.', discard: null, symptom: 'stem', source: S.tnauAmaranth },
  ],
  coriander: [
    { problem: 'Aphids', looks: 'Curled leaves, sticky honeydew, sooty mould.', fix: 'Wash them off with water; a yellow sticky card; neem kernel spray (NSKE).', discard: null, symptom: 'bugs', source: S.tnauCorianderAphid },
  ],
  palak: [
    { problem: 'Leaf miner', looks: 'Wavy (serpentine) tunnels inside the leaves.', fix: 'Pick the mined leaves; neem kernel spray (NSKE).', discard: null, symptom: 'lines', source: S.tnauMiner },
  ],
  onion: [
    { problem: 'Slimy roots', looks: 'Roots turn brown and slimy; the water smells.', fix: 'Change the water daily and rinse the roots.', discard: 'Mushy bulb or a bad smell after rinsing: start again.', symptom: 'slimy', source: NEL_GUIDE },
    { problem: 'Thrips', looks: 'White, silvery patches on the leaves; tips dry downward.', fix: 'Spray with plain water; cut off dried leaves; a sticky card.', discard: null, symptom: 'bugs', source: S.tnauThrips },
  ],
};

export function pestsFor(plantId: PlantId): readonly PestEntry[] {
  return PESTS[plantId] ?? [];
}

/** Nel never shows chemical doses for edible greens grown at home (4.4, 4.5.4). */
export const CHEMICAL_NOTE = 'For a chemical spray, ask your local agriculture office or KVK, and follow the label.';

/** How a Plant Doctor result reads inside "4 growers ... reported {name} this week". */
export const STRUGGLE_NAME: Readonly<Record<Problem, string>> = {
  root_hairs: 'root hairs', mold: 'mold', damping_off: 'damping off', mold_watch: 'possible mold',
  sprout_mold: 'moldy sprouts', yellow_covered: 'pale covered leaves', yellow_wet: 'overwatering',
  yellow_light: 'pale leaves', onion_tired: 'tired regrown onions', leggy: 'leggy seedlings', wilting_dry: 'wilting',
  wilting_rot: 'root rot', too_early: 'slow sprouting', dried_out: 'dried-out seeds', no_sprout: 'seeds not sprouting',
  sprout_slow: 'moong not sprouting', roots_soon: 'slow rooting', roots_slow: 'slow rooting', cutting_rot: 'rotting cuttings',
  sour: 'spoiled sprouts', slimy_roots: 'slimy roots', aphids: 'aphids', thrips: 'thrips', caterpillar: 'leaf caterpillars',
  leaf_caterpillar: 'leaf caterpillars',
  leaf_miner: 'leaf miners', weevil: 'stem weevils', burnt_tips: 'burnt leaf tips', heat_stress: 'heat stress',
  bolting: 'early flowering', hulls: 'stuck seed hulls',
};

/** Shown only when at least this many growers in the city grow the plant (4.5.4), city level only. */
export const STRUGGLES_MIN_GROWERS = 5;

export function showStruggles(growersInCity: number, reporters: number): boolean {
  return growersInCity >= STRUGGLES_MIN_GROWERS && reporters > 0;
}

// ---------------------------------------------------------------------------------------------------------------
// Home-made inputs (4.5.5)

export interface Recipe {
  id: 'panchagavya' | 'nske';
  name: string;
  use: string;
  ingredients: string[];
  steps: string[];
  readyIn: string;
  howToUse: string;
  safety: string;
  sources: Source[];
  /** Our home-scale numbers, not the source's: needs the expert's sign-off. */
  scaledByUs: boolean;
}

export const TNAU_PANCHAGAVYA: Source = {
  name: 'TNAU Agritech: Panchagavya preparation',
  url: 'https://agritech.tnau.ac.in/org_farm/orgfarm_farming_practices_treatment_preperation.html',
};
export const VIKASPEDIA_PANCHAGAVYA: Source = {
  name: 'Vikaspedia: Panchagavya',
  url: 'https://vikaspedia.in/agriculture/agri-inputs/bio-inputs/bioinputs-for-nutrient-management/panchagavya',
};

/** One-tenth of TNAU's 10-litre batch, for a balcony. */
export const PANCHAGAVYA: Recipe = {
  id: 'panchagavya',
  name: 'Panchagavya (balcony batch)',
  use: 'Growth spray',
  ingredients: ['Cow dung 500 g', 'Ghee 100 ml', 'Cow urine 300 ml', 'Milk 200 ml', 'Curd 200 ml'],
  steps: [
    'Mix the dung with the ghee in a plastic tub and keep it for 3 days.',
    'The same day, mix the urine, milk and curd in a second container.',
    'On day 3, mix both together. Cover with a cloth and keep for 7 days in the shade.',
    'Stir with a stick twice a day.',
    'Filter through a cloth and store in bottles with small holes in the caps. It makes about 1 litre.',
  ],
  readyIn: 'About 10 days',
  howToUse: '3% spray: 30 ml in 1 litre of water.',
  safety: 'It smells strong while it ferments: keep it outside and covered. Wash leaves before eating.',
  sources: [TNAU_PANCHAGAVYA, VIKASPEDIA_PANCHAGAVYA],
  scaledByUs: true,
};

export const NSKE: Recipe = {
  id: 'nske',
  name: 'Neem kernel spray (NSKE 5%)',
  use: 'Pest repellent',
  ingredients: ['Dry neem kernels 50 g', 'Water 1 litre', 'A few drops of soap'],
  steps: [
    'Crush the kernels gently.',
    'Soak them overnight in 1 litre of water.',
    'Filter through a cloth and add a few drops of soap.',
    'Spray the same evening, after 3:30 pm. Make it fresh each time.',
  ],
  readyIn: 'Overnight',
  howToUse: 'Evening spray on both sides of the leaves.',
  safety: 'The gap before harvest is set by the expert. Wash leaves before eating.',
  sources: [VIKASPEDIA_NSKE],
  scaledByUs: true,
};

/** Recipes only for plants that take feeding (4.4): coriander, palak, keerai, pudina, potted spring onion. */
export function recipesFor(plantId: PlantId, potted: boolean): Recipe[] {
  const f = getPlant(plantId).feeding;
  if (f === 'regular' || (f === 'later' && potted)) return [PANCHAGAVYA, NSKE];
  return [];
}

// ---------------------------------------------------------------------------------------------------------------
// Sponsored fertiliser card (4.5.6, 22.7)

export type PartnerProductType = 'organic' | 'npk';

export interface PartnerCard {
  partnerId: string;
  name: string;
  product: string;
  type: PartnerProductType;
  url: string | null;
  /** Fertiliser (Control) Order registration or Memorandum of Intimation on file (4.5.6). */
  fcoOnFile: boolean;
}

export interface PartnerMemory {
  /** The remote feature flag: off until the retention goals in section 24 are met. */
  flag: boolean;
  /** Settings: "Show partner suggestions". */
  setting: boolean;
  hidden: readonly string[];
  /** "Not interested", remembered per slot and plant (`feeding:coriander`). */
  notInterested: readonly string[];
  /** The one card already shown this session, if any. */
  sessionCard: string | null;
  /** IST days on which a partner card was shown. */
  shownDays: readonly DayKey[];
}

/** 22.7.2 starting values: one per session, three per week. */
export const PARTNER_WEEKLY_CAP = 3;

export function partnerSlotKey(plantId: PlantId): string {
  return `feeding:${plantId}`;
}

/** The product type the expert approves for a choice. Natural feeding matches organic products only. */
export function productTypeFor(choice: FertiliserChoice): PartnerProductType | null {
  return choice === 'natural' ? 'organic' : choice === 'artificial' ? 'npk' : null;
}

/**
 * Whether the Feeding sheet may show this sponsored card: flag and setting on; a plant that takes feeding with
 * a chosen option; a product of the matching type with its FCO paperwork; not hidden or dismissed; at most one
 * card a session and three days a week.
 */
export function canShowPartner(input: {
  plantId: PlantId;
  choice: FertiliserChoice | null;
  potted: boolean;
  card: PartnerCard;
  memory: PartnerMemory;
  today: DayKey;
}): boolean {
  const { plantId, choice, potted, card, memory, today } = input;
  if (!memory.flag || !memory.setting) return false;
  if (feedingCard(plantId, choice, potted) !== 'plan' || !choice) return false;
  if (productTypeFor(choice) !== card.type || !card.fcoOnFile) return false;
  if (memory.hidden.includes(card.partnerId) || memory.notInterested.includes(partnerSlotKey(plantId))) return false;
  if (memory.sessionCard && memory.sessionCard !== `${card.partnerId}:${plantId}`) return false;
  const week = new Set(memory.shownDays.filter((d) => { const ago = daysBetween(d, today); return ago >= 0 && ago < 7; }));
  return week.has(today) || week.size < PARTNER_WEEKLY_CAP;
}
