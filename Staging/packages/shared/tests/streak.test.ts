import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istStartOfDay, type DayKey } from '../src/domain/time.ts';
import {
  newStreak, recordCheckIn, evaluateThrough, contextFor, atRiskToday, acceptQueuedSnap, planPause, failureGraceDays,
  addFreezes, type StreakState, type StreakContext,
} from '../src/domain/streak.ts';

/** Instant at IST clock time on an IST day. */
const at = (day: DayKey, hhmm = '08:00') => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(istStartOfDay(day).getTime() + ((h ?? 0) * 60 + (m ?? 0)) * 60_000);
};

function run(days: DayKey[], start: StreakState = newStreak(), ctx?: StreakContext) {
  let s = start;
  const results = [];
  for (const d of days) {
    const r = recordCheckIn(s, at(d), ctx);
    results.push(r);
    s = r.state;
  }
  return { s, results };
}

test('consecutive days build the streak; longest is kept', () => {
  const { s } = run(['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.equal(s.current, 3);
  assert.equal(s.longest, 3);
});

test('a second check-in on the same day counts once', () => {
  let s = recordCheckIn(newStreak(), at('2026-12-01', '07:30')).state;
  const r = recordCheckIn(s, at('2026-12-01', '21:00'));
  assert.equal(r.counted, false);
  assert.equal(r.state.current, 1);
});

test('missed day with no freeze resets to 0, longest survives', () => {
  const { s, results } = run(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
  assert.equal(s.current, 1);
  assert.equal(s.longest, 3);
  assert.deepEqual(results[3]!.events, [{ type: 'reset', day: '2026-12-04', lost: 3 }]);
});

test('missed day uses a freeze automatically and keeps the streak', () => {
  const { s, results } = run(['2026-12-01', '2026-12-02', '2026-12-04'], newStreak(1));
  assert.equal(s.current, 3);
  assert.equal(s.freezes, 0);
  assert.deepEqual(s.frozenDays, ['2026-12-03']);
  assert.deepEqual(results[2]!.events, [{ type: 'freeze_used', day: '2026-12-03' }]);
});

test('two missed days with one freeze: freeze is used, then the streak resets', () => {
  const { s } = run(['2026-12-01', '2026-12-02', '2026-12-05'], newStreak(1));
  assert.equal(s.current, 1);
  assert.equal(s.freezes, 0);
  assert.equal(s.longest, 2);
});

test('freezes are not wasted when the streak is already 0', () => {
  let s = run(['2026-12-01']).s;
  s = evaluateThrough(s, '2026-12-03').state; // reset on 2 Dec, already 0 on 3 Dec
  s = addFreezes(s, 1);
  s = evaluateThrough(s, '2026-12-06').state;
  assert.equal(s.current, 0);
  assert.equal(s.freezes, 1);
});

test('the nightly job and a just-after-midnight check-in give the same result in either order', () => {
  const base = run(['2026-12-01', '2026-12-02']).s;
  // job first, then check-in at 00:01 on 3 Dec
  const a = recordCheckIn(evaluateThrough(base, '2026-12-02').state, at('2026-12-03', '00:01')).state;
  // check-in first, then the job (which must not re-evaluate 3 Dec)
  const b = evaluateThrough(recordCheckIn(base, at('2026-12-03', '00:01')).state, '2026-12-02').state;
  assert.equal(a.current, 3);
  assert.equal(b.current, 3);
});

test('running the nightly job twice is harmless', () => {
  const base = run(['2026-12-01']).s;
  const once = evaluateThrough(base, '2026-12-03', contextFor([false])).state;
  const twice = evaluateThrough(once, '2026-12-03', contextFor([false])).state;
  assert.deepEqual(twice, once);
});

test('comeback bonus within 24 hours of a reset, only once', () => {
  let s = run(['2026-12-01', '2026-12-02']).s;
  s = evaluateThrough(s, '2026-12-03').state; // reset effective 4 Dec 00:00 IST
  assert.equal(s.current, 0);
  const r = recordCheckIn(s, at('2026-12-04', '09:00'));
  assert.equal(r.comeback, true);
  const r2 = recordCheckIn(r.state, at('2026-12-05', '09:00'));
  assert.equal(r2.comeback, false);
});

test('no comeback bonus after 24 hours', () => {
  let s = run(['2026-12-01']).s;
  s = evaluateThrough(s, '2026-12-02').state; // reset effective 3 Dec 00:00
  const r = recordCheckIn(s, at('2026-12-04', '00:01'));
  assert.equal(r.comeback, false);
});

test('slow crops: a check-in every 2 days keeps the streak, 2 empty days do not', () => {
  const slow = contextFor([true, true]);
  const ok = run(['2026-12-01', '2026-12-03', '2026-12-05'], newStreak(), slow).s;
  assert.equal(ok.current, 3);
  const broken = run(['2026-12-01', '2026-12-04'], newStreak(), slow).s;
  assert.equal(broken.current, 1);
});

test('one fast plant among slow ones means daily check-ins are needed', () => {
  assert.equal(contextFor([true, false]).allowedGap, 1);
  assert.equal(contextFor([]).allowedGap, 1);
});

test('paused, rest and failure-grace days neither count nor break the streak', () => {
  const pause = planPause({ alreadyUsed: false, days: 3, startDay: '2026-12-03', today: '2026-12-02' });
  assert.ok(pause.ok);
  const ctx = contextFor([false], pause.ok ? pause.days : []);
  const { s } = run(['2026-12-01', '2026-12-02', '2026-12-06'], newStreak(), ctx);
  assert.equal(s.current, 3);
  const grace = contextFor([false], failureGraceDays('2026-12-02'));
  assert.equal(run(['2026-12-01', '2026-12-02', '2026-12-05'], newStreak(), grace).s.current, 3);
});

test('pause rules: max 3 days, once per crop, not in the past', () => {
  assert.deepEqual(planPause({ alreadyUsed: false, days: 4, startDay: '2026-12-03', today: '2026-12-02' }), { ok: false, reason: 'too_long' });
  assert.deepEqual(planPause({ alreadyUsed: true, days: 1, startDay: '2026-12-03', today: '2026-12-02' }), { ok: false, reason: 'used' });
  assert.deepEqual(planPause({ alreadyUsed: false, days: 1, startDay: '2026-12-01', today: '2026-12-02' }), { ok: false, reason: 'past' });
  assert.deepEqual(planPause({ alreadyUsed: false, days: 0, startDay: '2026-12-03', today: '2026-12-02' }), { ok: false, reason: 'invalid' });
});

test('streak at risk only when today would break it', () => {
  const s = run(['2026-12-01', '2026-12-02']).s;
  assert.equal(atRiskToday(s, at('2026-12-03', '20:00')), true);
  assert.equal(atRiskToday(s, at('2026-12-02', '20:00')), false); // already checked in today
  assert.equal(atRiskToday(newStreak(), at('2026-12-03', '20:00')), false); // nothing to lose
  assert.equal(atRiskToday(s, at('2026-12-03', '20:00'), contextFor([true])), false); // slow crop: one empty day is fine
});

test('offline snaps count for the capture day within 12 hours', () => {
  const cap = at('2026-12-01', '23:50');
  assert.deepEqual(acceptQueuedSnap(cap, at('2026-12-02', '06:00')), { ok: true, day: '2026-12-01' });
  assert.deepEqual(acceptQueuedSnap(cap, at('2026-12-02', '12:00')), { ok: false, reason: 'too_late' });
  assert.deepEqual(acceptQueuedSnap(at('2026-12-02', '10:00'), at('2026-12-02', '09:00')), { ok: false, reason: 'from_future' });
});

test('back-dated check-ins are refused', () => {
  const s = run(['2026-12-05']).s;
  assert.throws(() => recordCheckIn(s, at('2026-12-03')));
});

test('a long run across a month and a year boundary', () => {
  const days: DayKey[] = [];
  for (let i = 0; i < 40; i++) days.push(new Date(Date.UTC(2026, 11, 10 + i)).toISOString().slice(0, 10));
  const { s } = run(days);
  assert.equal(s.current, 40);
  assert.equal(s.lastCheckInDay, '2027-01-18');
});

test('a new account gets this month\'s Freeze even when the app asked for the streak before sign-up ended', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const s = createMockService({ latencyMs: 0, now: () => new Date('2027-01-02T02:00:00Z') });
  const early = await s.getStreakInfo(); // the sample account, settled for January first
  assert.ok(early.ok);
  const done = await s.completeOnboarding({ locale: 'en', nickname: 'Asha', reminderTime: '07:30', dob: '1995-05-05', role: 'grower', consents: { camera: true, location: true, notifications: true, storage: true } });
  assert.ok(done.ok);
  const info = await s.getStreakInfo();
  assert.ok(info.ok);
  if (info.ok) assert.equal(info.data.streak.freezes, 1);
});
