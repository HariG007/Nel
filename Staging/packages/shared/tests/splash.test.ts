import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SPLASH_MS, splashBonusOpen, splashMax, splashReward, splashSchedule, splashScore, splashStage, splashTimingOk,
} from '../src/domain/splash.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('schedule: the same seed gives the same drops; drops land in time, get quicker, never stack', () => {
  const a = splashSchedule('round-1');
  assert.deepEqual(a, splashSchedule('round-1'));
  assert.notDeepEqual(a, splashSchedule('round-2'));
  assert.ok(a.length >= 35 && a.length <= 60, `drops: ${a.length}`);
  for (const d of a) {
    assert.ok(d.at + d.fall <= SPLASH_MS);
    assert.ok(d.x >= 0.05 && d.x <= 0.95);
  }
  assert.ok(a[0]!.fall > a.at(-1)!.fall);
  for (let i = 1; i < a.length; i++) assert.ok(Math.abs(a[i]!.x - a[i - 1]!.x) >= 0.08);
  assert.ok(a.some((d) => d.golden));
  assert.ok(splashMax(a) >= a.length);
});

test('score: golden drops count 3, each drop once, unknown ids void the round', () => {
  const s = splashSchedule('round-1');
  const gold = s.find((d) => d.golden)!;
  const plain = s.find((d) => !d.golden)!;
  assert.deepEqual(splashScore(s, [gold.id, plain.id]), { score: 4, drops: 1, golden: 1, valid: true });
  assert.equal(splashScore(s, [plain.id, plain.id]).valid, false);
  assert.equal(splashScore(s, [9999]).valid, false);
  assert.equal(splashScore(s, []).score, 0);
});

test('bonus: 1 XP a point up to 25, credits at 5, 15 and 30; once a day; rounds must run 30 s', () => {
  assert.deepEqual(splashReward(0), { xp: 0, credits: 0 });
  assert.deepEqual(splashReward(7), { xp: 7, credits: 1 });
  assert.deepEqual(splashReward(18), { xp: 18, credits: 3 });
  assert.deepEqual(splashReward(44), { xp: 25, credits: 5 });
  assert.equal(splashBonusOpen(null, '2026-12-22'), true);
  assert.equal(splashBonusOpen('2026-12-22', '2026-12-22'), false);
  assert.equal(splashBonusOpen('2026-12-21', '2026-12-22'), true);
  assert.equal(splashTimingOk(0, 30_000), true);
  assert.equal(splashTimingOk(0, 20_000), false);
  assert.equal(splashTimingOk(0, 45_000, 15_000), true);
  assert.equal(splashTimingOk(0, 40_000, 15_000), false);
  assert.equal(splashTimingOk(0, 11 * 60_000), false);
  assert.deepEqual([0, 4, 5, 12, 22, 40].map(splashStage), [0, 0, 1, 2, 3, 4]);
});

test('service: a round scores on the server, the bonus is paid once a day, the best is kept', async () => {
  let now = new Date('2026-12-22T06:30:00.000Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const before = await s.getMe();
  const hub = await s.getGames();
  assert.ok(hub.ok && hub.data.splash.bonusOpen && hub.data.soon.length === 3);
  const r = await s.startSplash();
  assert.ok(r.ok);
  if (!r.ok || !before.ok) return;
  const sched = splashSchedule(r.data.seed);
  const caught = sched.slice(0, 20).map((d) => d.id);
  const expected = splashScore(sched, caught).score;
  // Too quick: not counted.
  now = new Date(now.getTime() + 10_000);
  const early = await s.finishSplash(r.data.roundId, caught, 0);
  assert.ok(!early.ok);
  const r2 = await s.startSplash();
  assert.ok(r2.ok);
  if (!r2.ok) return;
  const c2 = splashSchedule(r2.data.seed).slice(0, 20).map((d) => d.id);
  now = new Date(now.getTime() + 31_000);
  const done = await s.finishSplash(r2.data.roundId, c2, 0);
  assert.ok(done.ok);
  if (!done.ok) return;
  assert.ok(done.data.reward && done.data.reward.xp === Math.min(25, done.data.score));
  assert.equal(done.data.newBest, true);
  const again = await s.finishSplash(r2.data.roundId, c2, 0);
  assert.ok(!again.ok); // a round counts once
  // A round that scores 0 never uses the bonus (checked on a fresh account below).
  const r3 = await s.startSplash();
  assert.ok(r3.ok);
  if (!r3.ok) return;
  now = new Date(now.getTime() + 31_000);
  const second = await s.finishSplash(r3.data.roundId, [], 0);
  assert.ok(second.ok && second.data.reward === null && second.data.best === done.data.score);
  const after = await s.getMe();
  assert.ok(after.ok && after.data.xp === before.data.xp + done.data.reward.xp);
  assert.ok(after.ok && after.data.credits === before.data.credits + done.data.reward.credits);
  const hub2 = await s.getGames();
  assert.ok(hub2.ok && !hub2.data.splash.bonusOpen && hub2.data.splash.plays === 2);
  void expected;
  const fresh = createMockService({ latencyMs: 0, now: () => now });
  const z = await fresh.startSplash();
  if (z.ok) {
    now = new Date(now.getTime() + 31_000);
    const zero = await fresh.finishSplash(z.data.roundId, [], 0);
    assert.ok(zero.ok && zero.data.reward === null);
    const still = await fresh.getGames();
    assert.ok(still.ok && still.data.splash.bonusOpen);
  }
  // Interest in a teaser counts once.
  const i1 = await s.recordInterest('game', 'spot');
  const i2 = await s.recordInterest('game', 'spot');
  assert.ok(i1.ok && i1.data.counted && i2.ok && !i2.data.counted);
});
