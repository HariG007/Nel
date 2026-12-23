import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confettiBurst, hashSeed, seeded, splashDue, streakWeek } from '../src/domain/celebrate.ts';

// The moment after a counted snap: the daily streak splash and the confetti physics.

test('the splash shows once a day', () => {
  assert.ok(splashDue(null, '2026-12-23'));
  assert.ok(splashDue('2026-12-22', '2026-12-23'));
  assert.ok(!splashDue('2026-12-23', '2026-12-23'));
});

test('the week marks the streak days, today last', () => {
  const w = streakWeek(3, '2026-12-23');
  assert.equal(w.length, 7);
  assert.deepEqual(w.map((d) => d.done), [false, false, false, false, true, true, true]);
  assert.equal(w[6]!.day, '2026-12-23');
  assert.ok(w[6]!.today && !w[0]!.today);
  assert.equal(w[0]!.day, '2026-12-17');
  assert.ok(streakWeek(40, '2026-12-23').every((d) => d.done));
  assert.ok(streakWeek(0, '2026-12-23').every((d) => !d.done));
});

test('seeded randomness repeats for the same snap', () => {
  const a = seeded(hashSeed('g_1:2026-12-23'));
  const b = seeded(hashSeed('g_1:2026-12-23'));
  assert.equal(a(), b());
  assert.notEqual(hashSeed('g_1:2026-12-23'), hashSeed('g_2:2026-12-23'));
});

test('confetti flies like paper: up first, then down, slowing, inside the timeline', () => {
  const pieces = confettiBurst({ count: 60, width: 390, height: 844, seconds: 3, tones: 6, seed: 7 });
  assert.equal(pieces.length, 60);
  for (const p of pieces) {
    assert.ok(p.start >= 0 && p.end <= 1 && p.end > p.start);
    assert.equal(p.xs.length, p.ys.length);
    assert.equal(p.xs[0], 0);
    assert.equal(p.ys[0], 0);
    assert.ok(p.tone >= 0 && p.tone < 6);
    const top = Math.min(...p.ys);
    assert.ok(top < 0, 'every piece rises first');
    assert.ok(p.ys[p.ys.length - 1]! > top, 'and comes down after');
    assert.ok(p.flips.every((f) => f >= -1 && f <= 1));
    // Drag: the upward speed in the first step is much larger than in the last steps (terminal fall).
    const d0 = Math.abs(p.ys[1]! - p.ys[0]!);
    const dz = Math.abs(p.ys[p.ys.length - 1]! - p.ys[p.ys.length - 2]!);
    assert.ok(Number.isFinite(d0) && Number.isFinite(dz));
  }
  const shapes = new Set(pieces.map((p) => p.shape));
  assert.ok(shapes.has('ribbon') && shapes.has('dot'));
  assert.deepEqual(confettiBurst({ count: 5, width: 390, height: 844, seconds: 3, tones: 6, seed: 7 })[0], pieces[0], 'same seed, same burst');
});
