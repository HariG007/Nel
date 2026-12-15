import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revealScore, failedAnswer, revealFor, revealOpen, REVEAL_DAYS } from '../src/domain/reveal.ts';

test('prediction score: +2 for taking part, +10 more when right', () => {
  assert.deepEqual(revealScore([{ choice: '6', answer: '6' }]), { made: 1, right: 1, points: 12 });
  assert.deepEqual(revealScore([{ choice: '5', answer: '6' }, { choice: 'yes', answer: 'yes' }]), { made: 2, right: 1, points: 14 });
  assert.deepEqual(revealScore([]), { made: 0, right: 0, points: 0 });
});

test('a failed crop voids open guesses: predictors keep the 2 points and lose nothing', () => {
  assert.equal(failedAnswer(null), 'void');
  assert.equal(failedAnswer('yes'), 'yes');
  assert.deepEqual(revealScore([{ choice: 'yes', answer: failedAnswer(null) }]), { made: 1, right: 0, points: 2 });
  // "Never ready" is an answer, not a void: a guess on a day is simply wrong.
  assert.deepEqual(revealScore([{ choice: '7', answer: 'none' }]), { made: 1, right: 0, points: 2 });
});

test('followers and anyone who guessed get the reveal; never the grower or someone blocked', () => {
  const base = { meId: 'u_me', growerId: 'u_k', following: false, guessed: false, blocked: false };
  assert.equal(revealFor(base), false);
  assert.equal(revealFor({ ...base, following: true }), true);
  assert.equal(revealFor({ ...base, guessed: true }), true);
  assert.equal(revealFor({ ...base, following: true, blocked: true }), false);
  assert.equal(revealFor({ ...base, following: true, growerId: 'u_me' }), false);
});

test('reveals stay in Watch for a week after the plant ends', () => {
  assert.equal(revealOpen(0), true);
  assert.equal(revealOpen(REVEAL_DAYS - 1), true);
  assert.equal(revealOpen(REVEAL_DAYS), false);
  assert.equal(revealOpen(-1), false);
});

import { createMockService } from '../src/services/mock/mockService.ts';

const svc = () => createMockService({ latencyMs: 0, now: () => new Date('2026-12-15T06:00:00.000Z'), scenario: 'normal' });

test('service: reveals for followed or guessed plants, newest first; none for a plant you never touched', async () => {
  const s = svc();
  const r = await s.getReveals();
  assert.ok(r.ok);
  assert.deepEqual(r.data.map((x) => x.growId), ['pg_old_karthik', 'pg_old_meena']);
  assert.deepEqual(r.data.map((x) => x.outcome), ['harvested', 'failed']);
});

test('service: the harvest reveal scores your guess; the learning reveal keeps your 2 points', async () => {
  const s = svc();
  const h = await s.getReveal('pg_old_karthik');
  assert.ok(h.ok);
  assert.equal(h.data.amount, 'bowl');
  assert.equal(h.data.learning, null);
  assert.deepEqual(h.data.guesses.map((g) => [g.answer, g.points]), [['6', 12]]);
  assert.equal(h.data.reel.length, h.data.days);
  const f = await s.getReveal('pg_old_meena');
  assert.ok(f.ok);
  assert.equal(f.data.amount, null);
  assert.ok(f.data.learning && f.data.learning.happened.length > 0);
  assert.deepEqual(f.data.guesses.map((g) => [g.answer, g.points]), [['void', 2]]);
  assert.ok(f.data.reel.length <= f.data.checkIns);
});

test('service: a blocked grower or a missing plant gets the neutral message', async () => {
  const s = svc();
  await s.block('u_karthik', true);
  const r = await s.getReveal('pg_old_karthik');
  assert.ok(!r.ok);
  assert.equal(r.error.kind, 'not_found');
  assert.equal(r.error.message, 'This plant is no longer shared.');
  const list = await s.getReveals();
  assert.ok(list.ok && !list.data.some((x) => x.growId === 'pg_old_karthik'));
  const gone = await s.getReveal('pg_nope');
  assert.ok(!gone.ok && gone.error.kind === 'not_found');
});
