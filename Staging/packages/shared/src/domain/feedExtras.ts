/**
 * Feed extras (PRD 6.7, 6.9, 6.10, 6.1 cold start): the plant fact of the day, weather stakes and the impact
 * counter. Pure rules on server time (IST); the service supplies the library, the city weather and the cheers.
 */
import type { Locale } from '../theme/tokens.ts';
import type { PlantId } from './plants.ts';
import type { DayKey } from './time.ts';
import { addDays, daysBetween, istDayKey } from './time.ts';
import { YEAR_OF_FACTS, type FactKind } from './facts/index.ts';

export type { FactKind } from './facts/index.ts';

// ---------------------------------------------------------------------------------------------------------------
// Plant fact of the day (6.7)

export interface PlantFact {
  id: string;
  /** A fact, a grow tip, a thought (an original line) or why it matters: the card's byline says which. */
  kind: FactKind;
  text: Record<Locale, string>;
  /** Plants the fact is about; empty for a general tip. */
  plants: PlantId[];
  /** Scheduled for one IST day (a festival, a season); otherwise it takes its turn in the rotation. */
  on: DayKey | null;
  /** Only expert-reviewed facts go to growers; the preview shows drafts. */
  reviewed: boolean;
}

const day = (id: string, on: DayKey, en: string, ta: string, kn: string): PlantFact => ({ id, kind: 'impact', plants: [], on, reviewed: false, text: { en, ta, kn } });

/** Days the world marks for land, water and food: these win their day over the rotation. */
const MARKED_DAYS: readonly PlantFact[] = [
  day('w_wetlands_2027', '2027-02-02', 'World Wetlands Day. Wetlands store water, clean it and shelter countless birds.', 'உலக ஈரநில நாள். ஈரநிலங்கள் நீரைச் சேமித்து, சுத்தப்படுத்தி, எண்ணற்ற பறவைகளுக்கு வீடாகின்றன.', 'ವಿಶ್ವ ಜೌಗುಭೂಮಿ ದಿನ. ಜೌಗುಭೂಮಿಗಳು ನೀರು ಸಂಗ್ರಹಿಸಿ, ಶುದ್ಧಗೊಳಿಸಿ, ಲೆಕ್ಕವಿಲ್ಲದ ಹಕ್ಕಿಗಳಿಗೆ ಆಶ್ರಯ ಕೊಡುತ್ತವೆ.'),
  day('w_forests_2027', '2027-03-21', 'International Day of Forests. Every tree you protect is shade, rain and a home for others.', 'சர்வதேச வன நாள். நீ காக்கும் ஒவ்வொரு மரமும் நிழல், மழை, பிறருக்கு வீடு.', 'ಅಂತಾರಾಷ್ಟ್ರೀಯ ಅರಣ್ಯ ದಿನ. ನೀವು ಕಾಪಾಡುವ ಪ್ರತಿ ಮರವೂ ನೆರಳು, ಮಳೆ, ಇತರರಿಗೆ ಮನೆ.'),
  day('w_water_2027', '2027-03-22', 'World Water Day. Water your plants in the morning and save a little for tomorrow.', 'உலக நீர் நாள். காலையில் செடிகளுக்கு நீர் ஊற்று, நாளைக்காகக் கொஞ்சம் சேமி.', 'ವಿಶ್ವ ಜಲ ದಿನ. ಬೆಳಿಗ್ಗೆ ಗಿಡಗಳಿಗೆ ನೀರು ಹಾಕಿ, ನಾಳೆಗಾಗಿ ಸ್ವಲ್ಪ ಉಳಿಸಿ.'),
  day('w_earth_2027', '2027-04-22', 'Earth Day. One pot, one plant, one person at a time, the planet gets a little greener.', 'பூமி நாள். ஒரு தொட்டி, ஒரு செடி, ஒரு மனிதர் என, பூமி கொஞ்சம் கொஞ்சமாகப் பசுமையாகிறது.', 'ಭೂ ದಿನ. ಒಂದು ಕುಂಡ, ಒಂದು ಗಿಡ, ಒಬ್ಬ ಮನುಷ್ಯ ಎಂದು ಭೂಮಿ ಸ್ವಲ್ಪ ಸ್ವಲ್ಪವಾಗಿ ಹಸಿರಾಗುತ್ತದೆ.'),
  day('w_bees_2027', '2027-05-20', 'World Bee Day. Let a herb flower on your balcony today. The bees will find it.', 'உலகத் தேனீ நாள். இன்று உன் பால்கனியில் ஒரு மூலிகையைப் பூக்கவிடு. தேனீக்கள் கண்டுபிடிக்கும்.', 'ವಿಶ್ವ ಜೇನುನೊಣ ದಿನ. ಇಂದು ನಿಮ್ಮ ಬಾಲ್ಕನಿಯಲ್ಲಿ ಒಂದು ಗಿಡಮೂಲಿಕೆಗೆ ಹೂ ಬಿಡಲು ಬಿಡಿ. ಜೇನುನೊಣಗಳು ಹುಡುಕುತ್ತವೆ.'),
  day('w_environment_2027', '2027-06-05', 'World Environment Day. Your garden is part of the environment too. Look after it today.', 'உலகச் சுற்றுச்சூழல் நாள். உன் தோட்டமும் சுற்றுச்சூழலின் பகுதிதான். இன்று அதைப் பேணு.', 'ವಿಶ್ವ ಪರಿಸರ ದಿನ. ನಿಮ್ಮ ತೋಟವೂ ಪರಿಸರದ ಭಾಗವೇ. ಇಂದು ಅದನ್ನು ನೋಡಿಕೊಳ್ಳಿ.'),
  day('w_food_2027', '2027-10-16', 'World Food Day. Eat what you grew, waste a little less, and thank a farmer.', 'உலக உணவு நாள். நீ வளர்த்ததைச் சாப்பிடு, கொஞ்சம் குறைவாக வீணாக்கு, ஒரு விவசாயிக்கு நன்றி சொல்.', 'ವಿಶ್ವ ಆಹಾರ ದಿನ. ನೀವು ಬೆಳೆಸಿದ್ದನ್ನು ತಿನ್ನಿ, ಸ್ವಲ್ಪ ಕಡಿಮೆ ವ್ಯರ್ಥ ಮಾಡಿ, ಒಬ್ಬ ರೈತರಿಗೆ ಧನ್ಯವಾದ ಹೇಳಿ.'),
  day('w_soil_2027', '2027-12-05', 'World Soil Day. Feed your soil with compost today; it feeds everything else.', 'உலக மண் நாள். இன்று உன் மண்ணுக்கு உரம் கொடு; அது மற்ற எல்லாவற்றுக்கும் உணவளிக்கிறது.', 'ವಿಶ್ವ ಮಣ್ಣಿನ ದಿನ. ಇಂದು ನಿಮ್ಮ ಮಣ್ಣಿಗೆ ಗೊಬ್ಬರ ಕೊಡಿ; ಅದು ಉಳಿದೆಲ್ಲಕ್ಕೂ ಉಣಿಸುತ್ತದೆ.'),
  day('w_farmers_2027', '2027-12-23', 'National Farmers\' Day in India. Every meal today was grown by someone. Thank them.', 'இந்தியாவின் தேசிய விவசாயிகள் நாள். இன்றைய ஒவ்வொரு உணவையும் யாரோ வளர்த்தார்கள். அவர்களுக்கு நன்றி சொல்.', 'ಭಾರತದ ರಾಷ್ಟ್ರೀಯ ರೈತರ ದಿನ. ಇಂದಿನ ಪ್ರತಿ ಊಟವನ್ನೂ ಯಾರೋ ಬೆಳೆಸಿದ್ದಾರೆ. ಅವರಿಗೆ ಧನ್ಯವಾದ ಹೇಳಿ.'),
];

/** The draft library: a line for each day of the year, plus the marked days. The admin owns the real one. */
export const FACT_LIBRARY: readonly PlantFact[] = [...YEAR_OF_FACTS, ...MARKED_DAYS];

/**
 * Today's fact: one scheduled for this IST day wins; otherwise the library takes turns by day, starting from a
 * fact about a plant the viewer grows when there is one. The same everywhere for the same day and viewer.
 */
export function factOfDay(library: readonly PlantFact[], day: DayKey, o: { myPlants?: readonly PlantId[]; allowDrafts?: boolean } = {}): PlantFact | null {
  const usable = library.filter((f) => f.reviewed || o.allowDrafts);
  if (!usable.length) return null;
  const scheduled = usable.find((f) => f.on === day);
  if (scheduled) return scheduled;
  const rotation = usable.filter((f) => f.on === null);
  if (!rotation.length) return null;
  const n = Math.abs(daysBetween('2026-01-01', day));
  const mine = new Set(o.myPlants ?? []);
  // Prefer a fact about the viewer's plants, but only on alternate days so general tips still get their turn.
  const relevant = rotation.filter((f) => f.plants.some((p) => mine.has(p)));
  if (relevant.length && n % 2 === 0) return relevant[(n / 2) % relevant.length] ?? null;
  return rotation[n % rotation.length] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// Weather stakes (6.9)

export type StakeWeather = 'heat' | 'heavy_rain' | 'humid';
export type StakePick = 'survive' | 'struggle';

/** City-level extremes that open a stake: heat above 38 °C, heavy rain (IMD: 64.5 mm or more in a day), a humid spell. */
export const STAKE_LIMITS = { heatC: 38, rainMm: 64.5, humidPct: 85, humidDays: 2 } as const;
/** A stake resolves from the next check-ins, 24 to 48 hours after it opens. */
export const STAKE_RESOLVE_HOURS = { from: 24, by: 48 } as const;
/** Points for a weather stake (PRD 6.9): taking part and being right. */
export const STAKE_POINTS = { join: 2, correct: 10 } as const;

export function weatherExtreme(w: { maxC: number; rainMm: number; humidityPct: number; humidDays: number }): StakeWeather | null {
  if (w.maxC > STAKE_LIMITS.heatC) return 'heat';
  if (w.rainMm >= STAKE_LIMITS.rainMm) return 'heavy_rain';
  if (w.humidityPct >= STAKE_LIMITS.humidPct && w.humidDays >= STAKE_LIMITS.humidDays) return 'humid';
  return null;
}

/** Whether a grow can carry a stake: the grower has not opted out (on by default), it is growing, and not on harvest day. */
export function stakeEligible(g: { optedOut: boolean; status: 'growing' | 'harvested' | 'failed'; day: number; totalDays: number }): boolean {
  return !g.optedOut && g.status === 'growing' && g.day < g.totalDays;
}

export interface StakeState {
  growerId: string;
  openedAt: string;
  resolved: StakePick | null;
  myPick: StakePick | null;
}

export type StakePickCheck = { ok: true } | { ok: false; reason: 'own' | 'picked' | 'closed' | 'resolved' };

/** One pick per watcher, never on your own plant, and only until the resolve window starts (24 hours). */
export function canPickStake(s: StakeState, meId: string, now: Date): StakePickCheck {
  if (s.growerId === meId) return { ok: false, reason: 'own' };
  if (s.resolved) return { ok: false, reason: 'resolved' };
  if (s.myPick) return { ok: false, reason: 'picked' };
  if (now.getTime() >= new Date(s.openedAt).getTime() + STAKE_RESOLVE_HOURS.from * 3600_000) return { ok: false, reason: 'closed' };
  return { ok: true };
}

/**
 * The outcome from the next check-ins after the window opens: the plant survived if a check-in passed and its
 * vitality held (no drop of 15 or more); it struggled if the grower missed, failed the crop, or vitality fell.
 * Null while no check-in has come in and the 48 hours are not over.
 */
export function resolveStake(
  s: { openedAt: string; vitalityBefore: number },
  next: Array<{ at: string; passed: boolean; vitality: number; failed?: boolean }>,
  now: Date,
): StakePick | null {
  const from = new Date(s.openedAt).getTime() + STAKE_RESOLVE_HOURS.from * 3600_000;
  const by = new Date(s.openedAt).getTime() + STAKE_RESOLVE_HOURS.by * 3600_000;
  const inWindow = next.filter((c) => { const t = new Date(c.at).getTime(); return t >= from && t <= by; });
  if (inWindow.some((c) => c.failed)) return 'struggle';
  const passed = inWindow.find((c) => c.passed);
  if (passed) return s.vitalityBefore - passed.vitality >= 15 ? 'struggle' : 'survive';
  return now.getTime() > by ? 'struggle' : null;
}

export function stakePoints(pick: StakePick | null, outcome: StakePick | null): number {
  if (!pick || !outcome) return 0;
  return STAKE_POINTS.join + (pick === outcome ? STAKE_POINTS.correct : 0);
}

/** The latest IST day by which the stake resolves. */
export function stakeResolvesBy(openedAt: string): DayKey {
  return istDayKey(new Date(new Date(openedAt).getTime() + STAKE_RESOLVE_HOURS.by * 3600_000));
}

// ---------------------------------------------------------------------------------------------------------------
// Impact counter (6.10)

/**
 * "Your cheers helped N plants this month": distinct plants the watcher cheered this IST month that reached Day 7
 * or harvest within the same month. A plant counts once however many times it was cheered.
 */
export function cheersHelped(
  cheers: ReadonlyArray<{ growId: string; at: string }>,
  plants: ReadonlyArray<{ growId: string; startedOn: DayKey; harvestedOn: DayKey | null; failedOn?: DayKey | null }>,
  now: Date,
): number {
  const month = istDayKey(now).slice(0, 7);
  const cheered = new Set(cheers.filter((c) => istDayKey(new Date(c.at)).slice(0, 7) === month).map((c) => c.growId));
  const today = istDayKey(now);
  let n = 0;
  for (const p of plants) {
    if (!cheered.has(p.growId)) continue;
    const day7 = addDays(p.startedOn, 6);
    const reachedDay7 = day7.slice(0, 7) === month && day7 <= today && (!p.failedOn || p.failedOn >= day7);
    const harvested = p.harvestedOn !== null && p.harvestedOn.slice(0, 7) === month;
    if (reachedDay7 || harvested) n += 1;
  }
  return n;
}
