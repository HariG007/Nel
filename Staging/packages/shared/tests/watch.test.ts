import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEER_REACTIONS, formatIstClock, isOwnPost, watcherProgress } from '../src/domain/watch.ts';

test('Live badge clock is IST, 12-hour', () => {
  assert.equal(formatIstClock(new Date('2026-12-13T02:10:00Z')), '7:40 am');
  assert.equal(formatIstClock(new Date('2026-12-13T18:30:00Z')), '12:00 am'); // IST midnight
  assert.equal(formatIstClock(new Date('2026-12-13T06:30:00Z')), '12:00 pm');
  assert.equal(formatIstClock(new Date('2026-12-13T13:05:00Z')), '6:35 pm');
});

test('watcher progress counts distinct growers on the IST day, capped at the target', () => {
  const now = new Date('2026-12-13T06:00:00Z');
  const yesterday = new Date('2026-12-12T06:00:00Z');
  assert.deepEqual(watcherProgress([], now), { growers: 0, target: 3, done: false });
  const two = [{ growerId: 'a', at: now }, { growerId: 'a', at: now }, { growerId: 'b', at: now }, { growerId: 'c', at: yesterday }];
  assert.deepEqual(watcherProgress(two, now), { growers: 2, target: 3, done: false });
  const four = ['a', 'b', 'c', 'd'].map((growerId) => ({ growerId, at: now }));
  assert.deepEqual(watcherProgress(four, now), { growers: 3, target: 3, done: true });
  // A quiet day: only 2 growers posted, so 2 cheers keep the watcher streak (PRD 16.6).
  assert.deepEqual(watcherProgress(two, now, 2), { growers: 2, target: 2, done: true });
  assert.deepEqual(watcherProgress([], now, 0), { growers: 0, target: 1, done: false });
  // 23:50 IST on the 13th and 00:10 IST on the 14th are different days
  const late = new Date('2026-12-13T18:20:00Z');
  const early = new Date('2026-12-13T18:40:00Z');
  assert.equal(watcherProgress([{ growerId: 'a', at: late }], early).growers, 0);
});

test('own posts and reactions', () => {
  assert.equal(isOwnPost('u_me', 'u_me'), true);
  assert.equal(isOwnPost('u_karthik', 'u_me'), false);
  assert.deepEqual([...CHEER_REACTIONS], ['heart', 'adore', 'amazing', 'bravo', 'aww']);
});
