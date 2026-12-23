import { test } from 'node:test';
import assert from 'node:assert/strict';
import { counted, harvestIn, plantRun, recentSnaps, weekAround } from '../src/domain/hub.ts';

// The plant page redesign: the hero's numbers, the week strip and the snap thumbnails.

const d = (day: number, date: string, outcome: string, photoUrl: string | null = null) => ({ day, date, outcome, photoUrl });

test('the run counts back from today, or from yesterday while today is open', () => {
  const days = [d(1, '2026-12-18', 'pass'), d(2, '2026-12-19', 'missed'), d(3, '2026-12-20', 'pass'), d(4, '2026-12-21', 'frozen'), d(5, '2026-12-22', 'soft_pass'), d(6, '2026-12-23', 'today'), d(7, '2026-12-24', 'upcoming')];
  assert.equal(plantRun(days, '2026-12-23'), 2, 'today open: soft pass, frozen carries, pass, then missed stops');
  days[5] = d(6, '2026-12-23', 'pass');
  assert.equal(plantRun(days, '2026-12-23'), 3);
  assert.equal(plantRun([], '2026-12-23'), 0);
  assert.equal(plantRun([d(1, '2026-12-23', 'review')], '2026-12-23'), 0, 'a snap in review does not count yet');
  assert.ok(counted('soft_pass') && !counted('review') && !counted('queued'));
});

test('harvest countdown stops at 0 and respects ready', () => {
  assert.equal(harvestIn(6, 7, false), 1);
  assert.equal(harvestIn(9, 7, false), 0);
  assert.equal(harvestIn(3, 7, true), 0);
});

test('the week keeps today in the middle where it can, and never invents days', () => {
  const days = Array.from({ length: 10 }, (_, i) => d(i + 1, `2026-12-${String(14 + i).padStart(2, '0')}`, i < 5 ? 'pass' : 'upcoming'));
  const w = weekAround(days, '2026-12-19');
  assert.deepEqual(w.map((x) => x.day), [3, 4, 5, 6, 7, 8, 9]);
  assert.equal(w.find((x) => x.isToday)!.day, 6);
  assert.deepEqual(weekAround(days, '2026-12-14').map((x) => x.day), [1, 2, 3, 4, 5, 6, 7], 'day 1: the first seven');
  assert.deepEqual(weekAround(days, '2026-12-23').map((x) => x.day), [4, 5, 6, 7, 8, 9, 10], 'the last day: the last seven');
  assert.equal(weekAround(days.slice(0, 3), '2026-12-15').length, 3, 'a new plant shows only its days');
  assert.equal(weekAround(days, '2027-01-10').filter((x) => x.isToday).length, 0, 'after the cycle nothing is today');
});

test('recent snaps: counted only, newest first, capped', () => {
  const days = [d(1, '2026-12-18', 'pass', 'a'), d(2, '2026-12-19', 'missed'), d(3, '2026-12-20', 'soft_pass', 'c'), d(4, '2026-12-21', 'review', 'd')];
  assert.deepEqual(recentSnaps(days).map((x) => x.day), [3, 1]);
  assert.equal(recentSnaps(days, 1).length, 1);
});

test('crop weeks: Monday first, one row per calendar week, blanks outside the crop', async () => {
  const { cropWeeks, doneRuns } = await import('../src/domain/hub.ts');
  // 18 Dec 2026 is a Friday; a 9-day crop runs to Saturday 26 Dec.
  const days = Array.from({ length: 9 }, (_, i) => d(i + 1, `2026-12-${String(18 + i)}`, i < 3 ? 'pass' : i === 3 ? 'missed' : i < 6 ? 'pass' : 'upcoming'));
  const w = cropWeeks(days);
  assert.equal(w.length, 2);
  assert.deepEqual(w[0]!.map((x) => x?.day ?? null), [null, null, null, null, 1, 2, 3], 'Fri, Sat, Sun of the first week');
  assert.deepEqual(w[1]!.map((x) => x?.day ?? null), [4, 5, 6, 7, 8, 9, null]);
  assert.deepEqual(doneRuns(w[0]!), [[4, 6]]);
  assert.deepEqual(doneRuns(w[1]!), [[1, 2]], 'a missed Monday breaks the band');
  assert.deepEqual(cropWeeks([]), []);
  // A crop across the new year.
  const ny = cropWeeks([d(1, '2026-12-31', 'pass'), d(2, '2027-01-01', 'upcoming')]);
  assert.equal(ny.length, 1);
  assert.deepEqual(ny[0]!.map((x) => x?.day ?? null), [null, null, null, 1, 2, null, null]);
});
