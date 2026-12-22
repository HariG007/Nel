/**
 * Turning a location into the only thing anyone else ever sees: a city hub label (PRD 13.2, 14.8, 15.7).
 * Runs on the phone. Coordinates never leave it in Phases 1 to 5; Phase 6 adds the 200 m anchor cell for
 * check-in matching, stored on the server and never shown.
 */

export interface Hub { city: string; state: 'Karnataka' | 'Tamil Nadu'; lat: number; lng: number }

/** Pilot hubs (PRD 25.1): Bengaluru and Tamil Nadu first. */
export const HUBS: readonly Hub[] = [
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394 },
  { city: 'Mangaluru', state: 'Karnataka', lat: 12.9141, lng: 74.856 },
  { city: 'Hubballi', state: 'Karnataka', lat: 15.3647, lng: 75.124 },
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  { city: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198 },
  { city: 'Tiruchirappalli', state: 'Tamil Nadu', lat: 10.7905, lng: 78.7047 },
  { city: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lng: 78.146 },
  { city: 'Tirunelveli', state: 'Tamil Nadu', lat: 8.7139, lng: 77.7567 },
];

/** Quick picks on the area screen. */
export const PILOT_CITIES = ['Bengaluru', 'Chennai', 'Coimbatore', 'Mysuru', 'Madurai'] as const;

/** Within this distance of a hub centre, people get that hub's label (city boundary rule, PRD 16.2). */
export const HUB_RADIUS_KM = 60;

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type AreaLabel =
  | { kind: 'hub'; city: string; state: Hub['state'] }
  | { kind: 'state'; city: string; state: Hub['state'] } // inside the state but far from every hub: the state name is the label
  | { kind: 'outside' };

/** Nearest hub within HUB_RADIUS_KM, else the state (rough bounds), else outside the pilot. */
export function areaForCoords(lat: number, lng: number): AreaLabel | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  let best: Hub | null = null;
  let bestKm = Infinity;
  for (const h of HUBS) {
    const d = distanceKm({ lat, lng }, h);
    if (d < bestKm) { bestKm = d; best = h; }
  }
  if (best && bestKm <= HUB_RADIUS_KM) return { kind: 'hub', city: best.city, state: best.state };
  if (lat >= 11.5 && lat <= 18.5 && lng >= 74 && lng <= 78.6) return { kind: 'state', city: 'Karnataka', state: 'Karnataka' };
  if (lat >= 8 && lat <= 13.6 && lng >= 76.2 && lng <= 80.4) return { kind: 'state', city: 'Tamil Nadu', state: 'Tamil Nadu' };
  return { kind: 'outside' };
}

export function isPilotCity(city: string): boolean {
  return HUBS.some((h) => h.city === city);
}

/** The state of a pilot hub city (season notes, state boards); null for anywhere else or no area. */
export function hubState(city: string | null | undefined): Hub['state'] | null {
  return city ? HUBS.find((h) => h.city === city)?.state ?? null : null;
}

/** Hub names as people write them in Tamil and Kannada (PRD 14.4). The English name stays the key everywhere. */
const HUB_NAMES: Readonly<Record<string, readonly [ta: string, kn: string]>> = {
  Bengaluru: ['பெங்களூரு', 'ಬೆಂಗಳೂರು'],
  Mysuru: ['மைசூரு', 'ಮೈಸೂರು'],
  Mangaluru: ['மங்களூரு', 'ಮಂಗಳೂರು'],
  Hubballi: ['ஹுப்பள்ளி', 'ಹುಬ್ಬಳ್ಳಿ'],
  Chennai: ['சென்னை', 'ಚೆನ್ನೈ'],
  Coimbatore: ['கோயம்புத்தூர்', 'ಕೊಯಮತ್ತೂರು'],
  Madurai: ['மதுரை', 'ಮಧುರೈ'],
  Tiruchirappalli: ['திருச்சிராப்பள்ளி', 'ತಿರುಚಿರಾಪಳ್ಳಿ'],
  Salem: ['சேலம்', 'ಸೇಲಂ'],
  Tirunelveli: ['திருநெல்வேலி', 'ತಿರುನೆಲ್ವೇಲಿ'],
};

/** A city's name for display in the app language; unknown cities stay as written. */
export function cityName(city: string, locale: 'en' | 'ta' | 'kn'): string {
  const n = HUB_NAMES[city];
  return n && locale !== 'en' ? n[locale === 'ta' ? 0 : 1] : city;
}
