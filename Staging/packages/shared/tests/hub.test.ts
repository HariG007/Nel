import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careToday, feedingCard, timeline } from '../src/domain/hub.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const tasks = (p: Parameters<typeof careToday>[0], d: number) => careToday(p, d).map((c) => `${c.task}${c.times > 1 ? `x${c.times}` : ''}`);

test('care steps follow the PRD 4.1 guide by day', () => {
  assert.deepEqual(tasks('mustard', 1), ['mistx2']);
  assert.deepEqual(tasks('mustard', 3), ['mistx2', 'light']);
  assert.deepEqual(tasks('mustard', 7), ['mistx2', 'light', 'harvest_check']);
  assert.deepEqual(tasks('sunflower', 2), ['cover', 'mistx2']);
  assert.deepEqual(tasks('sunflower', 4), ['uncover', 'mistx2', 'light']);
  assert.deepEqual(tasks('radish', 3), ['uncover', 'mistx2', 'light']);
  assert.deepEqual(tasks('moong', 1), ['rinsex3']);
  assert.deepEqual(tasks('onion', 2), ['water_change']);
  assert.deepEqual(tasks('coriander', 5), ['water']);
  assert.deepEqual(tasks('pudina', 22), ['water', 'pinch', 'harvest_check']);
});

test('timeline: snapped, missed, paused, not tracked before joining, today and upcoming', () => {
  const days = timeline({
    startedOn: '2026-12-08', joinedOn: '2026-12-10', totalDays: 9, today: '2026-12-14',
    snaps: { '2026-12-10': { outcome: 'pass', photoUrl: null, caption: 'Hi', stage: 'sprouted' }, '2026-12-13': { outcome: 'soft_pass', photoUrl: null, caption: null, stage: null } },
    pausedDays: ['2026-12-11'],
  });
  assert.deepEqual(days.map((d) => d.outcome), ['not_tracked', 'not_tracked', 'pass', 'paused', 'missed', 'soft_pass', 'today', 'upcoming', 'upcoming']);
  assert.equal(days[6]?.date, '2026-12-14');
  const over = timeline({ startedOn: '2026-12-01', joinedOn: '2026-12-01', totalDays: 8, today: '2026-12-12', snaps: {} });
  assert.equal(over.length, 12); // an overgrown plant still shows every day so far
});

test('feeding card: not needed, in water, choose, plan, expert (PRD 4.4)', () => {
  assert.equal(feedingCard('mustard', null, true), 'not_needed');
  assert.equal(feedingCard('moong', null, true), 'not_needed');
  assert.equal(feedingCard('onion', null, false), 'in_water');
  assert.equal(feedingCard('onion', null, true), 'choose');
  assert.equal(feedingCard('coriander', 'later', true), 'choose');
  assert.equal(feedingCard('coriander', 'natural', true), 'plan');
  assert.equal(feedingCard('tulsi', null, true), 'expert');
});

test('hub data: history, care ticks, feeding, potting', async () => {
  const now = new Date('2026-12-14T03:00:00Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const g = await s.getGrow('g_1');
  assert.ok(g.ok);
  if (!g.ok) return;
  assert.deepEqual(g.data.days.slice(0, 5).map((d) => d.outcome), ['pass', 'pass', 'pass', 'today', 'upcoming']);
  assert.ok(g.data.days[0]?.caption);
  assert.deepEqual(g.data.careToday.map((c) => [c.task, c.done]), [['mist', false], ['light', false]]);
  const ticked = await s.markCare('g_1', 'mist', true);
  assert.ok(ticked.ok && ticked.data.careToday[0]?.done === true);
  const unticked = await s.markCare('g_1', 'mist', false);
  assert.ok(unticked.ok && unticked.data.careToday[0]?.done === false);
  const bad = await s.markCare('g_1', 'rinse', true);
  assert.ok(!bad.ok && bad.error.code === 'bad_task');
  const fed = await s.markFed('g_2');
  assert.ok(fed.ok && fed.data.feeding.lastFedOn === '2026-12-14' && fed.data.feeding.nextOn === null);
  const noFeed = await s.markFed('g_1');
  assert.ok(!noFeed.ok);
  const pot = await s.markPotted('g_1');
  assert.ok(!pot.ok && pot.error.code === 'not_regrow');
  const cap = await s.getCaptureContext();
  assert.ok(cap.ok);
  if (!cap.ok) return;
  await s.checkIn('g_1', { session: cap.data.session, capturedAt: now.toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass' }, 'k');
  const after = await s.getGrow('g_1');
  assert.ok(after.ok && after.data.days[3]?.outcome === 'pass' && !!after.data.days[3]?.caption);
});

test('a new mid-cycle plant: earlier days are not tracked; onion opens feeding once potted', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-14T03:00:00Z') });
  await s.completeOnboarding({ locale: 'en', nickname: 'Asha', dob: '1990-01-01', reminderTime: '07:30', role: 'grower', consents: { camera: true, location: true, notifications: true, storage: true } });
  const o = await s.startPlant({ plantId: 'onion', mode: 'already', since: { daysAgo: 2 } }, 'o');
  assert.ok(o.ok);
  if (!o.ok) return;
  const d = await s.getGrow(o.data.id);
  assert.ok(d.ok && d.data.days.slice(0, 3).map((x) => x.outcome).join() === 'not_tracked,not_tracked,today');
  assert.ok(d.ok && d.data.feeding.potted === false && d.data.feeding.options.length === 0);
  const p = await s.markPotted(o.data.id);
  assert.ok(p.ok && p.data.feeding.potted && p.data.feeding.options.includes('natural'));
  const f = await s.setFertiliser(o.data.id, 'natural');
  assert.ok(f.ok);
});
