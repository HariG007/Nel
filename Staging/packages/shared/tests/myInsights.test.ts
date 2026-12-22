import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bestHour, calendarWeeks, compareFeeding, cumulative, harvestPace, hotWeatherDelta, longestRun, pct, perCheckIn, plusCardDue,
  weekdayCounts, weekdayOf, yieldTrend, type FinishedGrow,
} from '../src/domain/myInsights.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const NOW = new Date('2026-12-22T06:30:00.000Z'); // Tuesday 22 Dec, noon IST

const grow = (x: Partial<FinishedGrow>): FinishedGrow => ({
  growId: 'g', plantId: 'mustard', outcome: 'harvested', days: 8, endedOn: '2026-12-01', fertiliser: 'natural', amount: 'bowl', hotShare: 0, ...x,
});

test('calendar: Monday-first weeks ending this week, future and unrecorded days marked', () => {
  assert.equal(weekdayOf('2026-12-21'), 0); // Monday
  assert.equal(weekdayOf('2026-12-27'), 6); // Sunday
  const w = calendarWeeks({ '2026-12-21': 'counted', '2026-12-22': 'frozen', '2026-12-14': 'missed' }, '2026-12-22', 2);
  assert.equal(w.length, 2);
  assert.deepEqual(w[1], ['counted', 'frozen', 'future', 'future', 'future', 'future', 'future']);
  assert.deepEqual(w[0], ['missed', 'none', 'none', 'none', 'none', 'none', 'none']);
});

test('longest run: freezes and pauses keep it, a miss ends it', () => {
  assert.equal(longestRun(['counted', 'counted', 'frozen', 'counted', 'missed', 'counted']), 3);
  assert.equal(longestRun(['paused', 'paused']), 0);
  assert.equal(longestRun([]), 0);
});

test('rhythm: weekday counts, best hour needs a week of check-ins, ties go earlier', () => {
  assert.deepEqual(weekdayCounts(['2026-12-21', '2026-12-22', '2026-12-28']), [2, 1, 0, 0, 0, 0, 0]);
  assert.equal(bestHour([420, 430, 440, 450, 460, 470]), null);
  assert.deepEqual(bestHour([420, 430, 440, 480, 490, 500, 1200]), { hour: 7, share: 3 / 7 });
  assert.equal(bestHour([420, 430, 440, 480, 490, 500, 1200, 1210])?.hour, 7);
  assert.equal(pct(3, 4), 75);
  assert.equal(pct(1, 0), null);
});

test('harvest pace against the guide window, newest first; yields oldest first; failures have no pace', () => {
  const rows = harvestPace([
    grow({ growId: 'a', days: 6, endedOn: '2026-11-01' }), // mustard guide 7 to 10
    grow({ growId: 'b', days: 12, endedOn: '2026-12-01', amount: 'lots' }),
    grow({ growId: 'c', days: 9, endedOn: '2026-11-15', amount: 'little' }),
    grow({ growId: 'd', outcome: 'failed', days: 4, endedOn: '2026-12-10' }),
  ]);
  assert.deepEqual(rows.map((r) => [r.growId, r.pace]), [['b', 'late'], ['c', 'on_time'], ['a', 'early']]);
  assert.deepEqual(yieldTrend([grow({ endedOn: '2026-12-01', amount: 'lots' }), grow({ endedOn: '2026-11-01', amount: 'little' }), grow({ outcome: 'failed', amount: null })]), [1, 3]);
});

test('feeding comparison needs two ways with two grows each, and says how many more', () => {
  const none = compareFeeding([]);
  assert.equal(none.enough, false);
  assert.equal(!none.enough && none.need, 4);
  const one = compareFeeding([grow({ fertiliser: 'natural' }), grow({ fertiliser: 'natural' }), grow({ fertiliser: 'artificial' })]);
  assert.equal(!one.enough && one.need, 1);
  const two = compareFeeding([
    grow({ fertiliser: 'natural', days: 7 }), grow({ fertiliser: 'natural', days: 8 }),
    grow({ fertiliser: 'later', days: 10 }), grow({ fertiliser: 'later', days: 11 }), grow({ fertiliser: 'later', outcome: 'failed', days: 4 }),
  ]);
  assert.equal(two.enough, true);
  if (two.enough) {
    assert.equal(two.fastest, 'natural');
    const n = two.groups.find((g) => g.feeding === 'none')!;
    assert.equal(n.grows, 3);
    assert.equal(n.successPct, 67);
  }
});

test('weather pattern only with two hot and two mild harvests', () => {
  assert.equal(hotWeatherDelta([grow({ hotShare: 0.8 }), grow({ hotShare: 0 }), grow({ hotShare: 0 })]).delta, null);
  const d = hotWeatherDelta([grow({ hotShare: 0.8, days: 10 }), grow({ hotShare: 0.6, days: 10 }), grow({ hotShare: 0, days: 8 }), grow({ hotShare: 0.1, days: 8 })]);
  assert.equal(d.delta, 2);
});

test('small sums: cheers per check-in and running totals', () => {
  assert.equal(perCheckIn(10, 3), 3.3);
  assert.equal(perCheckIn(10, 0), 0);
  assert.deepEqual(cumulative([1, 2, -1], 10), [11, 13, 12]);
});

test('weekly Sprout+ card: once a week, never with Sprout+, a pending purchase, a streak at risk, or another card', () => {
  const base = { sub: 'free' as const, today: '2026-12-22', joinedOn: '2026-12-01', shownOn: null, dismissedOn: null, streakAtRisk: false, otherCard: false };
  assert.equal(plusCardDue(base), true);
  assert.equal(plusCardDue({ ...base, sub: 'trial' }), false);
  assert.equal(plusCardDue({ ...base, sub: 'pending' }), false);
  assert.equal(plusCardDue({ ...base, sub: 'billing_unavailable' }), false);
  assert.equal(plusCardDue({ ...base, streakAtRisk: true }), false);
  assert.equal(plusCardDue({ ...base, otherCard: true }), false);
  assert.equal(plusCardDue({ ...base, joinedOn: '2026-12-17' }), false); // first week
  assert.equal(plusCardDue({ ...base, joinedOn: '2026-12-15' }), true);
  assert.equal(plusCardDue({ ...base, shownOn: '2026-12-22' }), true); // stays for the day
  assert.equal(plusCardDue({ ...base, shownOn: '2026-12-22', dismissedOn: '2026-12-22' }), false);
  assert.equal(plusCardDue({ ...base, shownOn: '2026-12-18' }), false);
  assert.equal(plusCardDue({ ...base, shownOn: '2026-12-15' }), true);
  assert.equal(plusCardDue({ ...base, sub: 'expired', shownOn: '2026-12-15' }), true);
});

test('service: free sees the sample, Sprout+ sees their own; the card shows once a week', async () => {
  const s = createMockService({ latencyMs: 0, now: () => NOW });
  const free = await s.getMyInsights();
  assert.ok(free.ok);
  if (free.ok) {
    assert.equal(free.data.mode, 'preview');
    assert.equal(free.data.streak.weeks.length, 12);
    assert.ok(free.data.feeding?.enough);
  }
  s.devSetSub('active');
  const own = await s.getMyInsights();
  assert.ok(own.ok);
  if (own.ok) {
    assert.equal(own.data.mode, 'own');
    assert.equal(own.data.harvests, null); // no harvest yet
    assert.ok(own.data.rhythm && own.data.rhythm.byWeekday.reduce((a, b) => a + b, 0) > 0);
    assert.ok(own.data.streak.weeks.flat().includes('counted'));
    assert.equal(own.data.weather?.city, 'Bengaluru');
  }
  s.devSetSub('free');
  const card = await s.getPlusCard();
  assert.ok(card.ok && card.data?.shownOn === '2026-12-22');
  await s.dismissPlusCard();
  const gone = await s.getPlusCard();
  assert.ok(gone.ok && gone.data === null);
  s.devPollPrompt(true); // the poll card wins the day
  const s2 = createMockService({ latencyMs: 0, now: () => NOW });
  s2.devPollPrompt(true);
  const busy = await s2.getPlusCard();
  assert.ok(busy.ok && busy.data === null);
});
