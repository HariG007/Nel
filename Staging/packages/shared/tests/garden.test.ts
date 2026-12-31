import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gardenOrder, gardenSummary, growState, istHour, istMidnightLocal, minutesLeftToday, nextSlot, plantDay } from '../src/domain/garden.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// 14 Dec 2026, IST times
const at = (hhmm: string) => new Date(`2026-12-14T${hhmm}:00+05:30`);
const base = { plantId: 'mustard' as const, startedOn: '2026-12-11', joinedOn: '2026-12-11', lastSnapOn: '2026-12-13', pausedDays: [], streakSafeToday: false, streak: 4 };

test('clock helpers on IST', () => {
  assert.equal(istHour(at('21:30')), 21);
  assert.equal(istHour(new Date('2026-12-13T20:00:00Z')), 1); // 1:30 am IST on the 14th
  assert.equal(minutesLeftToday(at('21:30')), 150);
  assert.equal(plantDay('2026-12-11', '2026-12-14'), 4);
  assert.equal(plantDay('2026-12-20', '2026-12-14'), 1);
  assert.deepEqual(istMidnightLocal(-330), { hour: 0, minute: 0 });
  assert.deepEqual(istMidnightLocal(0), { hour: 18, minute: 30 }); // London: 6:30 pm
});

test('a plant is due, done, or at risk late in the evening (PRD 5.2, 7.3)', () => {
  assert.equal(growState({ ...base, now: at('08:00') }).status, 'snap_today');
  assert.equal(growState({ ...base, now: at('21:05') }).status, 'at_risk');
  assert.equal(growState({ ...base, now: at('21:05'), streakSafeToday: true }).status, 'snap_today'); // another plant kept the streak
  assert.equal(growState({ ...base, now: at('21:05'), streak: 0 }).status, 'snap_today'); // nothing to lose yet
  assert.equal(growState({ ...base, now: at('21:05'), lastSnapOn: '2026-12-14' }).status, 'done_today');
  assert.equal(growState({ ...base, now: at('08:00') }).day, 4);
});

test('slow crops: snapped yesterday means today is optional and never at risk', () => {
  const c = growState({ ...base, plantId: 'coriander', now: at('22:00') });
  assert.equal(c.status, 'snap_today');
  assert.equal(c.optionalToday, true);
  const late = growState({ ...base, plantId: 'coriander', lastSnapOn: '2026-12-12', now: at('22:00') });
  assert.equal(late.status, 'at_risk');
  assert.equal(late.optionalToday, false);
});

test('missed days skip paused days; 3 unchecked days ask for help (PRD 16.4)', () => {
  const s = growState({ ...base, startedOn: '2026-12-01', joinedOn: '2026-12-01', lastSnapOn: '2026-12-10', now: at('09:00') });
  assert.equal(s.missedDays, 3); // 11, 12, 13
  assert.equal(s.needsHelp, true);
  const p = growState({ ...base, startedOn: '2026-12-01', joinedOn: '2026-12-01', lastSnapOn: '2026-12-10', pausedDays: ['2026-12-11', '2026-12-12'], now: at('09:00') });
  assert.equal(p.missedDays, 1);
  assert.equal(p.needsHelp, false);
  const joined = growState({ ...base, startedOn: '2026-12-08', joinedOn: '2026-12-14', lastSnapOn: null, now: at('09:00') });
  assert.equal(joined.missedDays, 0); // a mid-cycle join is not behind
  assert.equal(joined.day, 7);
  const fresh = growState({ ...base, startedOn: '2026-12-12', joinedOn: '2026-12-12', lastSnapOn: null, now: at('09:00') });
  assert.equal(fresh.missedDays, 2);
});

test('paused today shows until when; harvest window from the earliest day', () => {
  const p = growState({ ...base, pausedDays: ['2026-12-14', '2026-12-15', '2026-12-16'], now: at('21:30') });
  assert.equal(p.status, 'paused');
  assert.equal(p.pausedUntil, '2026-12-16');
  assert.equal(growState({ ...base, startedOn: '2026-12-08', now: at('09:00') }).harvestReady, true); // Day 7, mustard min 7
  assert.equal(growState({ ...base, now: at('09:00') }).harvestReady, false);
});

test('summary, order and the next slot', () => {
  const list = [
    { id: 'a', status: 'done_today', harvestReady: false },
    { id: 'b', status: 'snap_today', harvestReady: false, optionalToday: true },
    { id: 'c', status: 'at_risk', harvestReady: false },
    { id: 'd', status: 'paused', harvestReady: false },
    { id: 'e', status: 'snap_today', harvestReady: true, needsHelp: true },
  ];
  assert.deepEqual(gardenSummary(list), { due: 2, done: 1, paused: 1, atRisk: 1 });
  assert.deepEqual(gardenOrder(list).map((g) => g.id), ['c', 'e', 'b', 'a', 'd']);
  assert.deepEqual(nextSlot(200, 0), { slot: 3, xp: 800, orFirstHarvest: true });
  assert.deepEqual(nextSlot(200, 1), { slot: 4, xp: 4900, orFirstHarvest: false });
  assert.deepEqual(nextSlot(5000, 3), { slot: 5, xp: 14450, orFirstHarvest: false });
  assert.equal(nextSlot(15000, 3), null);
});

test('the sample garden stays anchored to today and moves with check-ins', async () => {
  let now = at('21:10');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const g = await s.getGarden();
  assert.ok(g.ok);
  if (!g.ok) return;
  assert.deepEqual(g.data.map((x) => [x.id, x.status, x.day]), [['g_1', 'at_risk', 4], ['g_2', 'snap_today', 3]]);
  assert.equal(g.data[1]?.optionalToday, true);
  now = new Date(at('21:10').getTime() + 24 * 3_600_000); // a day later, nothing snapped
  const later = await s.getGarden();
  assert.ok(later.ok && later.data[0]?.day === 5 && later.data[0]?.missedDays === 1);
});
