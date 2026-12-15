/**
 * Harvest reveal (PRD 7.2, S18) and its Learning reveal when the crop failed. Followers and anyone who guessed on
 * the plant get it once, when the plant ends.
 */
import { PREDICTION_POINTS, predictionPoints } from './predictions.ts';

export type RevealOutcome = 'harvested' | 'failed';

/** Reveals stay in Watch this long after the plant ends. */
export const REVEAL_DAYS = 7;

export interface RevealGuess { choice: string; answer: string }

/**
 * The watcher's prediction score on this plant: every guess counts +2 for taking part, +10 more when right. On a
 * failed crop the open guesses are void: predictors keep the 2 and lose nothing (PRD 7.2, 16.6).
 */
export function revealScore(guesses: readonly RevealGuess[]): { made: number; right: number; points: number } {
  let right = 0;
  let points = 0;
  for (const g of guesses) {
    const correct = g.answer !== 'void' && g.answer !== 'none' && g.choice === g.answer;
    if (correct) right += 1;
    points += g.answer === 'void' ? PREDICTION_POINTS.join : predictionPoints(g.choice, g.answer);
  }
  return { made: guesses.length, right, points };
}

/** What a guess on a failed crop resolves to when the stage it asked about never came. */
export function failedAnswer(answer: string | null): string {
  return answer ?? 'void';
}

/** Who gets the reveal: followers and anyone who guessed, never the grower, never someone blocked either way. */
export function revealFor(o: { meId: string; growerId: string; following: boolean; guessed: boolean; blocked: boolean }): boolean {
  if (o.blocked || o.meId === o.growerId) return false;
  return o.following || o.guessed;
}

/** Still in Watch: within REVEAL_DAYS of the end, counted in IST days. */
export function revealOpen(daysSinceEnd: number): boolean {
  return daysSinceEnd >= 0 && daysSinceEnd < REVEAL_DAYS;
}
