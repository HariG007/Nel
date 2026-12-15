import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canBuyFreeze, canPause, freezeEarned, pauseAfterResume, FREEZE_CAP, FREEZE_EARN_EVERY, planPause } from '../src/domain/streak.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { istDayKey, addDays } from '../src/domain/time.ts';

const NOW = new Date('2026-12-15T05:00:00.000Z'); // 10:30 am IST
const TODAY = istDayKey(NOW);

test('pause rules: whole garden, once per crop, from today or tomorrow, 1 to 3 days, can end early', () => {
  assert.equal(canPause([]), 'no_plants');
  assert.equal(canPause([{ pauseUsed: false }, { pauseUsed: false }]), 'ok');
  assert.equal(canPause([{ pauseUsed: false }, { pauseUsed: true }]), 'used');
  const today = planPause({ alreadyUsed: false, days: 3, startDay: TODAY, today: TODAY });
  assert.ok(today.ok && today.days.join() === [TODAY, addDays(TODAY, 1), addDays(TODAY, 2)].join());
  assert.deepEqual(pauseAfterResume([addDays(TODAY, -1), TODAY, addDays(TODAY, 1)], TODAY), [addDays(TODAY, -1)], 'days behind stay protected');
});

test('freezes: one earned every 7 streak days up to the cap; buying needs credits and room', () => {
  assert.equal(freezeEarned(6, 7, 0), true);
  assert.equal(freezeEarned(13, 14, 1), true);
  assert.equal(freezeEarned(7, 7, 0), false, 'only when the streak moves');
  assert.equal(freezeEarned(6, 7, FREEZE_CAP), false, 'never past the cap');
  assert.equal(freezeEarned(7, 8, 0), false);
  assert.equal(FREEZE_EARN_EVERY, 7);
  assert.equal(canBuyFreeze({ freezes: 0, credits: 30, price: 30 }), 'ok');
  assert.equal(canBuyFreeze({ freezes: 0, credits: 29, price: 30 }), 'credits');
  assert.equal(canBuyFreeze({ freezes: FREEZE_CAP, credits: 500, price: 30 }), 'cap');
});

test('pause and freeze service: pause covers every growing plant, resume ends it, freezes cost credits', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const info = await svc.getStreakInfo();
  assert.ok(info.ok);
  assert.equal(info.data.pause.available, 'ok');
  assert.equal(info.data.streak.freezes, 1);
  const p = await svc.pause({ days: 2, start: 'today' }, 'k1');
  assert.ok(p.ok, JSON.stringify(p));
  assert.deepEqual(p.data.days, [TODAY, addDays(TODAY, 1)]);
  const garden = await svc.getGarden();
  assert.ok(garden.ok);
  assert.ok(garden.data.every((g) => g.status === 'paused'), 'every growing plant is paused today');
  const grow = await svc.getGrow('g_1');
  assert.ok(grow.ok && grow.data.pauseUsed);
  const harvestGate = await svc.harvest('g_1', { amount: 'bowl' }, 'h');
  assert.ok(!harvestGate.ok);
  const resumed = await svc.resumePause('r1');
  assert.ok(resumed.ok);
  assert.deepEqual(resumed.data.days, []);
  assert.equal(resumed.data.available, 'used', 'the pause for these crops is spent');
  const after = await svc.getGarden();
  assert.ok(after.ok && !after.data.some((g) => g.status === 'paused'));
  // Freezes: one held in the sample; the sample has enough credits for one more, then the cap.
  const me = await svc.getMe();
  assert.ok(me.ok);
  const buy = await svc.buyFreeze('f1');
  if (me.data.credits >= 30) {
    assert.ok(buy.ok, JSON.stringify(buy));
    assert.equal(buy.data.streak.freezes, 2);
    assert.equal(buy.data.credits, me.data.credits - 30);
    const replay = await svc.buyFreeze('f1');
    assert.ok(replay.ok && replay.data.streak.freezes === 2, 'the same key never buys twice');
    const cap = await svc.buyFreeze('f2');
    assert.ok(!cap.ok && cap.error.code === 'freeze_cap');
  } else {
    assert.ok(!buy.ok && buy.error.code === 'not_enough_credits');
  }
});
