import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGE_RULES, badgeShelf, cheersInWeek, newlyEarned, streakNote, sunriseCheers, type BadgeStats } from '../src/domain/badges.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const zero: BadgeStats = { growerStreakBest: 0, watcherStreakBest: 0, sprouts: 0, harvests: 0, failedLogged: 0, weekCheers: 0, sunriseCheers: 0, harvestsWatched: 0, rescues: 0, helpfulTips: 0 };

test('the PRD 6.4 watcher badges and the grower milestones, each with its goal', () => {
  const goal = Object.fromEntries(BADGE_RULES.map((r) => [r.id, r.goal]));
  assert.deepEqual(goal, {
    first_sprout: 1, week_warrior: 7, first_harvest: 1, brave_sower: 1,
    sprout_scout: 3, garden_guardian: 7, green_30: 30, mist_captain: 30, sunrise_cheerer: 5, harvest_witness: 5,
    rescue_hero: 1, plant_medic: 3,
  });
  assert.equal(new Set(BADGE_RULES.map((r) => r.id)).size, BADGE_RULES.length);
});

test('shelf: earned first (newest first), then under way (closest first), then not started', () => {
  const shelf = badgeShelf(
    { ...zero, watcherStreakBest: 5, growerStreakBest: 6, weekCheers: 11, sunriseCheers: 2, sprouts: 1 },
    { sprout_scout: '2026-12-04T03:00:00.000Z', first_sprout: '2026-12-10T03:00:00.000Z' },
  );
  assert.deepEqual(shelf.items.map((b) => b.id).slice(0, 2), ['first_sprout', 'sprout_scout']);
  // Under way: week warrior 6/7, garden guardian 5/7, sunrise 2/5, mist 11/30, green 30 5/30.
  assert.deepEqual(shelf.items.filter((b) => !b.earned && b.value > 0).map((b) => b.id), ['week_warrior', 'garden_guardian', 'sunrise_cheerer', 'mist_captain', 'green_30']);
  assert.deepEqual(shelf.items.slice(-5).map((b) => b.id), ['first_harvest', 'brave_sower', 'harvest_witness', 'rescue_hero', 'plant_medic']);
  assert.equal(shelf.earned, 2);
  assert.equal(shelf.total, BADGE_RULES.length);
  const ww = shelf.items.find((b) => b.id === 'week_warrior');
  assert.deepEqual(ww && { value: ww.value, goal: ww.goal, earned: ww.earned }, { value: 6, goal: 7, earned: false });
});

test('a reached goal counts as earned; a recorded badge stays earned after the streak breaks', () => {
  const reached = badgeShelf({ ...zero, harvests: 3 });
  const fh = reached.items.find((b) => b.id === 'first_harvest');
  assert.deepEqual(fh && { earned: fh.earned, value: fh.value, progress: fh.progress, earnedAt: fh.earnedAt }, { earned: true, value: 1, progress: 1, earnedAt: null });
  const kept = badgeShelf({ ...zero, watcherStreakBest: 0 }, { garden_guardian: '2026-11-01T03:00:00.000Z' });
  assert.equal(kept.items.find((b) => b.id === 'garden_guardian')?.earned, true);
  assert.equal(kept.items.find((b) => b.id === 'garden_guardian')?.value, 7);
});

test('bad numbers never break the shelf', () => {
  const shelf = badgeShelf({ ...zero, weekCheers: -4, sunriseCheers: Number.NaN, watcherStreakBest: 2.9 });
  assert.equal(shelf.earned, 0);
  assert.ok(shelf.items.every((b) => b.progress >= 0 && b.progress <= 1));
  assert.equal(shelf.items.find((b) => b.id === 'sprout_scout')?.value, 2);
});

test('newly earned: goals reached but not recorded yet', () => {
  assert.deepEqual(newlyEarned({ ...zero, watcherStreakBest: 7 }, new Set(['sprout_scout'])), ['garden_guardian']);
  assert.deepEqual(newlyEarned(zero, new Set()), []);
});

test('Mist Captain counts the 7 IST days ending today; Sunrise Cheerer counts cheers before 10 am IST', () => {
  const now = new Date('2026-12-13T12:00:00.000Z'); // 5:30 pm IST, 13 Dec
  const at = (iso: string) => new Date(iso);
  const times = [
    at('2026-12-13T04:00:00.000Z'), // 9:30 am IST today: sunrise
    at('2026-12-07T00:30:00.000Z'), // 6:00 am IST, 7 Dec: day 7 of the window, sunrise
    at('2026-12-06T18:29:00.000Z'), // 11:59 pm IST, 6 Dec: outside the window
    at('2026-12-12T04:30:00.000Z'), // 10:00 am IST: not before 10
  ];
  assert.equal(cheersInWeek(times, now), 3);
  assert.equal(sunriseCheers(times), 2);
});

test('streak note: best yet, the best so far, or nothing; zero is never a best', () => {
  assert.deepEqual(streakNote({ current: 0, longest: 0 }), { kind: 'none' });
  assert.deepEqual(streakNote({ current: 6, longest: 6 }), { kind: 'best_yet' });
  assert.deepEqual(streakNote({ current: 4, longest: 6 }), { kind: 'best', days: 6 });
  assert.deepEqual(streakNote({ current: 0, longest: 9 }), { kind: 'best', days: 9 });
  // A longest behind the current (stale data) is read as the current.
  assert.deepEqual(streakNote({ current: 8, longest: 5 }), { kind: 'best_yet' });
});

test('service: the badge shelf follows the account, and a new account starts with none', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-13T02:00:00.000Z') });
  const shelf = await s.getBadges();
  assert.ok(shelf.ok);
  if (!shelf.ok) return;
  assert.ok(shelf.data.items.find((b) => b.id === 'sprout_scout')?.earned);
  const me = await s.getMe();
  assert.ok(me.ok && me.data.plantsGrown >= 1);
  // Every earned badge is on the account too.
  assert.ok(me.ok && shelf.data.items.filter((b) => b.earned).every((b) => me.data.badges.includes(b.id)));
  const fresh = await s.completeOnboarding({ locale: 'en', nickname: 'Asha', reminderTime: '07:30', dob: '1995-05-05', role: 'watcher', consents: { camera: false, location: true, notifications: true, storage: true } });
  assert.ok(fresh.ok);
  const after = await s.getBadges();
  assert.ok(after.ok && after.data.earned === 0 && after.data.items.every((b) => b.value === 0));
});
