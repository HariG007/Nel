/**
 * Update and maintenance (PRD 21.2, 16.11; S54). The console sets a minimum and a latest version and can switch a
 * maintenance window on. Below the minimum the app asks for an update and stops; behind the latest it nudges once per
 * version; during maintenance it keeps working from what it has and queues snaps like offline. Pure.
 */

export interface AppStatus {
  minVersion: string;
  latestVersion: string;
  maintenance: { on: boolean; until: string | null };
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
