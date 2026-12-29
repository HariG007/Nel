import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canPause, monthlyFreeze, nextFreezeOn, pauseAfterResume, FREEZE_CAP, planPause } from '../src/domain/streak.ts';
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

test('freezes: one free a month, held at most one, never earned by streak days or bought (29 Dec 2026)', () => {
  assert.equal(FREEZE_CAP, 1);
  assert.deepEqual(monthlyFreeze({ freezes: 0, grantedMonth: null }, '2026-12-29'), { freezes: 1, grantedMonth: '2026-12', granted: true });
  assert.deepEqual(monthlyFreeze({ freezes: 0, grantedMonth: '2026-12' }, '2026-12-30'), { freezes: 0, grantedMonth: '2026-12', granted: false }, 'once a month');
  assert.deepEqual(monthlyFreeze({ freezes: 0, grantedMonth: '2026-12' }, '2027-01-01'), { freezes: 1, grantedMonth: '2027-01', granted: true }, 'a new month brings one');
  assert.deepEqual(monthlyFreeze({ freezes: 1, grantedMonth: '2026-12' }, '2027-01-01'), { freezes: 1, grantedMonth: '2027-01', granted: false }, 'never stacks');
  assert.deepEqual(monthlyFreeze({ freezes: 3, grantedMonth: null }, '2027-01-01'), { freezes: 1, grantedMonth: '2027-01', granted: false }, 'an old store above the cap is trimmed');
  assert.deepEqual(monthlyFreeze({ freezes: 0, grantedMonth: '2027-02' }, '2027-01-05'), { freezes: 0, grantedMonth: '2027-02', granted: false }, 'a skewed clock grants nothing');
  assert.equal(monthlyFreeze({ freezes: NaN, grantedMonth: null }, '2027-01-05').freezes, 1);
  assert.equal(nextFreezeOn('2026-12-29'), '2027-01-01');
  assert.equal(nextFreezeOn('2027-01-31'), '2027-02-01');
  assert.equal(nextFreezeOn('2028-02-29'), '2028-03-01');
});
test('pause and freeze service: pause covers every growing plant, resume ends it, Freezes are free', async () => {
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
  // Freezes are free and held at most one: the service offers no way to buy or gift one.
  assert.equal('buyFreeze' in svc, false);
  assert.equal('giftFreeze' in svc, false);
  const held = await svc.getStreakInfo();
  assert.ok(held.ok && held.data.streak.freezes === 1 && held.data.freezeCap === 1 && held.data.nextFreezeOn === nextFreezeOn(TODAY));
});
