/**
 * Predictions (PRD 7.1, 16.6): one-tap daily guesses on followed plants, up to 3 a day, one per plant. The question
 * follows the plant's stage: will it sprout by Day N, will it show first leaves by Day N, then which day it will be
 * ready. Ground truth is the grower's quick stage tap, cross-checked against green coverage (vitality); with no
 * tap, a vitality threshold decides. Points and badges only, never money.
 */
import type { Stage } from '../services/types.ts';
import { getPlant, type PlantId } from './plants.ts';
import { sproutDay } from './checkin.ts';

export type PredictionKind = 'sprout' | 'leaves' | 'harvest';
export const PREDICTION_POINTS = { join: 2, correct: 10 } as const;
/** Harvest-day guesses offer at most this many days. */
export const HARVEST_CHOICES = 5;

/** The day first leaves usually show (the same rule as the stage suggestion at check-in). */
export function leavesDay(plantId: PlantId): number {
  return Math.max(3, Math.round(getPlant(plantId).cycle.max * 0.4));
}

export interface PredictionSpec { kind: PredictionKind; byDay: number; options: string[] }

/** Today's question for a plant on `day` at `stage`; null once nothing is left to guess. */
export function predictionFor(o: { plantId: PlantId; day: number; stage: Stage }): PredictionSpec | null {
  const { min, max } = getPlant(o.plantId).cycle;
  if (o.day >= max) return null;
  if (o.stage === 'sown') return { kind: 'sprout', byDay: Math.max(o.day + 1, sproutDay(o.plantId) + 1), options: ['yes', 'no'] };
  if (o.stage === 'sprouted') return { kind: 'leaves', byDay: Math.max(o.day + 1, leavesDay(o.plantId) + 1), options: ['yes', 'no'] };
  const from = Math.max(o.day + 1, min);
  const days = Array.from({ length: Math.max(0, max - from + 1) }, (_, i) => from + i).slice(0, HARVEST_CHOICES);
  return days.length ? { kind: 'harvest', byDay: days[days.length - 1]!, options: days.map(String) } : null;
}

/** Green coverage stands in for a stage the grower did not tap (PRD 16.6 disputes). */
export const STAGE_VITALITY = { sprouted: 20, first_leaves: 45, ready: 70 } as const;
const RANK: Record<Stage, number> = { sown: 0, sprouted: 1, first_leaves: 2, ready: 3 };

function stageOf(e: { stage: Stage | null; vitality: number | null }): Stage {
  if (e.stage) return e.stage;
  const v = e.vitality ?? 0;
  return v >= STAGE_VITALITY.ready ? 'ready' : v >= STAGE_VITALITY.first_leaves ? 'first_leaves' : v >= STAGE_VITALITY.sprouted ? 'sprouted' : 'sown';
}

/**
 * The answer from the grower's days: 'yes' or 'no' for sprout and leaves, the ready day for harvest, 'none' when it
 * never got ready in its cycle, 'void' when the post was removed. Null while it is still open.
 */
export function resolvePrediction(
  p: { kind: PredictionKind; byDay: number; plantId: PlantId },
  log: ReadonlyArray<{ day: number; stage: Stage | null; vitality: number | null }>,
  o: { currentDay: number; removed?: boolean },
): string | null {
  if (o.removed) return 'void';
  const sorted = [...log].sort((a, b) => a.day - b.day);
  if (p.kind === 'harvest') {
    const ready = sorted.find((e) => RANK[stageOf(e)] >= RANK.ready);
    if (ready) return String(ready.day);
    return o.currentDay > getPlant(p.plantId).cycle.max ? 'none' : null;
  }
  const need: Stage = p.kind === 'sprout' ? 'sprouted' : 'first_leaves';
  const reached = sorted.find((e) => e.day <= p.byDay && RANK[stageOf(e)] >= RANK[need]);
  if (reached) return 'yes';
  return o.currentDay > p.byDay ? 'no' : null;
}

/** +2 for taking part, +10 more when right; a voided guess keeps the 2 (PRD 7.1, 16.6). */
export function predictionPoints(choice: string | null, answer: string | null): number {
  if (!choice || !answer) return 0;
  return PREDICTION_POINTS.join + (choice === answer ? PREDICTION_POINTS.correct : 0);
}

export type PredictCheck = { ok: true } | { ok: false; reason: 'own' | 'follow_first' | 'one_per_plant' | 'daily_cap' | 'closed' };

/** Followed plants only, never your own, one per plant, up to 3 a day, until it closes. */
export function canPredictOn(o: { growerId: string; meId: string; following: boolean; alreadyPicked: boolean; usedToday: number; cap: number; closed: boolean }): PredictCheck {
  if (o.growerId === o.meId) return { ok: false, reason: 'own' };
  if (o.alreadyPicked) return { ok: false, reason: 'one_per_plant' };
  if (o.closed) return { ok: false, reason: 'closed' };
  if (!o.following) return { ok: false, reason: 'follow_first' };
  if (o.usedToday >= o.cap) return { ok: false, reason: 'daily_cap' };
  return { ok: true };
}

/** Accuracy for the watcher profile: guesses that resolved, and how many were right. Voided ones do not count. */
export function predictionAccuracy(results: ReadonlyArray<{ choice: string | null; answer: string | null }>): { made: number; right: number; pct: number | null } {
  const done = results.filter((r) => r.choice && r.answer && r.answer !== 'void');
  const right = done.filter((r) => r.choice === r.answer).length;
  return { made: done.length, right, pct: done.length ? Math.round((right / done.length) * 100) : null };
}
