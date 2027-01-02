/**
 * Sample insight data for the preview (PRD 4.5). The live server fills the same shapes from Agmarknet
 * (nightly), the IMD city forecast (every 3 hours) and the admin's monthly TNAU notes; until then every
 * sheet says "Sample data". Levels are December-like wholesale ranges and city weather normals, with the
 * gaps a real feed has: Mysuru has no mint reports (state average), Tamil Nadu has no mustard-leaf market
 * (card hidden), and cities outside the pilot have no forecast yet.
 */
import type { SkyWeather } from '../../domain/sky.ts';
import type { PlantId, FertiliserChoice } from '../../domain/plants.ts';
import type { Problem } from '../../domain/doctor.ts';
import { HUBS } from '../../domain/place.ts';
import { addDays, daysBetween, istDayKey, type DayKey } from '../../domain/time.ts';
import { feedingCard } from '../../domain/hub.ts';
import {
  mandiFor, pickPrice, pestsFor, recipesFor, showStruggles, weatherTip, productTypeFor,
  type PartnerCard, type PricePoint,
} from '../../domain/insights.ts';
import type { PlantInsights, InsightPests } from '../types.ts';

const AGMARKNET = { name: 'Agmarknet, Ministry of Agriculture', url: 'https://agmarknet.gov.in/' };
const IMD = { name: 'India Meteorological Department, city forecast', url: 'https://mausam.imd.gov.in/' };

/** Sample modal prices in ₹ per quintal for a Bengaluru December, and the shape of the last 4 weeks. */
const BASE: Record<string, { modal: number; weeks: [number, number, number, number] }> = {
  'Coriander(Leaves)': { modal: 4000, weeks: [0.95, 0.97, 1.0, 1.12] },
  Spinach: { modal: 2600, weeks: [1.04, 1.02, 1.0, 0.99] },
  Amaranthus: { modal: 2200, weeks: [0.98, 1.0, 1.0, 1.03] },
  'Mint(Pudina)': { modal: 3000, weeks: [1.12, 1.06, 1.0, 0.88] },
  'Methi(Leaves)': { modal: 4200, weeks: [1.0, 1.01, 1.0, 1.02] },
  'Mustard leaf': { modal: 2800, weeks: [0.97, 1.0, 1.0, 1.04] },
  'Onion Green': { modal: 3400, weeks: [0.9, 0.94, 1.0, 1.08] },
  Radish: { modal: 2000, weeks: [1.02, 1.0, 1.0, 0.98] },
};

const CITY_FACTOR: Record<string, number> = { Bengaluru: 1, Mysuru: 0.92, Chennai: 1.08, Coimbatore: 0.95, Madurai: 0.98 };

/** Which commodities each pilot market reports (the gaps are deliberate, see the header). */
const REPORTS: Record<string, readonly string[]> = {
  Bengaluru: Object.keys(BASE),
  Mysuru: Object.keys(BASE).filter((c) => c !== 'Mint(Pudina)' && c !== 'Mustard leaf'),
  Chennai: Object.keys(BASE).filter((c) => c !== 'Mustard leaf'),
  Coimbatore: Object.keys(BASE).filter((c) => c !== 'Mustard leaf'),
  Madurai: Object.keys(BASE).filter((c) => c !== 'Mustard leaf' && c !== 'Methi(Leaves)'),
};

/** A small stable wobble, so the line looks like real daily reports. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

function cityPoints(city: string, commodity: string, today: DayKey): PricePoint[] {
  const base = BASE[commodity];
  const factor = CITY_FACTOR[city];
  if (!base || factor === undefined || !REPORTS[city]?.includes(commodity)) return [];
  const out: PricePoint[] = [];
  for (let ago = 27; ago >= 0; ago--) {
    const day = addDays(today, -ago);
    if (hash(`${city}:${commodity}:${day}:off`) < 0.15) continue; // markets skip some days
    const week = base.weeks[3 - Math.floor(ago / 7)] ?? 1;
    const wobble = 0.98 + hash(`${city}:${commodity}:${day}`) * 0.04;
    out.push({ day, modal: Math.round((base.modal * factor * week * wobble) / 10) * 10 });
  }
  return out;
}

function stateOf(city: string): string | null {
  return HUBS.find((h) => h.city === city)?.state ?? null;
}

/** The state average: the mean of that state's pilot markets that report the commodity, day by day. */
function statePoints(state: string, commodity: string, today: DayKey): PricePoint[] {
  const cities = HUBS.filter((h) => h.state === state && CITY_FACTOR[h.city] !== undefined).map((h) => h.city);
  const byDay = new Map<DayKey, number[]>();
  for (const c of cities) for (const p of cityPoints(c, commodity, today)) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p.modal]);
  return [...byDay.entries()].map(([day, xs]) => ({ day, modal: Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) }));
}

/** December city normals: high, low, humidity, rain chance. */
const CLIMATE: Record<string, [number, number, number, number]> = {
  Bengaluru: [27, 16, 68, 10],
  Mysuru: [28, 17, 65, 10],
  Chennai: [29, 23, 82, 45],
  Coimbatore: [29, 20, 72, 20],
  Madurai: [30, 22, 76, 35],
};

/** The admin's monthly lines, from TNAU's district pest forecast. */
const MONTH_NOTES: Record<string, Partial<Record<PlantId, string>>> = {
  Bengaluru: { coriander: 'Aphids reported this month: check the leaf undersides.' },
  Chennai: { keerai: 'Leaf caterpillars are active this month: look for webbed leaves.', palak: 'Leaf miners reported this month in humid weather.' },
};

/** How many growers in each city grow the plant (sample), and earlier reports this week. */
const GROWERS: Record<string, Partial<Record<PlantId, number>>> = {
  Bengaluru: { mustard: 18, methi: 9, radish: 7, sunflower: 6, moong: 11, coriander: 12, palak: 6, keerai: 4, pudina: 5, onion: 8 },
  Chennai: { mustard: 7, methi: 10, coriander: 9, keerai: 8, palak: 5 },
};
const EARLIER_REPORTS: Record<string, Partial<Record<PlantId, Partial<Record<Problem, number>>>>> = {
  Bengaluru: { coriander: { aphids: 3 }, mustard: { mold: 2 } },
  Chennai: { keerai: { caterpillar: 2 } },
};

export const SAMPLE_PARTNERS: Record<'organic' | 'npk', PartnerCard> = {
  organic: { partnerId: 'sample_organic', name: 'Sample partner (preview)', product: 'Vermicompost, 1 kg', type: 'organic', url: null, fcoOnFile: true },
  npk: { partnerId: 'sample_npk', name: 'Sample partner (preview)', product: 'Water-soluble NPK 19:19:19, 500 g', type: 'npk', url: null, fcoOnFile: true },
};

export interface ReportRow { growId: string; plantId: PlantId; city: string; day: DayKey; problem: Problem }

/** Problems that are not real struggles: look-alikes, patience, or a watch-only result. */
const NOT_A_STRUGGLE = new Set<Problem>(['root_hairs', 'too_early', 'mold_watch', 'roots_soon']);

export function sampleInsights(input: {
  growId: string;
  plantId: PlantId;
  choice: FertiliserChoice | null;
  potted: boolean;
  city: string | null;
  now: Date;
  reports: readonly ReportRow[];
}): PlantInsights {
  const { growId, plantId, choice, potted, city, now, reports } = input;
  const today = istDayKey(now);

  let price: PlantInsights['price'] = null;
  const mandi = mandiFor(plantId);
  const state = city ? stateOf(city) : null;
  if (city && mandi) {
    const picked = pickPrice(cityPoints(city, mandi.commodity, today), state ? statePoints(state, mandi.commodity, today) : [], today);
    if (picked) price = { commodity: mandi.commodity, label: mandi.label, scope: picked.scope, place: picked.scope === 'city' ? city : state ?? city, summary: picked.summary, source: AGMARKNET };
  }

  let weather: PlantInsights['weather'] = null;
  const normal = city ? CLIMATE[city] : undefined;
  if (city && normal) {
    const [max, min, humidity, rain] = normal;
    const days = [0, 1, 2, 3].map((i) => {
      const day = addDays(today, i);
      const w = (k: string) => hash(`${city}:${day}:${k}`);
      const f = {
        day,
        max: Math.round(max - 1 + w('max') * 2),
        min: Math.round(min - 1 + w('min') * 2),
        humidity: Math.round(humidity - 5 + w('hum') * 10),
        rainChance: Math.max(0, Math.min(100, Math.round((rain - 15 + w('rain') * 30) / 5) * 5)),
      };
      const t = weatherTip(plantId, f);
      return { ...f, tip: t?.tip ?? null, condition: t?.condition ?? null };
    });
    const slot = new Date(now);
    slot.setUTCMinutes(0, 0, 0);
    slot.setUTCHours(slot.getUTCHours() - (slot.getUTCHours() % 3));
    weather = { city, days, updatedAt: slot.toISOString(), source: IMD };
  }

  let pests: InsightPests | null = null;
  const entries = pestsFor(plantId);
  if (entries.length) {
    let struggles: InsightPests['struggles'] = null;
    if (city) {
      const counts = new Map<Problem, Set<string>>();
      for (const [p, n] of Object.entries(EARLIER_REPORTS[city]?.[plantId] ?? {})) {
        counts.set(p as Problem, new Set(Array.from({ length: n ?? 0 }, (_, i) => `earlier_${i}`)));
      }
      for (const r of reports) {
        const ago = daysBetween(r.day, today);
        if (r.city !== city || r.plantId !== plantId || ago < 0 || ago >= 7 || NOT_A_STRUGGLE.has(r.problem)) continue;
        counts.set(r.problem, (counts.get(r.problem) ?? new Set()).add(r.growId));
      }
      const top = [...counts.entries()].sort((a, b) => b[1].size - a[1].size)[0];
      const growers = GROWERS[city]?.[plantId] ?? 0;
      if (top && showStruggles(growers, top[1].size)) struggles = { problem: top[0], reporters: top[1].size };
    }
    pests = { entries: [...entries], monthNote: (city && MONTH_NOTES[city]?.[plantId]) || null, struggles };
  }

  const fState = feedingCard(plantId, choice, potted);
  const type = choice ? productTypeFor(choice) : null;
  const feeding: PlantInsights['feeding'] = {
    state: fState,
    choice,
    recipes: recipesFor(plantId, potted),
    partner: fState === 'plan' && type ? SAMPLE_PARTNERS[type] : null,
  };

  return { growId, plantId, city, asOf: now.toISOString(), sample: true, price, weather, pests, feeding };
}

/** The city's daily high and humidity for past days (My insights), from the same normals as the care forecast. */
export function cityWeatherDays(city: string, days: readonly DayKey[]): Array<{ day: DayKey; max: number; humidity: number }> | null {
  const normal = CLIMATE[city];
  if (!normal) return null;
  const [max, , humidity] = normal;
  return days.map((day) => {
    const w = (k: string) => hash(`${city}:${day}:${k}`);
    // A slow swing over the weeks plus a little day-to-day noise, so the lines look like weather, not static.
    const swing = Math.sin(Number(day.slice(8, 10)) / 4.5 + Number(day.slice(5, 7)));
    return { day, max: Math.round(max + swing * 2.5 + (w('max') - 0.5) * 2), humidity: Math.round(humidity - swing * 7 + (w('hum') - 0.5) * 8) };
  });
}

/**
 * The sample sky over a city now: steady for three hours at a time, mostly what the month's normals suggest
 * (December: dry inland, showers on the Tamil Nadu coast). The live feed will come from a weather service at the
 * same city level.
 */
export function sampleSky(city: string, now: Date): { city: string; weather: SkyWeather; updatedAt: string; sample: true; tempC: number } | null {
  const normal = CLIMATE[city];
  if (!normal) return null;
  const rainChance = normal[3] / 100;
  const slot = Math.floor(now.getTime() / (3 * 3_600_000));
  const h = hash(`${city}:sky:${slot}`);
  let weather: SkyWeather;
  if (h < rainChance * 0.5) weather = hash(`${city}:sky:${slot}:k`) < 0.25 ? 'storm' : 'rain';
  else if (h < rainChance) weather = hash(`${city}:sky:${slot}:k`) < 0.5 ? 'drizzle' : 'heavy';
  else if (h < rainChance + 0.25) weather = 'cloudy';
  else if (h < rainChance + 0.3) weather = 'fog';
  else weather = 'clear';
  // The day's curve between the normal low (about 5 am IST) and high (about 2 pm IST).
  const istHour = ((now.getUTCHours() + 5.5) % 24 + 24) % 24;
  const warm = Math.max(0, Math.cos(((istHour - 14) / 24) * 2 * Math.PI));
  const tempC = Math.round((normal[1] + (normal[0] - normal[1]) * warm) * 10) / 10;
  return { city, weather, updatedAt: new Date(slot * 3 * 3_600_000).toISOString(), sample: true, tempC };
}
