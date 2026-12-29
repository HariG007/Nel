import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRepair, evaluateThrough, newStreak, recordCheckIn, REPAIR_ADS, REPAIR_EVERY_DAYS, REPAIR_WINDOW_HOURS, repairCheck,
  type StreakBreak,
} from '../src/domain/streak.ts';
import { streakDayState, streakMonth } from '../src/domain/streakCalendar.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// Repair a broken streak with two rewarded videos (founder, 29 Dec 2026): within 48 hours of the break, for one missed
// day only, once a week; the server verifies each video before the repair is applied.

const at = (day: string, hhmm = '10:00') => new Date(`${day}T${hhmm}:00+05:30`);
const brk = (o: Partial<StreakBreak> = {}): StreakBreak => ({ lost: 9, missedDay: '2026-12-27', at: at('2026-12-28', '00:00').toISOString(), ...o });
const none = new Set<string>();

test('rules: repair numbers', () => {
  assert.equal(REPAIR_ADS, 2);
  assert.equal(REPAIR_WINDOW_HOURS, 48);
  assert.equal(REPAIR_EVERY_DAYS, 7);
});

test('repairCheck: open for 48 hours after the break, for one missed day, once a week', () => {
  const base = { lastBreak: brk(), lastRepairOn: null, checkedDays: none, protectedDays: none };
  const ok = repairCheck(base, at('2026-12-28', '08:00'));
  assert.deepEqual(ok, { ok: true, lost: 9, missedDay: '2026-12-27', until: at('2026-12-30', '00:00').toISOString() });
  // Nothing to repair.
  assert.deepEqual(repairCheck({ ...base, lastBreak: null }, at('2026-12-28')), { ok: false, reason: 'none' });
  assert.deepEqual(repairCheck({ ...base, lastBreak: brk({ lost: 0 }) }, at('2026-12-28')), { ok: false, reason: 'none' });
  assert.deepEqual(repairCheck({ ...base, lastBreak: brk({ at: 'not a date' }) }, at('2026-12-28')), { ok: false, reason: 'none' });
  // The window: open just before 48 hours, closed at 48 hours exactly.
  assert.ok(repairCheck({ ...base, checkedDays: new Set(['2026-12-28']) }, new Date(at('2026-12-30', '00:00').getTime() - 1)).ok);
  assert.deepEqual(repairCheck(base, at('2026-12-30', '00:00')), { ok: false, reason: 'expired' });
  // The day after the miss must be snapped (or protected) before a repair on the day after that.
  assert.deepEqual(repairCheck(base, at('2026-12-29')), { ok: false, reason: 'missed_more' });
  assert.ok(repairCheck({ ...base, checkedDays: new Set(['2026-12-28']) }, at('2026-12-29')).ok);
  assert.ok(repairCheck({ ...base, protectedDays: new Set(['2026-12-28']) }, at('2026-12-29')).ok);
  // Once a week.
  const weekly = repairCheck({ ...base, lastRepairOn: '2026-12-22' }, at('2026-12-28'));
  assert.deepEqual(weekly, { ok: false, reason: 'weekly', nextOn: '2026-12-29' });
  assert.ok(repairCheck({ ...base, lastRepairOn: '2026-12-21' }, at('2026-12-28')).ok, 'exactly 7 days later is fine');
  // A break dated in the future (a skewed clock) is not repairable yet.
  assert.deepEqual(repairCheck({ ...base, lastBreak: brk({ missedDay: '2026-12-28' }) }, at('2026-12-28')), { ok: false, reason: 'none' });
});

test('applyRepair: the missed day keeps the streak, so the run joins up again with any snaps since', () => {
  let s = newStreak(0);
  for (const d of ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']) s = recordCheckIn(s, at(d)).state;
  const ev = evaluateThrough(s, '2026-12-27');
  assert.deepEqual(ev.events, [{ type: 'reset', day: '2026-12-27', lost: 7 }]);
  const snapped = recordCheckIn(ev.state, at('2026-12-28')).state;
  assert.equal(snapped.current, 1);
  const fixed = applyRepair(snapped, brk({ lost: 7 }));
  assert.equal(fixed.current, 8);
  assert.equal(fixed.longest, 8);
  assert.deepEqual(fixed.repairedDays, ['2026-12-27']);
  assert.equal(fixed.lastResetAt, null);
  assert.throws(() => applyRepair(snapped, brk({ lost: 0 })));
  // Repaired before snapping: the streak stands at what was lost, and today still needs a snap.
  assert.equal(applyRepair(ev.state, brk({ lost: 7 })).current, 7);
});

test('calendar: a repaired day keeps the streak and is counted on its own', () => {
  const log = { done: ['2026-12-22', '2026-12-24'], frozen: [], repaired: ['2026-12-23'], paused: [], since: '2026-12-01' };
  const sets = { done: new Set(log.done), frozen: new Set<string>(), repaired: new Set(log.repaired), paused: new Set<string>() };
  assert.equal(streakDayState('2026-12-23', '2026-12-29', sets, log.since), 'repaired');
  const m = streakMonth({ month: '2026-12', today: '2026-12-29', log });
  assert.equal(m.counts.repaired, 1);
  // 22, 23 and 24 (Tuesday to Thursday) are one band.
  const week = m.weeks.findIndex((w) => w.some((d) => d?.day === '2026-12-23'));
  assert.ok(m.runs[week]!.some(([a, b]) => b - a >= 2));
  // An old log without the field still works.
  assert.equal(streakMonth({ month: '2026-12', today: '2026-12-29', log: { done: [], frozen: [], paused: [], since: null } }).counts.repaired, 0);
});

const NOW = new Date('2026-12-29T06:30:00.000Z'); // 12:00 IST
const svc = () => createMockService({ latencyMs: 0, now: () => NOW });

test('service: a repairable break, two verified videos, then the streak is whole again', async () => {
  const s = svc();
  s.devStreakStory('repair');
  const info = await s.getStreakInfo();
  assert.ok(info.ok);
  if (!info.ok) return;
  assert.equal(info.data.streak.current, 0, 'yesterday was missed with no Freeze');
  assert.equal(info.data.repair.status, 'available');
  const lost = info.data.repair.lost;
  assert.ok(lost >= 5);
  assert.equal(info.data.repair.needed, 2);
  assert.equal(info.data.repair.watched, 0);

  // Finishing without a session, or before the videos, is refused.
  const early = await s.finishRepair('rp_forged', 'f0');
  assert.ok(!early.ok && early.error.code === 'repair_session');
  const open = await s.startRepair('r1');
  assert.ok(open.ok);
  if (!open.ok) return;
  const again = await s.startRepair('r2');
  assert.ok(again.ok && again.data.sessionId === open.data.sessionId, 'one open session at a time');
  const notYet = await s.finishRepair(open.data.sessionId, 'f1');
  assert.ok(!notYet.ok && notYet.error.code === 'ads_incomplete');

  // The ad network's callback: each transaction counts once, only for the open session.
  assert.equal(s.devAdRewarded(open.data.sessionId, 'tx-1'), true);
  assert.equal(s.devAdRewarded(open.data.sessionId, 'tx-1'), false, 'a replayed reward counts once');
  assert.equal(s.devAdRewarded('rp_other', 'tx-2'), false, 'an unknown session earns nothing');
  assert.equal(s.devAdRewarded(open.data.sessionId, ''), false);
  const half = await s.getStreakInfo();
  assert.ok(half.ok && half.data.repair.watched === 1 && half.data.repair.sessionId === open.data.sessionId);
  const oneLeft = await s.finishRepair(open.data.sessionId, 'f2');
  assert.ok(!oneLeft.ok && oneLeft.error.code === 'ads_incomplete');
  assert.equal(s.devAdRewarded(open.data.sessionId, 'tx-2'), true);

  const done = await s.finishRepair(open.data.sessionId, 'f3');
  assert.ok(done.ok, JSON.stringify(done));
  if (!done.ok) return;
  assert.equal(done.data.streak.current, lost);
  assert.equal(done.data.repair.status, 'none');
  assert.equal(done.data.log.repaired?.length, 1);
  // A retried finish answers the same; the session is spent.
  const replay = await s.finishRepair(open.data.sessionId, 'f3');
  assert.ok(replay.ok && replay.data.streak.current === lost);
  assert.equal(s.devAdRewarded(open.data.sessionId, 'tx-3'), false);

  // Today's snap continues the repaired streak.
  const garden = await s.getGarden();
  assert.ok(garden.ok);
  if (!garden.ok) return;
  const g = garden.data.find((x) => x.status === 'snap_today' || x.status === 'at_risk')!;
  const cap = await s.getCaptureContext();
  assert.ok(cap.ok);
  if (!cap.ok) return;
  const snap = await s.checkIn(g.id, { session: cap.data.session, capturedAt: NOW.toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass' }, 'c1');
  assert.ok(snap.ok && snap.data.kind === 'pass' && snap.data.streak === lost + 1, JSON.stringify(snap));
  if (snap.ok && snap.data.kind === 'pass') {
    assert.notEqual(snap.data.story.kind, 'restart', 'a repaired break is not told as a fresh start');
    assert.ok(snap.data.week.some((c) => c.state === 'repaired'), 'the splash week shows the repaired day');
  }

  // A second break within the week cannot be repaired (the preview story keeps the week's repair).
  const s2 = svc();
  s2.devStreakStory('repair');
  const first = await s2.startRepair('a');
  assert.ok(first.ok);
  if (!first.ok) return;
  s2.devAdRewarded(first.data.sessionId, 'a1');
  s2.devAdRewarded(first.data.sessionId, 'a2');
  assert.ok((await s2.finishRepair(first.data.sessionId, 'b')).ok);
  s2.devStreakStory('repair');
  const weekly = await s2.getStreakInfo();
  assert.ok(weekly.ok && weekly.data.repair.status === 'weekly' && weekly.data.repair.nextOn === '2027-01-05', JSON.stringify(weekly.ok && weekly.data.repair));
  const refused = await s2.startRepair('c');
  assert.ok(!refused.ok && refused.error.code === 'repair_weekly');
});

test('service: two missed days cannot be repaired; the splash still tells the break on the next snap', async () => {
  const s = svc();
  s.devStreakStory('broken');
  const info = await s.getStreakInfo();
  assert.ok(info.ok && info.data.repair.status === 'none' && info.data.streak.current === 0);
  const r = await s.startRepair('x1');
  assert.ok(!r.ok && r.error.code === 'repair_unavailable');
});

test('service: one free Freeze a month, never more than one', async () => {
  let now = new Date('2026-12-29T06:30:00.000Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const dec = await s.getStreakInfo();
  assert.ok(dec.ok && dec.data.streak.freezes === 1 && dec.data.nextFreezeOn === '2027-01-01');
  now = new Date('2027-01-01T01:00:00.000Z'); // 06:30 IST on the 1st
  const jan = await s.getStreakInfo();
  assert.ok(jan.ok && jan.data.streak.freezes === 1, 'still one: they never stack');
  assert.equal(jan.ok && jan.data.nextFreezeOn, '2027-02-01');
});
