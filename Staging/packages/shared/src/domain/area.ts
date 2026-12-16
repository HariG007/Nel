/**
 * Coarse area for watchers (PRD 6.1, 15.7): a city label and, only for growers in your own city, one distance band.
 * Never an exact place or distance. The server works the band out from coarse area cells; it reaches the app
 * already banded.
 */

export const DISTANCE_BANDS = ['under_1km', '1_to_5km', 'over_5km'] as const;
export type DistanceBand = (typeof DISTANCE_BANDS)[number];

/** Nearest first; growers in another city have no band and come after. */
export function bandRank(band: DistanceBand | null): number {
  return band === null ? DISTANCE_BANDS.length : DISTANCE_BANDS.indexOf(band);
}

/**
 * The band for a distance between two coarse cells in the same city, in km; null when the cities differ or the
 * distance is unknown (the city label alone is shown).
 */
export function bandFor(km: number | null, sameCity: boolean): DistanceBand | null {
  if (!sameCity || km === null || !Number.isFinite(km) || km < 0) return null;
  if (km < 1) return 'under_1km';
  if (km <= 5) return '1_to_5km';
  return 'over_5km';
}
