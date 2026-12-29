import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, firstMonth, STREAK_LOG_DAYS, streakDayState, streakFlame, streakMonth, streakThisWeek, type StreakLog } from '../src/index.ts';

// The streak calendar (founder, 27 Dec 2026). 27 Dec 2026 is a Sunday; 1 Dec 2026 is a Tuesday.
const TODAY = '2026-12-27';
const LOG: StreakLog = {
  done: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-26'],
  frozen: ['2026-12-04'],
  paused: ['2026-12-06', '2026-12-07'],
  since: '2026-12-01',
};

test('a month starts on its weekday, Monday first, with empty slots around it', () => {
  const m = streakMonth({ month: '2026-12', today: TODAY, log: LOG });
  assert.equal(m.weeks[0]![0], null); // Monday 30 Nov is not December
  assert.equal(m.weeks[0]![1]?.day, '2026-12-01'); // Tuesday
  assert.equal(m.weeks.length, 5);
  assert.ok(m.weeks.every((w) => w.length === 7));
  assert.equal(m.weeks.flat().filter(Boolean).length, 31);
  assert.equal(m.weeks.at(-1)!.filter(Boolean).length, 4); // 28 to 31
});

test('each day says how it went: snap first, then Freeze, then pause; today and the days to come apart', () => {
  const m = streakMonth({ month: '2026-12', today: TODAY, log: LOG });
  const at = (d: number) => m.weeks.flat().find((c) => c?.date === d)!;
  assert.equal(at(1).state, 'done');
  assert.equal(at(4).state, 'frozen');
  assert.equal(at(6).state, 'paused');
  assert.equal(at(11).state, 'missed');
  assert.equal(at(26).state, 'done');
  assert.equal(at(27).state, 'today');
  assert.equal(at(27).today, true);
  assert.equal(at(28).state, 'future');
  assert.deepEqual(m.counts, { done: 8, frozen: 1, repaired: 0, paused: 2, missed: 15 });
});

test('today snapped is done, and a Freeze or pause on today protects it', () => {
  const sets = (o: Partial<Record<'done' | 'frozen' | 'paused', string[]>>) => ({ done: new Set(o.done ?? []), frozen: new Set(o.frozen ?? []), paused: new Set(o.paused ?? []) });
  assert.equal(streakDayState(TODAY, TODAY, sets({ done: [TODAY] }), '2026-12-01'), 'done');
  assert.equal(streakDayState(TODAY, TODAY, sets({ frozen: [TODAY] }), '2026-12-01'), 'frozen');
  assert.equal(streakDayState(TODAY, TODAY, sets({ paused: [TODAY] }), '2026-12-01'), 'paused');
  assert.equal(streakDayState(TODAY, TODAY, sets({}), null), 'today');
  // Before the first snap there is nothing to call missed.
  assert.equal(streakDayState('2026-11-20', TODAY, sets({}), '2026-12-01'), 'before');
  assert.equal(streakDayState('2026-11-20', TODAY, sets({}), null), 'before');
});

test('days that kept the streak join into bands within a week; a lone day stays a circle', () => {
  const m = streakMonth({ month: '2026-12', today: TODAY, log: LOG });
  // Week 1: Tue 1 to Sun 6 kept (snap, snap, snap, Freeze, snap, pause): columns 1 to 6.
  assert.deepEqual(m.runs[0], [[1, 6]]);
  // Week 2: Mon 7 (pause) to Thu 10 (snap): columns 0 to 3.
  assert.deepEqual(m.runs[1], [[0, 3]]);
  // Week 4: Sat 26 alone; today (Sun 27) is not snapped yet, so no band.
  assert.deepEqual(m.runs[3], []);
});

test('the calendar goes back to the first snap month and forward to this month, no further', () => {
  const dec = streakMonth({ month: '2026-12', today: TODAY, log: LOG });
  assert.equal(dec.prev, null);
  assert.equal(dec.next, null);
  const long: StreakLog = { ...LOG, since: '2026-10-14' };
  const nov = streakMonth({ month: '2026-11', today: TODAY, log: long });
  assert.equal(nov.prev, '2026-10');
  assert.equal(nov.next, '2026-12');
  assert.equal(streakMonth({ month: '2026-10', today: TODAY, log: long }).prev, null);
});

test('a month out of range or malformed is clamped, never empty or in the future', () => {
  const long: StreakLog = { ...LOG, since: '2026-10-14' };
  assert.equal(streakMonth({ month: '2027-03', today: TODAY, log: long }).month, '2026-12');
  assert.equal(streakMonth({ month: '2019-01', today: TODAY, log: long }).month, '2026-10');
  assert.equal(streakMonth({ month: 'nonsense', today: TODAY, log: long }).month, '2026-12');
  assert.equal(streakMonth({ month: '2026-13', today: TODAY, log: long }).month, '2026-12');
  // A first snap older than the server keeps is floored to its window.
  assert.equal(firstMonth({ ...LOG, since: '2020-01-01' }, TODAY), '2025-11');
  assert.ok(STREAK_LOG_DAYS >= 365);
  // No snap yet: only this month.
  const none = streakMonth({ month: '2026-12', today: TODAY, log: { done: [], frozen: [], paused: [], since: null } });
  assert.equal(none.prev, null);
  assert.ok(none.weeks.flat().every((c) => !c || c.state === 'before' || c.state === 'today' || c.state === 'future'));
});

test('months add across years', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addMonths('2026-03', -14), '2025-01');
});

test('this week runs Monday to Sunday with today in it', () => {
  const w = streakThisWeek({ today: TODAY, log: LOG });
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0]!.day, '2026-12-21');
  assert.equal(w.days[6]!.day, TODAY);
  assert.equal(w.days[6]!.today, true);
  assert.equal(w.days[5]!.state, 'done');
  assert.equal(w.days[0]!.state, 'missed');
  // Leap day and a year turn.
  assert.equal(streakThisWeek({ today: '2028-02-29', log: LOG }).days[0]!.day, '2028-02-28');
  assert.equal(streakThisWeek({ today: '2027-01-01', log: LOG }).days[0]!.day, '2026-12-28');
});

test('the Garden pill lights once today is safe, rests on a protected day, waits otherwise', () => {
  assert.equal(streakFlame({ current: 4, snappedToday: true, protectedToday: false }), 'lit');
  assert.equal(streakFlame({ current: 4, snappedToday: false, protectedToday: true }), 'resting');
  assert.equal(streakFlame({ current: 4, snappedToday: false, protectedToday: false }), 'waiting');
  assert.equal(streakFlame({ current: 0, snappedToday: false, protectedToday: false }), 'out');
  assert.equal(streakFlame({ current: 0, snappedToday: true, protectedToday: false }), 'lit');
});
