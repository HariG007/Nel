import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adviceFor, ALL_PROBLEMS, firstStep, growKind, NEL_GUIDE, parseHelpScore, resultsFrom, symptomsFor, waitUntilDay, type Problem, type Symptom } from '../src/domain/doctor.ts';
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
          assert.ok(a.sources.length >= 1 && a.sources.length <= 2, r);
          for (const src of a.sources) assert.ok(src === NEL_GUIDE || (src.url ?? '').startsWith('https://'), `${r} ${src.name}`);
        }
      }
    }
  }
  assert.equal(ALL_PROBLEMS.length, 31);
});

test('the fuzz check tells root hairs from mold, and never fails the crop by itself (PRD 16.5)', () => {
  const step = firstStep('fuzz', 'radish', 4);
  assert.ok('q' in step);
  if (!('q' in step)) return;
  assert.deepEqual(step.q.yes, { result: 'root_hairs' });
  assert.equal(adviceFor('root_hairs').level, 'normal');
  assert.deepEqual(resultsFrom(step.q.no), ['mold', 'mold_watch']);
  assert.equal(adviceFor('mold').offerRestart, true);
  assert.equal(adviceFor('mold').level, 'discard'); // a raw-eaten tray with mold is thrown away (LSU AgCenter)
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
  const text = ALL_PROBLEMS.map((p) => { const a = adviceFor(p); return [a.title, a.likely, ...a.steps, a.prevent, a.discardIf ?? '', a.checkAgain ?? ''].join(' '); }).join(' ');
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

/** Every result one plant can reach, over its whole cycle. */
function reachable(plant: Parameters<typeof symptomsFor>[0]): Set<Problem> {
  const out = new Set<Problem>();
  for (let day = 1; day <= 40; day++) for (const s of symptomsFor(plant, day)) for (const r of resultsFrom(firstStep(s, plant, day))) out.add(r);
  return out;
}

test('each plant only reaches advice that fits how it is grown', () => {
  // Jar sprouts: no soil, tray, light or pest advice; any mold is thrown away.
  const moong = reachable('moong');
  for (const p of ['mold', 'damping_off', 'yellow_wet', 'leggy', 'aphids', 'no_sprout', 'dried_out'] as Problem[]) assert.ok(!moong.has(p), p);
  assert.ok(moong.has('sprout_mold') && moong.has('sour') && moong.has('sprout_slow'));
  assert.deepEqual(resultsFrom(firstStep('fuzz', 'moong', 2)), ['root_hairs', 'sprout_mold']);
  // Onion regrows from a bulb in water: thrips, not aphids (TNAU), and no "was it covered" question.
  const onion = reachable('onion');
  assert.ok(onion.has('thrips') && !onion.has('aphids') && !onion.has('yellow_covered'));
  // A mint cutting roots; it never "sprouts" and never gets seedling damping off.
  const pudina = reachable('pudina');
  assert.ok(pudina.has('roots_soon') && pudina.has('cutting_rot') && !pudina.has('too_early') && !pudina.has('damping_off'));
  assert.ok(symptomsFor('pudina', 3).includes('no_roots') && !symptomsFor('pudina', 3).includes('not_sprouting'));
  // Pot seedlings get damping off; tray microgreens get the root-hair check.
  assert.ok(reachable('coriander').has('damping_off') && !reachable('coriander').has('root_hairs'));
  assert.ok(reachable('radish').has('root_hairs') && !reachable('radish').has('damping_off'));
  // The leaf webber is amaranth's caterpillar (TNAU); other leaves get the general one.
  assert.ok(reachable('keerai').has('caterpillar') && !reachable('palak').has('caterpillar') && reachable('palak').has('leaf_caterpillar'));
  // Only microgreens were kept in the dark.
  for (const p of ['coriander', 'palak', 'keerai', 'pudina'] as const) assert.ok(!reachable(p).has('yellow_covered'), p);
});

test('sprouting windows follow the sources: coriander takes up to 15 days (TNAU), a mint cutting 2 to 4 weeks', () => {
  assert.equal(waitUntilDay('coriander'), 15);
  assert.deepEqual(firstStep('not_sprouting', 'coriander', 12), { result: 'too_early' });
  assert.deepEqual(resultsFrom(firstStep('not_sprouting', 'coriander', 16)), ['no_sprout', 'dried_out']);
  assert.ok(adviceFor('too_early', 'coriander').likely.includes('8 to 15'));
  assert.ok(!adviceFor('too_early', 'mustard').likely.includes('Coriander'));
  assert.deepEqual(firstStep('no_roots', 'pudina', 14), { result: 'roots_soon' });
  assert.deepEqual(resultsFrom(firstStep('no_roots', 'pudina', 22)), ['cutting_rot', 'roots_slow']);
  assert.deepEqual(firstStep('not_sprouting', 'moong', 1), { result: 'too_early' });
  assert.deepEqual(firstStep('not_sprouting', 'moong', 2), { result: 'sprout_slow' });
  assert.equal(growKind('mustard'), 'micro');
});

test('plant wording: microgreens are not told to feed, palak gets its own season line', () => {
  assert.ok(!adviceFor('yellow_light', 'mustard').steps.join(' ').includes('Feeding'));
  assert.ok(adviceFor('yellow_light', 'coriander').steps.join(' ').includes('Feeding'));
  assert.ok(!adviceFor('bolting', 'palak').prevent.includes('TNAU'));
});

test('food safety lines stay in: raw sprouts and mined leaves', () => {
  assert.match(adviceFor('sour').prevent, /cooked, not raw/);
  assert.equal(adviceFor('sprout_mold').level, 'discard');
  assert.match(adviceFor('leaf_miner').steps[0] ?? '', /do not eat/);
});

test('how much it helped: three choices, kept only when it helped, updated on the same report', async () => {
  assert.equal(parseHelpScore('fully'), 'fully');
  assert.equal(parseHelpScore('FULLY'), null);
  assert.equal(parseHelpScore(3), null);
  assert.equal(parseHelpScore(undefined), null);
  const s = createMockService({ latencyMs: 0 });
  const first = await s.reportProblem('g_1', { symptom: 'yellow', problem: 'yellow_wet', helped: true }, 'k1');
  assert.ok(first.ok);
  const scored = await s.reportProblem('g_1', { symptom: 'yellow', problem: 'yellow_wet', helped: true, score: 'somewhat' }, 'k1');
  assert.ok(scored.ok && scored.data.id === 'k1');
  // A stray value is dropped, not an error; a score with "not helped" is ignored.
  const junk = await s.reportProblem('g_1', { symptom: 'yellow', problem: 'yellow_wet', helped: false, score: 'fully' }, 'k2');
  assert.ok(junk.ok);
  const bad = await s.reportProblem('g_1', { symptom: 'yellow', problem: 'yellow_wet', helped: true, score: 'lots' as never }, 'k3');
  assert.ok(bad.ok);
});
