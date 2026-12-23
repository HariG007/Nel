import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revealFor, revealOpen, REVEAL_DAYS } from '../src/domain/reveal.ts';

test('followers get the reveal; never the grower or someone blocked', () => {
  const base = { meId: 'u_me', growerId: 'u_k', following: false, blocked: false };
  assert.equal(revealFor(base), false);
  assert.equal(revealFor({ ...base, following: true }), true);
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

test('service: reveals for followed plants, newest first; none for a plant you do not follow', async () => {
  const s = svc();
  const r = await s.getReveals();
  assert.ok(r.ok);
  assert.deepEqual(r.data.map((x) => x.growId), ['pg_old_karthik', 'pg_old_meena']);
  assert.deepEqual(r.data.map((x) => x.outcome), ['harvested', 'failed']);
});

test('service: a harvest reveal has the amount and the reel; a learning reveal says what happened', async () => {
  const s = svc();
  const h = await s.getReveal('pg_old_karthik');
  assert.ok(h.ok);
  assert.equal(h.data.amount, 'bowl');
  assert.equal(h.data.learning, null);
  assert.equal(h.data.reel.length, h.data.days);
  const f = await s.getReveal('pg_old_meena');
  assert.ok(f.ok);
  assert.equal(f.data.amount, null);
  assert.ok(f.data.learning && f.data.learning.happened.length > 0);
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
