/**
 * Care nudges on My Garden (founder, 2 Jan 2027; UX review idea 2).
 *
 * Weather: one subtle banner with a ×, and only when the weather asks for something (heavy rain, a storm, heat of
 * HEAT_C or more). Drizzle, rain, cloud and fog say nothing: "if it's not needed, don't show it". Closing hides that
 * kind for the rest of the IST day.
 *
 * "Is this normal?": white fuzz on the roots on Days 2 to 4 is root hairs, and new growers often take it for mould.
 * One quiet line on that plant's card in that window only; tapping opens the answer, × hides it for that plant for good.
 */
import type { SkyNow } from './sky.ts';

export const HEAT_C = 36;
export const WEATHER_ALERTS = ['storm', 'heavy', 'heat'] as const;
export type WeatherAlert = (typeof WEATHER_ALERTS)[number];

/** The banner the sky asks for, if any: a storm first, then heavy rain, then heat. */
export function weatherAlert(sky: Pick<SkyNow, 'weather'> & { tempC?: number | null } | null | undefined): WeatherAlert | null {
  if (!sky) return null;
  if (sky.weather === 'storm') return 'storm';
  if (sky.weather === 'heavy') return 'heavy';
  const t = sky.tempC;
  if (typeof t === 'number' && Number.isFinite(t) && t >= HEAT_C && t < 60) return 'heat';
  return null;
}

/** The key a closed banner is saved under: that kind, that IST day. */
export const alertKey = (kind: WeatherAlert, day: string): string => `${day}:${kind}`;

/** Closed banners to keep: today's only (older days never show again anyway), at most a few. */
export function keepAlertKeys(keys: readonly unknown[], today: string): string[] {
  const out: string[] = [];
  for (const k of keys) if (typeof k === 'string' && k.startsWith(`${today}:`) && !out.includes(k)) out.push(k);
  return out.slice(-WEATHER_ALERTS.length);
}

/** The banner to show now, after the ones closed today. */
export function shownAlert(kind: WeatherAlert | null, today: string, closed: readonly string[]): WeatherAlert | null {
  return kind && !closed.includes(alertKey(kind, today)) ? kind : null;
}

/** Days of a cycle when root hairs show and are most often mistaken for mould. */
export const ROOT_HAIR_DAYS = { from: 2, to: 4 } as const;

/** True when a plant's card carries the "Is this normal?" line. */
export function rootHairNoteDue(g: { id: string; day: number; status: string }, hidden: readonly string[]): boolean {
  if (g.status === 'harvested' || g.status === 'failed') return false;
  if (!Number.isFinite(g.day) || g.day < ROOT_HAIR_DAYS.from || g.day > ROOT_HAIR_DAYS.to) return false;
  return !hidden.includes(g.id);
}

/** Plants whose line was closed: kept for plants still in the garden, at most 50. */
export function keepHiddenNotes(ids: readonly unknown[], growing: readonly string[]): string[] {
  const live = new Set(growing);
  const out: string[] = [];
  for (const id of ids) if (typeof id === 'string' && live.has(id) && !out.includes(id)) out.push(id);
  return out.slice(-50);
}
