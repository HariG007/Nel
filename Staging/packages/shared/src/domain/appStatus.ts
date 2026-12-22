/**
 * Update and maintenance (PRD 21.2, 16.11; S54). The console sets a minimum and a latest version and can switch a
 * maintenance window on, and declare a regional weather pause. Below the minimum the app asks for an update and stops; behind the latest it nudges once per
 * version; during maintenance it keeps working from what it has and queues snaps like offline. Pure.
 */

import { dayRange, type DayKey } from './time.ts';

export interface AppStatus {
  minVersion: string;
  latestVersion: string;
  maintenance: { on: boolean; until: string | null };
  /** Regional weather pauses the console declared (PRD 16.5). Optional: older payloads have none. */
  weatherPauses?: WeatherPause[];
}

/**
 * A heat wave, cyclone or flood: the console protects streaks in the named cities for a span of IST days, and the
 * Garden and digest say so. Snaps still count on those days; missing one costs nothing.
 */
export interface WeatherPause {
  id: string;
  cities: string[];
  from: DayKey;
  to: DayKey;
  reason: 'heat' | 'rain' | 'cyclone' | 'flood';
}

/** The pause covering this city today, if any. Browse-only accounts (no city) are never paused. */
export function activeWeatherPause(status: AppStatus | null | undefined, city: string | null, today: DayKey): WeatherPause | null {
  if (!status?.weatherPauses || !city) return null;
  return status.weatherPauses.find((p) => p.cities.includes(city) && p.from <= today && today <= p.to) ?? null;
}

/** Days protected for this city by any pause (for the streak engine). */
export function weatherPauseDays(pauses: readonly WeatherPause[] | undefined, city: string | null): DayKey[] {
  if (!pauses || !city) return [];
  return pauses.filter((p) => p.cities.includes(city) && p.from <= p.to).flatMap((p) => dayRange(p.from, p.to));
}

/** Compares dotted versions number by number ("0.10.0" is after "0.9.3"); anything unreadable counts as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export type UpdateGate = 'ok' | 'soft' | 'force';

/** Force below the minimum, nudge behind the latest, otherwise nothing. No status (offline): never block. */
export function updateGate(current: string, status: AppStatus | null | undefined): UpdateGate {
  if (!status) return 'ok';
  if (compareVersions(current, status.minVersion) < 0) return 'force';
  if (compareVersions(current, status.latestVersion) < 0) return 'soft';
  return 'ok';
}

/** The update nudge shows once per new version: closing it hides it until a newer one arrives. */
export function showUpdateNudge(gate: UpdateGate, latest: string, dismissed: string | null): boolean {
  return gate === 'soft' && (!dismissed || compareVersions(latest, dismissed) > 0);
}
