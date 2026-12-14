import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adviceFor, ALL_PROBLEMS, firstStep, resultsFrom, symptomsFor, type Symptom } from '../src/domain/doctor.ts';
import { LAUNCH_PLANT_IDS } from '../src/domain/plants.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('symptoms fit the plant and its day (PRD 4.2)', () => {
  assert.deepEqual(symptomsFor('moong', 2), ['smell', 'not_sprouting', 'fuzz']);
  assert.ok(symptomsFor('onion', 3).includes('slimy'));
  assert.ok(symptomsFor('mustard', 2).includes('not_sprouting'));
  assert.ok(!symptomsFor('mustard', 9).includes('not_sprouting')); // past the sprouting days
  assert.ok(symptomsFor('sunflower', 5).includes('hulls'));
  assert.ok(!symptomsFor('mustard', 5).includes('bugs')); // short trays: mold, light and water problems
  assert.ok(symptomsFor('keerai', 12).includes('stem'));
  assert.ok(symptomsFor('palak', 12).includes('lines'));
  assert.ok(symptomsFor('coriander', 20).includes('flowering'));
  for (const p of ['yellow', 'leggy', 'fuzz', 'wilting'] as Symptom[]) assert.ok(symptomsFor('coriander', 10).includes(p)); // the PRD's five areas
});

test('every symptom of every launch plant ends in advice, with steps and a source', () => {
  for (const plant of LAUNCH_PLANT_IDS) {
    for (const day of [1, 3, 8, 20]) {
      for (const s of symptomsFor(plant, day)) {
        for (const r of resultsFrom(firstStep(s, plant, day))) {
          const a = adviceFor(r);
          assert.ok(a.title && a.likely && a.steps.length > 0 && a.prevent, `${plant} ${s} ${r}`);
          assert.ok(a.source.name, r);
        }
      }
    }
  }
  assert.equal(ALL_PROBLEMS.length, 22);
});

test('the fuzz check tells root hairs from mold, and never fails the crop by itself (PRD 16.5)', () => {
  const step = firstStep('fuzz', 'radish', 4);
  assert.ok('q' in step);
  if (!('q' in step)) return;
  assert.deepEqual(step.q.yes, { result: 'root_hairs' });
  assert.equal(adviceFor('root_hairs').level, 'normal');
  assert.deepEqual(resultsFrom(step.q.no), ['mold', 'mold_watch']);
  assert.equal(adviceFor('mold').offerRestart, true);
});

test('food safety: sour sprouts are always thrown away', () => {
  assert.deepEqual(firstStep('smell', 'moong', 2), { result: 'sour' });
  const a = adviceFor('sour');
  assert.equal(a.level, 'discard');
  assert.ok(a.discardIf);
});

test('not sprouting: too early, dried out, or a bad batch', () => {
  assert.deepEqual(firstStep('not_sprouting', 'mustard', 2), { result: 'too_early' });
  assert.deepEqual(resultsFrom(firstStep('not_sprouting', 'mustard', 5)), ['no_sprout', 'dried_out']);
});

test('no chemical sprays in any advice for home greens', () => {
  const text = ALL_PROBLEMS.map((p) => { const a = adviceFor(p); return [a.likely, ...a.steps, a.prevent, a.discardIf ?? ''].join(' '); }).join(' ');
  assert.ok(!/malathion|imidacloprid|quinalphos|dimethoate|carbaryl|chlorpyri/i.test(text));
});

test('doctor reports are kept once per key and can say whether it helped', async () => {
  const s = createMockService({ latencyMs: 0 });
  const a = await s.reportProblem('g_1', { symptom: 'fuzz', problem: 'mold', helped: null }, 'r1');
  assert.ok(a.ok && a.data.id === 'r1');
  const b = await s.reportProblem('g_1', { symptom: 'fuzz', problem: 'mold', helped: true }, 'r1');
  assert.ok(b.ok && b.data.id === 'r1');
  const missing = await s.reportProblem('nope', { symptom: 'fuzz', problem: 'mold', helped: null }, 'r2');
  assert.ok(!missing.ok && missing.error.kind === 'not_found');
});
