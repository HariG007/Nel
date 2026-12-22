import { cityName, type DistanceBand, type MessageKey } from '@nel/shared';
import { usePrefs } from '../state/prefs';

/** Watchers only ever see a city and, for growers in their own city, one of these bands (PRD 6.1, 15.7). */
export const DISTANCE_BAND: Record<DistanceBand, MessageKey> = {
  under_1km: 'band.under_1km',
  '1_to_5km': 'band.1_to_5km',
  over_5km: 'band.over_5km',
};

/** "Bengaluru · 1 to 5 km" in your city, the city alone elsewhere, never anything finer. */
export function placeLabel(t: (key: MessageKey) => string, city: string, band: DistanceBand | null): string {
  const name = city ? cityName(city, usePrefs.getState().locale) : city;
  return band ? `${name} · ${t(DISTANCE_BAND[band])}` : name;
}

/** A city shown in the app language (names stay English as identifiers). */
export function cityLabel(city: string | null | undefined): string {
  return city ? cityName(city, usePrefs.getState().locale) : '';
}
