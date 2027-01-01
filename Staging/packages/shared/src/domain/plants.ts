/**
 * Plant catalogue (PRD 4.1, 4.3, 4.4).
 * Guide text is English from the PRD and is DRAFT until an agri expert signs it off.
 * Tamil and Kannada names are placeholders until native speakers review them.
 * Locked-plant cycle lengths are drafts (cycle.draft = true) until the expert sets them.
 */
import { tierOnLadder } from './ladder.ts';

export type PlantId =
  | 'mustard' | 'sunflower' | 'methi' | 'radish' | 'moong' | 'onion'
  | 'coriander' | 'palak' | 'keerai' | 'pudina'
  | 'tulsi' | 'wheatgrass' | 'chilli' | 'ctomato' | 'okra' | 'brinjal' | 'curry' | 'lemongrass';

export type Tier = 0 | 1 | 2 | 3 | 4; // 0 = launch plant

/**
 * none: no fertiliser needed (short crops, sprouts).
 * later: none while in water, optional once potted (regrow).
 * regular: natural or artificial choice offered.
 * expert: set by the expert before the plant is released.
 */
export type FeedingClass = 'none' | 'later' | 'regular' | 'expert';
export type FertiliserChoice = 'natural' | 'artificial' | 'later';

export interface LocalName { en: string; ta: string; kn: string }

export interface Plant {
  id: PlantId;
  name: LocalName;
  line: string;
  tier: Tier;
  cycle: { min: number; max: number; draft: boolean };
  feeding: FeedingClass;
  guide: { setup: string; water: string; light?: string; watchOut: string; harvest: string } | null;
  guideStatus: 'draft' | 'reviewed';
  namesReviewed: boolean;
}

export interface TierRule { tier: Exclude<Tier, 0>; xp: number; harvests: number | null; credits: number }

/** PRD 4.3 unlock conditions and PRD 10.2 credit prices for early unlock, read from the ladder. */
// From the ladder (founder, 31 Dec 2026): each tier opens at its level's XP floor, or by harvests where it allows.
export const TIER_RULES: readonly TierRule[] = ([1, 2, 3, 4] as const).map((tier) => {
  const r = tierOnLadder(tier);
  return { tier, xp: r.xp, harvests: r.harvests, credits: r.credits };
});

/** Plants longer than this use the "check-in at least every 2 days" streak rule (PRD 5.2). */
export const SLOW_CROP_DAYS = 21;

const launch = (
  id: PlantId, en: string, ta: string, kn: string, line: string, min: number, max: number,
  feeding: FeedingClass, guide: Plant['guide'],
): Plant => ({ id, name: { en, ta, kn }, line, tier: 0, cycle: { min, max, draft: false }, feeding, guide, guideStatus: 'draft', namesReviewed: false });

const locked = (id: PlantId, en: string, ta: string, kn: string, line: string, tier: Exclude<Tier, 0>, min: number, max: number): Plant => ({
  id, name: { en, ta, kn }, line, tier, cycle: { min, max, draft: true }, feeding: 'expert', guide: null, guideStatus: 'draft', namesReviewed: false,
});

export const PLANTS: readonly Plant[] = [
  launch('mustard', 'Mustard microgreens', 'கடுகு முளைக்கீரை', 'ಸಾಸಿವೆ ಮೊಳಕೆ ಸೊಪ್ಪು', 'Fastest green flex, sprouts in 3 days.', 7, 10, 'none', {
    setup: 'Shallow tray with drainage, coco-peat or garden soil about 2 cm. Sow densely, press gently, no soil cover.',
    water: 'Mist twice a day.', light: 'Light from Day 3.', watchOut: 'Mold from overwatering or poor airflow.', harvest: 'First true leaves, about Day 7 to 10.' }),
  launch('sunflower', 'Sunflower microgreens', 'சூரியகாந்தி முளைக்கீரை', 'ಸೂರ್ಯಕಾಂತಿ ಮೊಳಕೆ ಸೊಪ್ಪು', 'Tiny sunflowers on your balcony.', 8, 10, 'none', {
    setup: 'Soak seeds 8 to 12 hours, sow densely on soil or coco-peat, cover for 2 to 3 days.',
    water: 'Mist twice a day, bottom-water if the soil crusts.', watchOut: 'Seed hulls clinging; mold if humid.', harvest: 'When hulls drop and leaves open.' }),
  launch('methi', 'Methi microgreens', 'வெந்தய முளைக்கீரை', 'ಮೆಂತ್ಯ ಮೊಳಕೆ ಸೊಪ್ಪು', 'Kitchen hero in a week.', 6, 8, 'none', {
    setup: 'Soak 4 to 6 hours, sow on soil or coco-peat.', water: 'Light misting twice a day.',
    watchOut: 'Heat and humidity cause fuzz.', harvest: 'About 8 to 10 cm tall.' }),
  launch('radish', 'Radish microgreens', 'முள்ளங்கி முளைக்கீரை', 'ಮೂಲಂಗಿ ಮೊಳಕೆ ಸೊಪ್ಪು', 'Pink stems, peppery crunch in a week.', 6, 8, 'none', {
    setup: 'Sow densely, light cover for 2 days.', water: 'Mist twice a day.',
    watchOut: 'Root hairs look like mold, so use the Plant Doctor check.', harvest: 'When leaves open.' }),
  launch('moong', 'Moong sprouts', 'பாசிப்பயறு முளை', 'ಹೆಸರು ಕಾಳು ಮೊಳಕೆ', 'No soil, no excuses. A 48-hour win.', 2, 3, 'none', {
    setup: 'Soak overnight, drain, keep in a breathable container.', water: 'Rinse 2 to 3 times a day.',
    watchOut: 'A sour smell means discard; rinse thoroughly.', harvest: 'When tails are about 1 to 2 cm.' }),
  launch('onion', 'Spring onion regrow', 'வெங்காயத்தாள் மறுவளர்ப்பு', 'ಈರುಳ್ಳಿ ಸೊಪ್ಪು ಮರುಬೆಳೆ', "Don't throw the roots, regrow them.", 7, 10, 'later', {
    setup: 'Roots in shallow water, then soil.', water: 'Change the water daily.',
    watchOut: 'Slimy roots mean change the water more often.', harvest: 'Snip greens at 10 cm, and it regrows.' }),
  launch('coriander', 'Coriander', 'கொத்தமல்லி', 'ಕೊತ್ತಂಬರಿ', 'Fresh dhania, no more ₹10 bunches.', 21, 28, 'regular', {
    setup: 'Crush seeds lightly, sow in a pot with drainage.', water: 'Keep evenly moist.', light: 'Bright, partial shade in hot weather.',
    watchOut: 'Bolting in heat.', harvest: 'Cut when leaves are 10 to 15 cm.' }),
  launch('palak', 'Palak (spinach)', 'பசலைக்கீரை', 'ಪಾಲಕ್', 'Iron-rich leaves from a pot.', 28, 35, 'regular', {
    setup: 'Pot at least 20 cm deep, loose soil.', water: 'Moist, not soggy.',
    watchOut: 'Leaf miners, heat stress.', harvest: 'Outer leaves first.' }),
  launch('keerai', 'Keerai (amaranth)', 'தண்டுக்கீரை', 'ದಂಟಿನ ಸೊಪ್ಪು', 'A Tamil and Kannada kitchen classic, grown by you.', 14, 21, 'regular', {
    setup: 'Fine seeds mixed with sand, sprinkled thinly.', water: 'Gentle misting.',
    watchOut: 'Damping off from overwatering.', harvest: 'Baby leaves at about 10 to 15 cm.' }),
  launch('pudina', 'Pudina (mint)', 'புதினா', 'ಪುದೀನ', 'One cutting, endless chutneys.', 21, 28, 'regular', {
    setup: 'Stem cutting in water, then pot.', water: 'Keep moist.', light: 'Partial shade.',
    watchOut: 'Root rot.', harvest: 'Pinch tips to bush out.' }),
  locked('tulsi', 'Tulsi (holy basil)', 'துளசி', 'ತುಳಸಿ', 'Sacred and fragrant.', 1, 25, 35),
  locked('wheatgrass', 'Wheatgrass', 'கோதுமைப் புல்', 'ಗೋಧಿ ಹುಲ್ಲು', 'The juice-bar green.', 1, 7, 10),
  locked('chilli', 'Green chilli', 'பச்சை மிளகாய்', 'ಹಸಿರು ಮೆಣಸಿನಕಾಯಿ', 'Brings the heat.', 2, 60, 90),
  locked('ctomato', 'Cherry tomato', 'செர்ரி தக்காளி', 'ಚೆರ್ರಿ ಟೊಮೆಟೊ', 'A sweet snack.', 2, 60, 80),
  locked('okra', 'Okra (bhendi)', 'வெண்டைக்காய்', 'ಬೆಂಡೆಕಾಯಿ', 'Tall and proud.', 3, 50, 65),
  locked('brinjal', 'Brinjal', 'கத்தரிக்காய்', 'ಬದನೆಕಾಯಿ', 'A curry favourite.', 3, 70, 90),
  locked('curry', 'Curry leaf', 'கறிவேப்பிலை', 'ಕರಿಬೇವು', 'The kitchen tree.', 4, 90, 150),
  locked('lemongrass', 'Lemongrass', 'எலுமிச்சைப் புல்', 'ನಿಂಬೆ ಹುಲ್ಲು', 'Cool tea in a pot.', 4, 60, 90),
];

const BY_ID = new Map<PlantId, Plant>(PLANTS.map((p) => [p.id, p]));

export function getPlant(id: PlantId): Plant {
  const p = BY_ID.get(id);
  if (!p) throw new Error(`Unknown plant: ${id}`);
  return p;
}

export function isPlantId(v: string): v is PlantId {
  return BY_ID.has(v as PlantId);
}

export const LAUNCH_PLANT_IDS: readonly PlantId[] = PLANTS.filter((p) => p.tier === 0).map((p) => p.id);

export function isSlowCrop(p: Plant): boolean {
  return p.cycle.max > SLOW_CROP_DAYS;
}

/** Typical days to harvest shown on cards ("About N days"). */
export function typicalDays(p: Plant): number {
  return Math.round((p.cycle.min + p.cycle.max) / 2);
}

export function tierRule(tier: Exclude<Tier, 0>): TierRule {
  const r = TIER_RULES.find((t) => t.tier === tier);
  if (!r) throw new Error(`Unknown tier ${tier}`);
  return r;
}

/** Fertiliser choices the guide may offer for a plant (PRD 4.4). */
export function fertiliserOptions(p: Plant, potted = false): FertiliserChoice[] {
  switch (p.feeding) {
    case 'none':
      return [];
    case 'later':
      return potted ? ['natural', 'artificial', 'later'] : [];
    case 'regular':
      return ['natural', 'artificial', 'later'];
    case 'expert':
      return [];
  }
}

/** Things to have before sowing, for the "What you need" list (PRD 3.1, 22.7). Keys map to i18n `need.*`. */
export type NeedKey = 'tray' | 'pot' | 'jar' | 'glass' | 'seeds' | 'moong' | 'roots' | 'cutting' | 'medium' | 'spray' | 'can';

export function whatYouNeed(p: Plant): NeedKey[] {
  switch (p.id) {
    case 'mustard': case 'sunflower': case 'methi': case 'radish':
      return ['tray', 'seeds', 'medium', 'spray'];
    case 'moong':
      return ['moong', 'jar'];
    case 'onion':
      return ['roots', 'glass'];
    case 'coriander': case 'palak': case 'keerai':
      return ['pot', 'seeds', 'medium', 'can'];
    case 'pudina':
      return ['pot', 'cutting', 'medium', 'can'];
    default:
      return []; // unlocked plants get their list with the expert guide
  }
}

/** Why a plant gets no fertiliser choice (PRD 4.4). Keys map to i18n `fert.why.*`. */
export function feedingNote(p: Plant): 'microgreens' | 'sprouts' | 'regrow' | 'expert' | null {
  if (p.feeding === 'none') return p.id === 'moong' ? 'sprouts' : 'microgreens';
  if (p.feeding === 'later') return 'regrow';
  if (p.feeding === 'expert') return 'expert';
  return null;
}

/**
 * Out-of-season starts (PRD 16.5) are allowed with a calm note. DRAFT until the agri expert signs it off: which
 * plants struggle in the hottest weeks (bolting, slow germination) and which rot or mould easily in the wet months.
 * Rain months differ by state: the south-west monsoon in Karnataka, the north-east monsoon in Tamil Nadu.
 */
export type SeasonNote = 'heat' | 'rain';
export const HEAT_MONTHS: readonly number[] = [4, 5];
export const RAIN_MONTHS: Readonly<Record<'Karnataka' | 'Tamil Nadu', readonly number[]>> = { Karnataka: [6, 7, 8, 9], 'Tamil Nadu': [10, 11, 12] };
const SEASON_SENSITIVE: Partial<Record<PlantId, readonly SeasonNote[]>> = {
  coriander: ['heat'], palak: ['heat'], methi: ['heat'], sunflower: ['rain'], onion: ['rain'], pudina: ['rain'],
};

/** The season note for starting this plant now in this state (1-based month), or null when it is a fine time. */
export function seasonNote(plantId: PlantId, state: 'Karnataka' | 'Tamil Nadu' | null, month: number): SeasonNote | null {
  const s = SEASON_SENSITIVE[plantId];
  if (!s) return null;
  if (s.includes('heat') && HEAT_MONTHS.includes(month)) return 'heat';
  if (s.includes('rain') && state && RAIN_MONTHS[state].includes(month)) return 'rain';
  return null;
}
