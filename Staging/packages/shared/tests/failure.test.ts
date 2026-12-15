import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canMove, easierPlant, FAIL_REASONS, learningLog, restartBy, restartKeepsStreak, MOVES_PER_CROP, MOVE_COOLDOWN_DAYS,
} from '../src/domain/failure.ts';
import { adviceFor } from '../src/domain/doctor.ts';
import { LAUNCH_PLANT_IDS } from '../src/domain/plants.ts';
import { addDays, istDayKey } from '../src/domain/time.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const NOW = new Date('2026-12-15T05:00:00.000Z'); // 10:30 am IST
const TODAY = istDayKey(NOW);

test('restart window: 48 hours from the moment the crop was logged as failed', () => {
  assert.equal(restartBy(NOW).toISOString(), '2026-12-17T05:00:00.000Z');
  assert.equal(restartKeepsStreak(NOW, new Date('2026-12-17T04:59:00.000Z')), true);
  assert.equal(restartKeepsStreak(NOW, new Date('2026-12-17T05:01:00.000Z')), false);
  assert.equal(restartKeepsStreak(NOW, new Date('2026-12-14T05:00:00.000Z')), false, 'never before the failure');
});

test('learning log: every reason has what happened and what to try, from the Plant Doctor advice', () => {
  for (const id of LAUNCH_PLANT_IDS) {
    for (const r of FAIL_REASONS) {
      const log = learningLog(r, id);
      assert.ok(log.happened && log.nextTime, `${id}/${r}`);
    }
  }
  assert.equal(learningLog('mold', 'mustard').nextTime, adviceFor('mold').prevent);
  assert.equal(learningLog('pests', 'keerai').sourceProblem, 'caterpillar');
  assert.equal(learningLog('pests', 'palak').sourceProblem, 'leaf_miner');
  assert.equal(learningLog('other', 'mustard').sourceProblem, null);
});

test('easier restart: a different, quicker launch plant', () => {
  for (const id of LAUNCH_PLANT_IDS) {
    const e = easierPlant(id);
    assert.notEqual(e, id);
    assert.ok(LAUNCH_PLANT_IDS.includes(e));
  }
});

test('move my plant: 2 moves per crop, 7 days apart, never after the crop ends', () => {
  const base = { status: 'done_today', movesUsed: 0, lastMovedOn: null };
  assert.deepEqual(canMove(base, TODAY), { ok: true, left: 2 });
  assert.deepEqual(canMove({ ...base, movesUsed: 1, lastMovedOn: addDays(TODAY, -3) }, TODAY), { ok: false, reason: 'cooldown', daysLeft: 4 });
  assert.deepEqual(canMove({ ...base, movesUsed: 1, lastMovedOn: addDays(TODAY, -MOVE_COOLDOWN_DAYS) }, TODAY), { ok: true, left: 1 });
  assert.deepEqual(canMove({ ...base, movesUsed: MOVES_PER_CROP }, TODAY), { ok: false, reason: 'used' });
  assert.deepEqual(canMove({ ...base, status: 'failed' }, TODAY), { ok: false, reason: 'ended' });
});

test('crop failed service: kind log, Brave Sower once, credits, saved, idempotent, slot freed, restart', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const before = await svc.getMe();
  assert.ok(before.ok);
  const bad = await svc.failGrow('g_1', 'nope' as never, 'a');
  assert.ok(!bad.ok && bad.error.code === 'bad_reason');
  const r = await svc.failGrow('g_1', 'mold', 'b');
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.data.badge, 'brave_sower');
  assert.equal(r.data.credits, 10);
  assert.equal(r.data.restartBy, restartBy(NOW).toISOString());
  assert.equal(r.data.learning.nextTime, adviceFor('mold').prevent);
  assert.equal(r.data.easier, 'moong');
  const again = await svc.failGrow('g_1', 'pests', 'c');
  assert.ok(again.ok);
  assert.equal(again.data.reason, 'mold', 'the first log stands');
  const me = await svc.getMe();
  assert.ok(me.ok);
  assert.equal(me.data.credits, before.data.credits + 10, 'credits granted once');
  assert.ok(me.data.badges.includes('brave_sower'));
  const saved = await svc.getFailure('g_1');
  assert.ok(saved.ok);
  const past = await svc.getPastCrops();
  assert.ok(past.ok);
  assert.deepEqual(past.data.map((p) => [p.growId, p.status]), [['g_1', 'failed']]);
  const harvestFailed = await svc.harvest('g_1', { amount: 'bowl' }, 'h');
  assert.ok(!harvestFailed.ok, 'a failed crop cannot be harvested');
  // The slot is free again: restart the same plant in one tap.
  const restart = await svc.startPlant({ plantId: 'mustard', mode: 'today', restartOf: 'g_1' }, 'r1');
  assert.ok(restart.ok, JSON.stringify(restart));
  const second = await svc.failGrow(restart.data.id, 'forgot', 'd');
  assert.ok(second.ok);
  assert.equal(second.data.badge, null, 'Brave Sower is earned once');
});

test('move service: counts moves, cooldown, and the next snap is a fresh anchor with no location penalty', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const m = await svc.moveGrow('g_1', { kind: 'area' }, 'm1');
  assert.ok(m.ok, JSON.stringify(m));
  assert.equal(m.data.movesUsed, 1);
  assert.equal(m.data.lastMovedOn, TODAY);
  const replay = await svc.moveGrow('g_1', { kind: 'area' }, 'm1');
  assert.ok(replay.ok);
  assert.equal(replay.data.movesUsed, 1, 'the same key never counts twice');
  const soon = await svc.moveGrow('g_1', { kind: 'spot' }, 'm2');
  assert.ok(!soon.ok && soon.error.code === 'move_cooldown');
  const ctx = await svc.getCaptureContext();
  assert.ok(ctx.ok);
  assert.equal(ctx.data.targets.find((x) => x.growId === 'g_1')?.firstSnap, true, 'no ghost outline after a move');
  const snap = await svc.checkIn('g_1', {
    session: ctx.data.session, capturedAt: NOW.toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true,
    motionOk: true, clipOk: true, glare: false, anchorScore: 0.75, locationPass: 'weak', photoUri: 'file:///new-spot.jpg',
  }, 's1');
  assert.ok(snap.ok);
  assert.equal(snap.data.kind, 'pass', 'the area mismatch right after a move is not held against the grower');
  const ctx2 = await svc.getCaptureContext();
  assert.ok(ctx2.ok);
  assert.equal(ctx2.data.targets.find((x) => x.growId === 'g_1'), undefined, 'snapped today');
});
