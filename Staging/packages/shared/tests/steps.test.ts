import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP_ACTIONS, STEP_RULES, newlyOpen, readSteps, stepLock, stepOpen, type StepProgress } from '../src/domain/steps.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const fresh: StepProgress = { all: false, snaps: 0, harvests: 0, longestStreak: 0 };
const at = (snaps: number, more: Partial<StepProgress> = {}): StepProgress => ({ ...fresh, snaps, ...more });

test('a new grower: every step is closed, and each says why', () => {
  for (const a of STEP_ACTIONS) assert.equal(stepOpen(a, fresh), false, a);
  assert.deepEqual(stepLock('cheer', fresh)?.badge, { kind: 'firstSnap' });
  assert.deepEqual(stepLock('follow', fresh)?.badge, { kind: 'firstSnap' });
  assert.deepEqual(stepLock('spend', fresh)?.badge, { kind: 'moreSnaps', n: 3 });
  assert.deepEqual(stepLock('play', at(2))?.badge, { kind: 'moreSnaps', n: 3 });
  assert.deepEqual(stepLock('board', at(9))?.badge, { kind: 'harvest' });
});

test('steps open at their counts, and never before', () => {
  assert.equal(stepOpen('cheer', at(1)), true);
  assert.equal(stepOpen('spend', at(2)), false);
  assert.equal(stepOpen('spend', at(3)), true);
  assert.equal(stepOpen('play', at(4)), false);
  assert.equal(stepOpen('play', at(5)), true);
  assert.equal(stepOpen('board', at(30)), false);
  assert.equal(stepOpen('board', at(0, { harvests: 1 })), true);
  assert.equal(stepOpen('board', at(0, { longestStreak: STEP_RULES.board && 7 })), true);
  assert.equal(stepOpen('board', at(0, { longestStreak: 6 })), false);
  for (const a of STEP_ACTIONS) assert.equal(stepLock(a, at(99, { harvests: 1 })), null, a);
});

test('the badge never asks for zero or fewer snaps', () => {
  for (let s = 0; s < 6; s++) for (const a of ['spend', 'play'] as const) {
    const l = stepLock(a, at(s));
    if (l && l.badge.kind === 'moreSnaps') assert.ok(l.badge.n >= 1);
  }
});

test('reading the account: watchers, older servers and broken readings leave everything open', () => {
  assert.equal(readSteps(undefined).all, true);
  assert.equal(readSteps({ role: 'watcher', steps: fresh }).all, true);
  assert.equal(readSteps({ role: 'grower' }).all, true);
  assert.equal(readSteps({ role: 'grower', steps: 'nope' }).all, true);
  assert.equal(readSteps({ role: 'grower', steps: { all: 'no' } }).all, true);
  const r = readSteps({ role: 'grower', steps: { all: false, snaps: -4, harvests: Number.NaN, longestStreak: 2.9 }, harvests: 1, streak: { longest: 5 } });
  assert.deepEqual(r, { all: false, snaps: 0, harvests: 1, longestStreak: 5 });
  assert.equal(readSteps({ role: 'grower', steps: { all: false, snaps: 1e12 } }).snaps, 100_000);
});

test('what opened between two readings', () => {
  assert.deepEqual(newlyOpen(fresh, at(1)), ['cheer', 'follow']);
  assert.deepEqual(newlyOpen(at(2), at(3)), ['spend']);
  assert.deepEqual(newlyOpen(at(3), at(3)), []);
  assert.deepEqual(newlyOpen(fresh, { ...fresh, all: true }), [...STEP_ACTIONS]);
});

test('the sample server refuses a locked step and allows it once open', async () => {
  const s = createMockService();
  const me0 = await s.getMe();
  assert.ok(me0.ok && me0.data.steps?.all === true, 'the sample account is past the steps');
  s.devSteps('new');
  const me = await s.getMe();
  assert.ok(me.ok && me.data.steps?.all === false && me.data.steps.snaps === 0);
  const play = await s.startSplash();
  assert.ok(!play.ok && play.error.kind === 'forbidden' && play.error.code === 'step_locked:play');
  s.devSteps(5);
  const again = await s.startSplash();
  assert.ok(again.ok, 'five snaps open the game');
  s.devSteps('all');
  const all = await s.getMe();
  assert.ok(all.ok && all.data.steps?.all === true);
});
