/**
 * Harvest reveal (PRD 7.2, S18) and its Learning reveal when the crop failed. Followers get it once, when the plant
 * ends. (Guessing was removed from the product on 23 Dec 2026.)
 */

export type RevealOutcome = 'harvested' | 'failed';

/** Reveals stay in Watch this long after the plant ends. */
export const REVEAL_DAYS = 7;

/** Who gets the reveal: followers, never the grower, never someone blocked either way. */
export function revealFor(o: { meId: string; growerId: string; following: boolean; blocked: boolean }): boolean {
  if (o.blocked || o.meId === o.growerId) return false;
  return o.following;
}

/** Still in Watch: within REVEAL_DAYS of the end, counted in IST days. */
export function revealOpen(daysSinceEnd: number): boolean {
  return daysSinceEnd >= 0 && daysSinceEnd < REVEAL_DAYS;
}
