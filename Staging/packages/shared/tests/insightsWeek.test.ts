import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  careWeek, clamp100, scoreBand, clampWeekLimits, gardenScore, meanHealth, parseMyWeek, readyWindow, scoreParts, weekOf, WEEK_DEFAULTS,
  type CareRecord, type HistoryMark,
} from '../src/domain/myInsights.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const THU = '2026-12-31'; // a Thursday in IST

test('score parts always add up to the score, with no floating-point drift', () => {
  assert.deepEqual(scoreParts({ consistency: 87, health: 84, morning: 88 }).map((p) => p.points), [43, 25, 18]);
  assert.equal(gardenScore({ consistency: 87, health: 84, morning: 88 }), 86);
  for (let c = 0; c <= 100; c += 7) for (let h = 0; h <= 100; h += 9) for (let m = 0; m <= 100; m += 11) {
    const parts = scoreParts({ consistency: c, health: h, morning: m });
    assert.equal(parts.reduce((a, p) => a + p.points, 0), gardenScore({ consistency: c, health: h, morning: m }), `${c}/${h}/${m}`);
    assert.ok(parts.every((p) => p.points >= 0));
  }
  assert.equal(gardenScore({ consistency: 90, health: 90, morning: 90 }), 90); // 0.3 × 90 drifts in floats; tenths do not
});

test('bad numbers never become NaN: clamp100 and the score treat them as 0', () => {
  assert.equal(clamp100(Number.NaN), 0);
  assert.equal(clamp100(Infinity), 0);
  assert.equal(clamp100('80'), 0);
  assert.equal(clamp100(140), 100);
  assert.equal(gardenScore({ consistency: Number.NaN, health: 100, morning: 100 }), 50);
});

test('the week runs Monday to Sunday in IST, across the new year', () => {
  assert.deepEqual(weekOf(THU), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(weekOf('2026-12-28')[0], '2026-12-28');
  assert.equal(weekOf('2027-01-03')[6], '2027-01-03');
});

const marks: Record<string, HistoryMark> = { '2026-12-28': 'counted', '2026-12-29': 'counted', '2026-12-30': 'missed' };
const rec = (day: string, task: string, done: boolean, growId = 'g1'): CareRecord => ({ growId, day, task, done });

test('care this week: past days judge the status, today shows what is left, duplicates count once', () => {
  const w = careWeek({
    today: THU, marks, snapDueToday: true,
    checkIns: [{ day: '2026-12-28', health: 80 }, { day: '2026-12-28', health: 91 }, { day: '2026-12-29', health: 90 }],
    care: [
      rec('2026-12-28', 'mist', true), rec('2026-12-28', 'mist', false), // the same step twice: one item, done
      rec('2026-12-29', 'light', true), rec('2026-12-30', 'water', true),
      rec(THU, 'mist', false), // today, not yet: due, not judged
      rec('2027-01-01', 'mist', false), // future: ignored
      rec('2026-12-29', 'teleport', true), // unknown step: left out, not miscounted
    ],
  });
  assert.deepEqual(w.days.map((d) => d.mark), ['counted', 'counted', 'missed', 'none', 'future', 'future', 'future']);
  assert.deepEqual(w.groups, [
    { key: 'snap', done: 2, due: 4 }, { key: 'water', done: 2, due: 3 }, { key: 'light', done: 1, due: 1 }, { key: 'harvest', done: 0, due: 0 },
  ]);
  assert.equal(w.done, 5);
  assert.equal(w.due, 8);
  // Before today: snaps 2 of 3, care 3 of 3 → 5 of 6 = 83% → on track.
  assert.equal(w.status, 'on_track');
  assert.equal(w.days[0]!.health, 86); // the mean of 80 and 91, rounded
  assert.equal(w.days[3]!.health, null);
  assert.equal(w.best, 1); // 90 beats 86
  assert.equal(w.avg, 88); // (86 + 90) / 2: empty days are not zeros
});

test('status edges are exact: 80% is on track, just under is slipping, a fresh week is starting', () => {
  const steps = (done: number, total: number) => Array.from({ length: total }, (_, k) => rec('2026-12-29', 'mist', k < done, `g${k}`));
  const at = (done: number, total: number) => careWeek({ today: THU, marks: {}, snapDueToday: false, checkIns: [], care: steps(done, total) }).status;
  assert.equal(at(8, 10), 'on_track');
  assert.equal(at(79, 100), 'slipping');
  assert.equal(at(5, 10), 'slipping');
  assert.equal(at(49, 100), 'behind');
  assert.equal(careWeek({ today: '2026-12-28', marks: {}, snapDueToday: true, checkIns: [], care: [] }).status, 'starting');
  assert.equal(careWeek({ today: THU, marks: {}, snapDueToday: true, checkIns: [], care: steps(1, 2), limits: { onTrackPct: 50, slippingPct: 20 } }).status, 'on_track');
});

test('ties for the best day go to the latest; paused days are not due; frozen days are due and not done', () => {
  const w = careWeek({
    today: THU, marks: { '2026-12-28': 'paused', '2026-12-29': 'frozen', '2026-12-30': 'counted' }, snapDueToday: false,
    checkIns: [{ day: '2026-12-30', health: 85 }, { day: THU, health: 85 }], care: [],
  });
  assert.deepEqual(w.groups[0], { key: 'snap', done: 1, due: 2 });
  assert.equal(w.best, 3);
});

test('server limits are used only when they make sense', () => {
  assert.deepEqual(clampWeekLimits(null), { ...WEEK_DEFAULTS });
  assert.deepEqual(clampWeekLimits({ onTrackPct: 90, slippingPct: 60 }), { onTrackPct: 90, slippingPct: 60 });
  assert.deepEqual(clampWeekLimits({ onTrackPct: 40, slippingPct: 70 }), { onTrackPct: 40, slippingPct: 39 });
  assert.deepEqual(clampWeekLimits({ onTrackPct: 120.5, slippingPct: '9' }), { ...WEEK_DEFAULTS });
});

test('the week from a server is read without trusting it', () => {
  const good = careWeek({ today: THU, marks, snapDueToday: true, checkIns: [{ day: '2026-12-29', health: 90 }], care: [] });
  assert.deepEqual(parseMyWeek(JSON.parse(JSON.stringify(good))), good);
  assert.equal(parseMyWeek({ ...good, days: good.days.slice(1) }), null);
  assert.equal(parseMyWeek({ ...good, days: [...good.days.slice(1), { day: '31/12/2026' }] }), null);
  assert.equal(parseMyWeek('<script>'), null);
  const odd = parseMyWeek({
    ...good,
    days: good.days.map((d, n) => (n === 0 ? { ...d, health: 400, mark: 'weird' } : d)),
    groups: [{ key: 'snap', done: 9, due: 3 }, { key: 'snap', done: 1, due: 1 }, { key: 'dance', done: 1, due: 1 }, { key: 'water', done: -1, due: 2 }],
    status: 'great', best: 5,
  })!;
  assert.equal(odd.days[0]!.health, 100);
  assert.equal(odd.days[0]!.mark, 'none');
  assert.deepEqual(odd.groups, [{ key: 'snap', done: 3, due: 3 }]);
  assert.equal(odd.done, 3);
  assert.equal(odd.status, 'starting');
  assert.equal(odd.best, null); // day 5 has no snap
});

test('ready window: a range of dates from the guide cycle, never in the past', () => {
  assert.deepEqual(readyWindow('mustard', 5, THU), { from: '2027-01-02', to: '2027-01-05' }); // mustard: 7 to 10 days
  assert.deepEqual(readyWindow('mustard', 12, THU), { from: THU, to: THU });
  assert.deepEqual(readyWindow('mustard', Number.NaN, THU), { from: '2027-01-06', to: '2027-01-09' });
  assert.equal(meanHealth([80, Number.NaN, 91]), 86);
  assert.equal(meanHealth([]), null);
});

test('the preview service fills the week and the plants', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-31T05:30:00.000Z') });
  const r = await s.getMyInsights('30d');
  assert.ok(r.ok);
  if (!r.ok) return;
  const w = r.data.week!;
  assert.equal(w.days.length, 7);
  assert.equal(w.days[3]!.isToday, true);
  assert.ok(w.groups.every((g) => g.done <= g.due));
  assert.ok(w.days.slice(4).every((d) => d.mark === 'future' && d.health === null));
  assert.ok(r.data.plants.every((p) => p.ready && p.ready.from <= p.ready.to));
  assert.deepEqual(parseMyWeek(JSON.parse(JSON.stringify(w))), w);
});

test('score words: edges belong to the higher band', () => {
  assert.deepEqual([0, 49, 50, 69, 70, 84, 85, 100, Number.NaN].map(scoreBand), ['low', 'low', 'fair', 'fair', 'good', 'good', 'great', 'great', 'low']);
});
