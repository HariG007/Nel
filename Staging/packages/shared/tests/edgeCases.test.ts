import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_MIN_PEOPLE, BOARD_SETTLE_HOURS, boardSettling, scopeState } from '../src/domain/boards.ts';
import { HARVEST_REST_DAYS, harvestRest, harvestRestDays } from '../src/domain/streak.ts';
import { CHANGE_PLANT_HOURS, canChangePlant } from '../src/domain/failure.ts';
import { activeWeatherPause, weatherPauseDays, type AppStatus } from '../src/domain/appStatus.ts';
import { seasonNote } from '../src/domain/plants.ts';
import { deviceOnIst } from '../src/domain/time.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { nextDigest } from '../src/domain/notify.ts';

// Part 33: PRD 16 edge cases that live in the app's rules.

test('16.8 tiny groups: a society or college board opens at 5 people; city boards never wait', () => {
  const joined = new Set(['society', 'college'] as const);
  assert.equal(scopeState('society', { browseOnly: false, joined, members: BOARD_MIN_PEOPLE - 1 }), 'small');
  assert.equal(scopeState('society', { browseOnly: false, joined, members: BOARD_MIN_PEOPLE }), 'ok');
  assert.equal(scopeState('college', { browseOnly: false, joined, members: null }), 'small', 'unknown size stays hidden');
  assert.equal(scopeState('society', { browseOnly: false, joined: new Set(), members: 2 }), 'join', 'join comes first');
  assert.equal(scopeState('city', { browseOnly: false, joined: new Set(), members: 1 }), 'ok');
  assert.equal(scopeState('society', { browseOnly: true, joined, members: 40 }), 'no_area');
});

test('16.8 month boundary: last month settles for 6 hours after IST midnight on the 1st', () => {
  // 1 Jan 2027 00:30 IST = 31 Dec 2026 19:00 UTC.
  const early = boardSettling(new Date('2026-12-31T19:00:00Z'));
  assert.ok(early);
  assert.equal(early.month, '2026-12');
  assert.equal(early.finalAt.toISOString(), new Date(Date.UTC(2026, 11, 31, 18, 30) + BOARD_SETTLE_HOURS * 3_600_000).toISOString());
  assert.equal(boardSettling(new Date('2027-01-01T00:30:00Z')), null, '6:00 IST has passed');
  assert.equal(boardSettling(new Date('2026-12-15T06:00:00Z')), null, 'mid-month: nothing settling');
  // January settles into the previous year's December.
  assert.equal(boardSettling(new Date('2027-01-31T19:00:00Z'))?.month, '2027-01');
});

test('16.4 rest after harvest: 3 protected days while no plant grows; starting a plant ends it', () => {
  assert.deepEqual(harvestRestDays('2026-12-20'), ['2026-12-21', '2026-12-22', '2026-12-23']);
  assert.equal(HARVEST_REST_DAYS, 3);
  assert.deepEqual(harvestRest({ harvestedOn: '2026-12-20', activePlants: 0, today: '2026-12-21' }), { until: '2026-12-23', daysLeft: 2 });
  assert.deepEqual(harvestRest({ harvestedOn: '2026-12-20', activePlants: 0, today: '2026-12-23' }), { until: '2026-12-23', daysLeft: 0 });
  assert.equal(harvestRest({ harvestedOn: '2026-12-20', activePlants: 0, today: '2026-12-24' }), null, 'the rest is over');
  assert.equal(harvestRest({ harvestedOn: '2026-12-20', activePlants: 1, today: '2026-12-21' }), null, 'a plant is growing');
  assert.equal(harvestRest({ harvestedOn: null, activePlants: 0, today: '2026-12-21' }), null);
});

test('16.5 wrong plant: swap once within 48 hours of starting, never after it ends', () => {
  const startedAt = new Date('2026-12-20T03:00:00Z');
  const at = (h: number) => new Date(startedAt.getTime() + h * 3_600_000);
  const ok = canChangePlant({ status: 'growing', startedAt, changed: false }, at(47));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.until.toISOString(), at(CHANGE_PLANT_HOURS).toISOString());
  assert.deepEqual(canChangePlant({ status: 'growing', startedAt, changed: false }, at(48.5)), { ok: false, reason: 'late' });
  assert.deepEqual(canChangePlant({ status: 'growing', startedAt, changed: true }, at(1)), { ok: false, reason: 'used' });
  assert.deepEqual(canChangePlant({ status: 'failed', startedAt, changed: false }, at(1)), { ok: false, reason: 'ended' });
});

test('16.5 regional weather pause: the named cities, inclusive IST days; none for browse-only', () => {
  const status: AppStatus = {
    minVersion: '0.1.0', latestVersion: '0.1.0', maintenance: { on: false, until: null },
    weatherPauses: [{ id: 'wp1', cities: ['Chennai', 'Coimbatore'], from: '2026-12-21', to: '2026-12-23', reason: 'cyclone' }],
  };
  assert.equal(activeWeatherPause(status, 'Chennai', '2026-12-21')?.id, 'wp1');
  assert.equal(activeWeatherPause(status, 'Chennai', '2026-12-23')?.id, 'wp1');
  assert.equal(activeWeatherPause(status, 'Chennai', '2026-12-24'), null);
  assert.equal(activeWeatherPause(status, 'Bengaluru', '2026-12-22'), null);
  assert.equal(activeWeatherPause(status, null, '2026-12-22'), null);
  assert.equal(activeWeatherPause({ ...status, weatherPauses: undefined }, 'Chennai', '2026-12-22'), null, 'older payloads');
  assert.deepEqual(weatherPauseDays(status.weatherPauses, 'Coimbatore'), ['2026-12-21', '2026-12-22', '2026-12-23']);
  assert.deepEqual(weatherPauseDays(status.weatherPauses, 'Mysuru'), []);
});

test('16.5 out of season: a note, never a block; rain months follow each state', () => {
  assert.equal(seasonNote('coriander', 'Karnataka', 4), 'heat');
  assert.equal(seasonNote('coriander', 'Karnataka', 12), null);
  assert.equal(seasonNote('sunflower', 'Karnataka', 7), 'rain');
  assert.equal(seasonNote('sunflower', 'Tamil Nadu', 7), null, 'Tamil Nadu rains come later');
  assert.equal(seasonNote('sunflower', 'Tamil Nadu', 11), 'rain');
  assert.equal(seasonNote('sunflower', null, 11), null, 'no area, no rain note');
  assert.equal(seasonNote('mustard', 'Tamil Nadu', 5), null, 'not sensitive');
});

test('16.4 travelling: the phone clock is on IST only at +5:30', () => {
  assert.equal(deviceOnIst(330), true);
  assert.equal(deviceOnIst(0), false);
  assert.equal(deviceOnIst(240), false);
});

test('service: swap a wrong pick once within 48 hours; streak stays, day restarts', async () => {
  let now = new Date('2026-12-22T04:00:00Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  await s.completeOnboarding({ locale: 'en', nickname: 'Asha', dob: '1990-01-01', reminderTime: '07:30', role: 'grower', consents: { camera: true, location: true, notifications: true, storage: true } });
  const start = await s.startPlant({ plantId: 'radish', mode: 'today' }, 'k1');
  assert.ok(start.ok, JSON.stringify(start));
  if (!start.ok) return;
  const before = await s.getMe();
  const g = await s.getGrow(start.data.id);
  assert.ok(g.ok && g.data.changeableUntil);
  assert.equal((await s.changePlant(start.data.id, 'radish', 'same')).ok, false, 'the same plant is not a swap');
  const locked = await s.changePlant(start.data.id, 'tulsi', 'locked');
  assert.ok(!locked.ok && locked.error.code === 'plant_locked');
  const swap = await s.changePlant(start.data.id, 'mustard', 'k2');
  assert.ok(swap.ok);
  if (!swap.ok) return;
  assert.equal(swap.data.plantId, 'mustard');
  assert.equal(swap.data.day, 1);
  assert.equal(swap.data.changeableUntil, null, 'only once');
  const after = await s.getMe();
  assert.ok(before.ok && after.ok && after.data.streak.current === before.data.streak.current);
  const again = await s.changePlant(start.data.id, 'methi', 'k3');
  assert.ok(!again.ok && again.error.code === 'swap_used');
  // Another start, then 49 hours later: too late.
  const second = await s.startPlant({ plantId: 'methi', mode: 'today' }, 'k4');
  assert.ok(second.ok, JSON.stringify(second));
  if (!second.ok) return;
  now = new Date(now.getTime() + 49 * 3_600_000);
  const late = await s.changePlant(second.data.id, 'mustard', 'k5');
  assert.ok(!late.ok && late.error.code === 'swap_late');
});

test('service: a weather pause over your city reaches the app status and keeps plants off "at risk"', async () => {
  // 22 Dec 2026, 22:00 IST: past the at-risk hour, nothing snapped today.
  const now = new Date('2026-12-22T16:30:00Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const g0 = await s.getGarden();
  assert.ok(g0.ok && g0.data.some((g) => g.status === 'at_risk'), 'at risk without a pause');
  s.devWeatherPause(true);
  const st = await s.getAppStatus();
  const me = await s.getMe();
  assert.ok(st.ok && me.ok && activeWeatherPause(st.data, me.data.city, '2026-12-22'));
  const g1 = await s.getGarden();
  assert.ok(g1.ok && !g1.data.some((g) => g.status === 'at_risk'), 'protected while the pause lasts');
});

test('service: a society board under 5 people stays hidden', async () => {
  const s = createMockService({ latencyMs: 0 });
  await s.joinBoardGroup('society', 'soc_lakeview');
  const small = await s.getBoard({ who: 'grower', scope: 'society' });
  assert.ok(small.ok && small.data.state === 'small' && small.data.rows.length === 0);
  await s.joinBoardGroup('society', 'soc_green_acres');
  const open = await s.getBoard({ who: 'grower', scope: 'society' });
  assert.ok(open.ok && open.data.state === 'ok');
});

test('16.7 a digest time changed today starts tomorrow', () => {
  const now = new Date('2026-12-22T04:30:00Z'); // 10:00 IST
  assert.equal(nextDigest(now, '19:00').today, true);
  const changed = nextDigest(now, '19:00', '2026-12-22');
  assert.equal(changed.today, false);
  assert.equal(changed.day, '2026-12-23');
  assert.equal(nextDigest(now, '19:00', '2026-12-21').today, true, 'an earlier change no longer matters');
});
