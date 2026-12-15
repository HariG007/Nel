import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapDays, defaultPair, pickPair, timelapseDays, sliderAt, stepSlider, COMPARE_START } from '../src/domain/compare.ts';
import { REEL_MAX } from '../src/domain/harvest.ts';

const days = [
  { day: 1, outcome: 'pass' }, { day: 2, outcome: 'soft_pass' }, { day: 3, outcome: 'missed' }, { day: 4, outcome: 'frozen' },
  { day: 5, outcome: 'review' }, { day: 6, outcome: 'pass' }, { day: 7, outcome: 'upcoming' }, { day: 8, outcome: 'paused' },
];

test('only days with a counted snap can be compared', () => {
  assert.deepEqual(snapDays(days), [1, 2, 5, 6]);
  assert.deepEqual(snapDays([]), []);
});

test('Day 1 against the latest snap by default; nothing until there are two', () => {
  assert.deepEqual(defaultPair([1, 2, 5, 6]), { from: 1, to: 6 });
  assert.equal(defaultPair([1]), null);
  assert.equal(defaultPair([]), null);
});

test('the earlier day always stays before the later day', () => {
  const snaps = [1, 2, 5, 6];
  assert.deepEqual(pickPair(snaps, { from: 1, to: 6 }, 'from', 2), { from: 2, to: 6 });
  assert.deepEqual(pickPair(snaps, { from: 1, to: 5 }, 'from', 5), { from: 5, to: 6 });
  assert.deepEqual(pickPair(snaps, { from: 1, to: 6 }, 'from', 6), { from: 5, to: 6 });
  assert.deepEqual(pickPair(snaps, { from: 2, to: 6 }, 'to', 5), { from: 2, to: 5 });
  assert.deepEqual(pickPair(snaps, { from: 5, to: 6 }, 'to', 2), { from: 1, to: 2 });
  assert.deepEqual(pickPair(snaps, { from: 2, to: 6 }, 'to', 1), { from: 1, to: 2 });
  // A day without a snap changes nothing.
  assert.deepEqual(pickPair(snaps, { from: 1, to: 6 }, 'from', 3), { from: 1, to: 6 });
});

test('the timelapse plays the snaps between the two days, ends kept, at most REEL_MAX', () => {
  assert.deepEqual(timelapseDays([1, 2, 5, 6], { from: 2, to: 6 }), [2, 5, 6]);
  const long = Array.from({ length: 30 }, (_, i) => i + 1);
  const t = timelapseDays(long, { from: 1, to: 30 });
  assert.equal(t.length, REEL_MAX);
  assert.equal(t[0], 1);
  assert.equal(t[t.length - 1], 30);
});

test('the slider follows the finger inside the frame and steps evenly', () => {
  assert.equal(sliderAt(50, 200), 0.25);
  assert.equal(sliderAt(-10, 200), 0);
  assert.equal(sliderAt(260, 200), 1);
  assert.equal(sliderAt(10, 0), COMPARE_START);
  assert.equal(stepSlider(0.5, 1), 0.6);
  assert.equal(stepSlider(0.95, 1), 1);
  assert.equal(stepSlider(0.05, -1), 0);
  let v = 0;
  for (let i = 0; i < 10; i++) v = stepSlider(v, 1);
  assert.equal(v, 1);
});
