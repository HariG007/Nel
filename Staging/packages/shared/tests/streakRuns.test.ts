import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysToBeatBest, keepRun, nowVsBest, podiumRuns, RUNS_KEPT, type StreakRun } from '../src/domain/streak.ts';

test('days to beat the best streak', () => {
  assert.equal(daysToBeatBest(4, 6), 3);
  assert.equal(daysToBeatBest(5, 6), 2);
  assert.equal(daysToBeatBest(6, 6), 0);
  assert.equal(daysToBeatBest(9, 9), 0);
  assert.equal(daysToBeatBest(0, 6), 7);
  assert.equal(daysToBeatBest(0, 0), 1);
});

test('an ended run is kept newest first, ending the day before the miss', () => {
  const runs = keepRun([{ days: 3, endedOn: '2026-10-20' }], 6, '2026-11-29');
  assert.deepEqual(runs, [{ days: 6, endedOn: '2026-11-28' }, { days: 3, endedOn: '2026-10-20' }]);
});

test('runs of no days are not kept, and only the newest few stay', () => {
  assert.deepEqual(keepRun([], 0, '2026-11-29'), []);
  assert.deepEqual(keepRun([], 2.5, '2026-11-29'), []);
  let runs: StreakRun[] = [];
  for (let i = 1; i <= RUNS_KEPT + 4; i++) runs = keepRun(runs, i, `2026-0${1 + (i % 8)}-1${i % 9}`);
  assert.equal(runs.length, RUNS_KEPT);
  assert.equal(runs[0]!.days, RUNS_KEPT + 4);
});

test('the podium holds the three longest runs, the current one marked', () => {
  const p = podiumRuns(4, [{ days: 6, endedOn: '2026-11-28' }, { days: 3, endedOn: '2026-10-20' }, { days: 2, endedOn: '2026-09-01' }]);
  assert.deepEqual(p.map((r) => [r.place, r.days, r.now]), [[1, 6, false], [2, 4, true], [3, 3, false]]);
  assert.equal(p[1]!.endedOn, null);
});

test('on a tie the current run goes higher, then the newer run', () => {
  const p = podiumRuns(5, [{ days: 5, endedOn: '2026-10-01' }, { days: 5, endedOn: '2026-11-01' }]);
  assert.deepEqual(p.map((r) => [r.days, r.now, r.endedOn]), [[5, true, null], [5, false, '2026-11-01'], [5, false, '2026-10-01']]);
});

test('the podium leaves out a streak of 0 and empty runs, and may be short', () => {
  assert.deepEqual(podiumRuns(0, []), []);
  assert.deepEqual(podiumRuns(0, [{ days: 0, endedOn: '2026-11-01' }]).length, 0);
  const one = podiumRuns(1, []);
  assert.deepEqual(one, [{ place: 1, days: 1, now: true, endedOn: null }]);
  const past = podiumRuns(0, [{ days: 3, endedOn: '2026-11-01' }]);
  assert.deepEqual(past.map((r) => [r.place, r.now]), [[1, false]]);
});

test('service: the sample grower has past runs, and a streak that ends is kept for the podium', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const s = createMockService({ latencyMs: 0 });
  const before = await s.getStreakInfo();
  assert.ok(before.ok);
  if (!before.ok) return;
  assert.equal(before.data.streak.current, 4);
  assert.deepEqual(before.data.runs.map((r) => r.days), [6, 3, 2]);
  assert.deepEqual(podiumRuns(before.data.streak.current, before.data.runs).map((r) => [r.place, r.days, r.now]), [[1, 6, false], [2, 4, true], [3, 3, false]]);
  assert.match(before.data.nextFreezeOn, /^\d{4}-\d{2}-01$/);

  s.devStreakStory('broken');
  const garden = await s.getGarden();
  assert.ok(garden.ok);
  if (!garden.ok) return;
  const growId = garden.data.find((g) => g.status === 'snap_today' || g.status === 'at_risk')!.id;
  const cap = await s.getCaptureContext();
  assert.ok(cap.ok);
  if (!cap.ok) return;
  const r = await s.checkIn(growId, { session: cap.data.session, capturedAt: new Date().toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass' }, 'run-1');
  assert.ok(r.ok && (r.data.kind === 'pass' || r.data.kind === 'soft_pass'));
  const after = await s.getStreakInfo();
  assert.ok(after.ok);
  if (!after.ok) return;
  assert.equal(after.data.streak.current, 1);
  assert.equal(after.data.runs.length, 4, 'the run that ended is kept');
  assert.ok(after.data.runs[0]!.days >= 5);
  const p = podiumRuns(after.data.streak.current, after.data.runs);
  assert.equal(p[0]!.now, false, 'the ended run outranks the new one');
});

test('now vs best: behind the best, Now short on the left, Best tall on the right, days to beat', () => {
  const p = nowVsBest(4, 6, [{ days: 6, endedOn: '2026-11-28' }, { days: 3, endedOn: '2026-10-20' }]);
  assert.deepEqual([p.left.kind, p.left.place, p.left.days], ['now', 2, 4]);
  assert.deepEqual([p.right?.kind, p.right?.place, p.right?.days, p.right?.endedOn], ['best', 1, 6, '2026-11-28']);
  assert.equal(p.record, false);
  assert.equal(p.toBeat, 3);
});

test('now vs best: a record puts Now on the tall block and the best before it beside', () => {
  const p = nowVsBest(7, 7, [{ days: 6, endedOn: '2026-11-28' }]);
  assert.deepEqual([p.left.kind, p.left.place, p.left.days], ['now', 1, 7]);
  assert.deepEqual([p.right?.kind, p.right?.place, p.right?.days], ['before', 2, 6]);
  assert.equal(p.record, true);
  assert.equal(p.toBeat, 0);
  // A tie with the old best is a record too (it is matched, and tomorrow beats it).
  assert.equal(nowVsBest(6, 6, [{ days: 6, endedOn: '2026-11-28' }]).record, true);
  // First streak ever: Now alone.
  const first = nowVsBest(3, 3, []);
  assert.equal(first.right, null);
  assert.equal(first.record, true);
});

test('now vs best: no streak, an all-time best older than the runs kept, and bad numbers', () => {
  const broke = nowVsBest(0, 9, [{ days: 5, endedOn: '2026-12-01' }]);
  assert.deepEqual([broke.left.days, broke.left.place, broke.right?.days, broke.right?.endedOn], [0, 2, 9, null]);
  assert.equal(broke.toBeat, 10);
  const fresh = nowVsBest(0, 0, []);
  assert.deepEqual([fresh.left.days, fresh.right, fresh.record, fresh.toBeat], [0, null, false, 1]);
  const bad = nowVsBest(NaN, -3, [{ days: NaN, endedOn: '2026-12-01' }, { days: -1, endedOn: '2026-12-02' }]);
  assert.deepEqual([bad.left.days, bad.right, bad.toBeat], [0, null, 1]);
});
