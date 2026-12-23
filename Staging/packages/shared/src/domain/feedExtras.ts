/**
 * Feed extras (PRD 6.7, 6.9, 6.10, 6.1 cold start): the plant fact of the day, weather stakes and the impact
 * counter. Pure rules on server time (IST); the service supplies the library, the city weather and the cheers.
 */
import type { Locale } from '../theme/tokens.ts';
import type { PlantId } from './plants.ts';
import type { DayKey } from './time.ts';
import { addDays, daysBetween, istDayKey } from './time.ts';

// ---------------------------------------------------------------------------------------------------------------
// Plant fact of the day (6.7)

export interface PlantFact {
  id: string;
  text: Record<Locale, string>;
  /** Plants the fact is about; empty for a general tip. */
  plants: PlantId[];
  /** Scheduled for one IST day (a festival, a season); otherwise it takes its turn in the rotation. */
  on: DayKey | null;
  /** Only expert-reviewed facts go to growers; the preview shows drafts, labelled. */
  reviewed: boolean;
}

/** The draft library. The admin owns the real one (scheduling, language, plant tags, review flag). */
export const FACT_LIBRARY: readonly PlantFact[] = [
  { id: 'fact_mustard_heat', plants: ['mustard'], on: null, reviewed: false, text: {
    en: 'Mustard microgreens taste more peppery when they grow a little cooler.',
    ta: 'கடுகு நுண்கீரை சற்று குளிர்ந்த இடத்தில் வளர்ந்தால் அதிக காரமாக இருக்கும்.',
    kn: 'ಸಾಸಿವೆ ಮೈಕ್ರೋಗ್ರೀನ್ಸ್ ಸ್ವಲ್ಪ ತಂಪಿನಲ್ಲಿ ಬೆಳೆದರೆ ಹೆಚ್ಚು ಖಾರವಾಗಿರುತ್ತವೆ.' } },
  { id: 'fact_methi_soak', plants: ['methi'], on: null, reviewed: false, text: {
    en: 'Soaking methi seeds for 6 hours helps them sprout evenly.',
    ta: 'வெந்தய விதைகளை 6 மணி நேரம் ஊறவைத்தால் சீராக முளைக்கும்.',
    kn: 'ಮೆಂತ್ಯ ಬೀಜಗಳನ್ನು 6 ಗಂಟೆ ನೆನೆಸಿದರೆ ಸಮವಾಗಿ ಮೊಳಕೆ ಬರುತ್ತದೆ.' } },
  { id: 'fact_light_lean', plants: [], on: null, reviewed: false, text: {
    en: 'Seedlings lean towards light. Turn the tray a little each day so they grow straight.',
    ta: 'நாற்றுகள் வெளிச்சத்தை நோக்கிச் சாயும். நேராக வளர தினமும் தட்டைச் சற்று திருப்புங்கள்.',
    kn: 'ಸಸಿಗಳು ಬೆಳಕಿನ ಕಡೆ ಬಾಗುತ್ತವೆ. ನೇರವಾಗಿ ಬೆಳೆಯಲು ಪ್ರತಿದಿನ ತಟ್ಟೆಯನ್ನು ಸ್ವಲ್ಪ ತಿರುಗಿಸಿ.' } },
  { id: 'fact_coriander_split', plants: ['coriander'], on: null, reviewed: false, text: {
    en: 'Each coriander seed is really two seeds. Crush them lightly before sowing.',
    ta: 'ஒவ்வொரு கொத்தமல்லி விதையிலும் இரண்டு விதைகள் உள்ளன. விதைப்பதற்கு முன் லேசாக நசுக்குங்கள்.',
    kn: 'ಪ್ರತಿ ಕೊತ್ತಂಬರಿ ಬೀಜದಲ್ಲಿ ಎರಡು ಬೀಜಗಳಿವೆ. ಬಿತ್ತುವ ಮೊದಲು ಸ್ವಲ್ಪ ಜಜ್ಜಿ.' } },
  { id: 'fact_water_morning', plants: [], on: null, reviewed: false, text: {
    en: 'Water in the morning. Leaves that stay wet overnight invite mould.',
    ta: 'காலையில் தண்ணீர் ஊற்றுங்கள். இரவு முழுவதும் ஈரமாக இருக்கும் இலைகளில் பூஞ்சை வரும்.',
    kn: 'ಬೆಳಿಗ್ಗೆ ನೀರು ಹಾಕಿ. ರಾತ್ರಿಯಿಡೀ ಒದ್ದೆಯಾಗಿರುವ ಎಲೆಗಳಿಗೆ ಬೂಸ್ಟ್ ಬರುತ್ತದೆ.' } },
  { id: 'fact_sunflower_hulls', plants: ['sunflower'], on: null, reviewed: false, text: {
    en: 'Sunflower shoots shed their hulls by Day 6. A gentle mist helps them let go.',
    ta: 'சூரியகாந்தி முளைகள் 6ஆம் நாளுக்குள் தோலை உதிர்க்கும். லேசான நீர்த்தெளிப்பு உதவும்.',
    kn: 'ಸೂರ್ಯಕಾಂತಿ ಮೊಳಕೆಗಳು 6ನೇ ದಿನದೊಳಗೆ ಸಿಪ್ಪೆ ಬಿಡುತ್ತವೆ. ಹಗುರವಾಗಿ ನೀರು ಸಿಂಪಡಿಸಿದರೆ ಸಹಾಯ.' } },
  { id: 'fact_moong_dark', plants: ['moong'], on: null, reviewed: false, text: {
    en: 'Moong sprouts grow longer tails in the dark. Keep the jar covered.',
    ta: 'பாசிப்பயறு முளைகள் இருட்டில் நீளமாக வளரும். பாத்திரத்தை மூடி வையுங்கள்.',
    kn: 'ಹೆಸರು ಕಾಳಿನ ಮೊಳಕೆ ಕತ್ತಲಲ್ಲಿ ಉದ್ದವಾಗಿ ಬೆಳೆಯುತ್ತದೆ. ಪಾತ್ರೆಯನ್ನು ಮುಚ್ಚಿಡಿ.' } },
  { id: 'fact_radish_pink', plants: ['radish'], on: null, reviewed: false, text: {
    en: 'Radish stems turn pinker with more light in the last two days.',
    ta: 'கடைசி இரண்டு நாட்களில் அதிக வெளிச்சம் கிடைத்தால் முள்ளங்கித் தண்டுகள் இன்னும் இளஞ்சிவப்பாகும்.',
    kn: 'ಕೊನೆಯ ಎರಡು ದಿನ ಹೆಚ್ಚು ಬೆಳಕು ಸಿಕ್ಕರೆ ಮೂಲಂಗಿ ಕಾಂಡಗಳು ಇನ್ನಷ್ಟು ಗುಲಾಬಿ ಬಣ್ಣಕ್ಕೆ ತಿರುಗುತ್ತವೆ.' } },
  { id: 'fact_pudina_cut', plants: ['pudina'], on: null, reviewed: false, text: {
    en: 'Pinch pudina just above a pair of leaves and it grows back bushier.',
    ta: 'புதினாவை ஒரு ஜோடி இலைகளுக்கு மேலே கிள்ளினால் இன்னும் அடர்த்தியாக வளரும்.',
    kn: 'ಪುದೀನವನ್ನು ಎರಡು ಎಲೆಗಳ ಮೇಲೆ ಚಿವುಟಿದರೆ ಇನ್ನಷ್ಟು ದಟ್ಟವಾಗಿ ಬೆಳೆಯುತ್ತದೆ.' } },
  { id: 'fact_drain', plants: [], on: null, reviewed: false, text: {
    en: 'Roots need air as much as water. A tray that drains well grows faster.',
    ta: 'வேர்களுக்கு தண்ணீர் போலவே காற்றும் தேவை. நன்றாக வடியும் தட்டில் வேகமாக வளரும்.',
    kn: 'ಬೇರುಗಳಿಗೆ ನೀರಿನಷ್ಟೇ ಗಾಳಿಯೂ ಬೇಕು. ಚೆನ್ನಾಗಿ ನೀರು ಬಸಿಯುವ ತಟ್ಟೆಯಲ್ಲಿ ಬೇಗ ಬೆಳೆಯುತ್ತದೆ.' } },
];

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
