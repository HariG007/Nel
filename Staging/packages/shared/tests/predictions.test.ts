import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canPredictOn, HARVEST_CHOICES, leavesDay, predictionAccuracy, predictionFor, predictionPoints, PREDICTION_POINTS, resolvePrediction, STAGE_VITALITY,
} from '../src/domain/predictions.ts';
import { sproutDay } from '../src/domain/checkin.ts';
import { getPlant } from '../src/domain/plants.ts';

test('the question follows the stage: sprout, then first leaves, then which day it is ready', () => {
  const sown = predictionFor({ plantId: 'mustard', day: 1, stage: 'sown' });
  assert.deepEqual(sown, { kind: 'sprout', byDay: Math.max(2, sproutDay('mustard') + 1), options: ['yes', 'no'] });
  const sprouted = predictionFor({ plantId: 'mustard', day: 3, stage: 'sprouted' });
  assert.equal(sprouted?.kind, 'leaves');
  assert.equal(sprouted?.byDay, Math.max(4, leavesDay('mustard') + 1));
  const leaves = predictionFor({ plantId: 'coriander', day: 11, stage: 'first_leaves' });
  const { min, max } = getPlant('coriander').cycle;
  assert.equal(leaves?.kind, 'harvest');
  assert.equal(leaves?.options[0], String(Math.max(12, min)));
  assert.ok((leaves?.options.length ?? 0) <= HARVEST_CHOICES);
  assert.ok(Number(leaves?.options.at(-1)) <= max);
  // Always about a day still to come, and nothing left to guess at the end of the cycle.
  assert.ok(predictionFor({ plantId: 'mustard', day: 5, stage: 'sown' })!.byDay > 5);
  assert.equal(predictionFor({ plantId: 'mustard', day: getPlant('mustard').cycle.max, stage: 'ready' }), null);
});

test('resolving: the grower’s stage tap first, then green coverage; early yes, late no', () => {
  const p = { kind: 'sprout' as const, byDay: 4, plantId: 'mustard' as const };
  assert.equal(resolvePrediction(p, [{ day: 2, stage: 'sown', vitality: 5 }], { currentDay: 3 }), null);
  assert.equal(resolvePrediction(p, [{ day: 3, stage: 'sprouted', vitality: 5 }], { currentDay: 3 }), 'yes');
  assert.equal(resolvePrediction(p, [{ day: 3, stage: null, vitality: STAGE_VITALITY.sprouted }], { currentDay: 3 }), 'yes');
  assert.equal(resolvePrediction(p, [{ day: 5, stage: 'sprouted', vitality: 40 }], { currentDay: 5 }), 'no');
  assert.equal(resolvePrediction(p, [], { currentDay: 4, removed: true }), 'void');
  const h = { kind: 'harvest' as const, byDay: 8, plantId: 'mustard' as const };
  assert.equal(resolvePrediction(h, [{ day: 6, stage: 'first_leaves', vitality: 60 }, { day: 7, stage: 'ready', vitality: 80 }], { currentDay: 7 }), '7');
  assert.equal(resolvePrediction(h, [{ day: 7, stage: null, vitality: STAGE_VITALITY.ready }], { currentDay: 7 }), '7');
  assert.equal(resolvePrediction(h, [{ day: 6, stage: 'first_leaves', vitality: 50 }], { currentDay: getPlant('mustard').cycle.max + 1 }), 'none');
});

test('points: 2 for taking part, 12 when right; a voided guess keeps the 2', () => {
  assert.equal(predictionPoints('yes', 'yes'), PREDICTION_POINTS.join + PREDICTION_POINTS.correct);
  assert.equal(predictionPoints('yes', 'no'), 2);
  assert.equal(predictionPoints('6', 'void'), 2);
  assert.equal(predictionPoints(null, 'yes'), 0);
  assert.equal(predictionPoints('yes', null), 0);
});

test('who can guess: followed plants, not your own, once a plant, 3 a day, while open', () => {
  const o = { growerId: 'u_meena', meId: 'u_me', following: true, alreadyPicked: false, usedToday: 0, cap: 3, closed: false };
  assert.deepEqual(canPredictOn(o), { ok: true });
  assert.deepEqual(canPredictOn({ ...o, growerId: 'u_me' }), { ok: false, reason: 'own' });
  assert.deepEqual(canPredictOn({ ...o, following: false }), { ok: false, reason: 'follow_first' });
  assert.deepEqual(canPredictOn({ ...o, alreadyPicked: true }), { ok: false, reason: 'one_per_plant' });
  assert.deepEqual(canPredictOn({ ...o, usedToday: 3 }), { ok: false, reason: 'daily_cap' });
  assert.deepEqual(canPredictOn({ ...o, closed: true }), { ok: false, reason: 'closed' });
});

test('accuracy: resolved guesses only, voided ones left out', () => {
  assert.deepEqual(predictionAccuracy([]), { made: 0, right: 0, pct: null });
  assert.deepEqual(predictionAccuracy([{ choice: 'yes', answer: 'yes' }, { choice: '6', answer: '7' }, { choice: 'no', answer: 'void' }, { choice: 'yes', answer: null }]), { made: 2, right: 1, pct: 50 });
});

test('service: today’s guesses stay open until IST midnight, whatever the date', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  let now = new Date('2027-01-05T15:00:00.000Z'); // 8:30 pm IST
  const s = createMockService({ latencyMs: 0, now: () => now });
  const ok = await s.predict('pr_f_1', 'yes', 'k1');
  assert.ok(ok.ok, 'open in the evening');
  now = new Date('2027-01-05T18:45:00.000Z'); // 12:15 am IST the next day
  const late = await s.predict('pr_f_2', 'yes', 'k2');
  assert.equal(!late.ok && late.error.code, 'closed');
});
