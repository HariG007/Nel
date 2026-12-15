import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkInXp, levelFor, plantSlots, monthlyScore, rankBoard, streakBonusXp, type MonthStats } from '../src/domain/progression.ts';
import { canStartPlant, hasSproutPlus, canUse, subStatusCopy, type SubState } from '../src/domain/entitlement.ts';
import { grant, spend, adjust, balance, type LedgerEntry } from '../src/domain/credits.ts';
import { checkCheer, watcherStreakEarned, canPredict, canFollow, canReceiveFreezeGift } from '../src/domain/limits.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('XP: 50 per check-in, 100 in the Morning Window', () => {
  assert.equal(checkInXp(new Date('2026-12-13T02:00:00Z')), 100); // 7:30 IST
  assert.equal(checkInXp(new Date('2026-12-13T12:00:00Z')), 50); // 17:30 IST
  assert.equal(streakBonusXp(7), 100);
  assert.equal(streakBonusXp(6), 0);
});

test('levels and plant slots', () => {
  assert.equal(levelFor(0).name, 'Seedling');
  assert.equal(levelFor(499).n, 1);
  assert.equal(levelFor(500).name, 'Sprouter');
  assert.equal(levelFor(10000).nextAt, null);
  assert.equal(levelFor(-5).n, 1);
  assert.equal(levelFor(1000).progress, 0.5);
  assert.equal(plantSlots(0, 0), 2);
  assert.equal(plantSlots(0, 1), 3);
  assert.equal(plantSlots(1000, 0), 3);
  assert.equal(plantSlots(3000, 0), 4);
  assert.equal(plantSlots(6000, 9), 5);
});

const row = (userId: string, o: Partial<MonthStats> = {}): MonthStats => ({
  userId, harvests: 0, validCheckInDays: 0, completedPlantTypes: [], trustAverage: 80, longestStreak: 0, lastCheckInAt: null, ...o,
});

test('monthly score: check-in days capped at 30, only launch plants count for the type bonus', () => {
  assert.equal(monthlyScore(row('a', { harvests: 2, validCheckInDays: 45, completedPlantTypes: ['mustard', 'mustard', 'tulsi'], trustAverage: 95 })), 20 + 30 + 5 + 10);
  assert.equal(monthlyScore(row('b', { trustAverage: 140 })), 10);
});

test('ranking tie-breakers and shared ranks', () => {
  const board = rankBoard([
    row('late', { harvests: 1, validCheckInDays: 10, longestStreak: 5, lastCheckInAt: new Date('2026-12-20T05:00:00Z') }),
    row('early', { harvests: 1, validCheckInDays: 10, longestStreak: 5, lastCheckInAt: new Date('2026-12-19T05:00:00Z') }),
    row('streak', { harvests: 1, validCheckInDays: 10, longestStreak: 9 }),
    row('twinA', { validCheckInDays: 3 }),
    row('twinB', { validCheckInDays: 3 }),
  ]);
  assert.deepEqual(board.map((r) => r.userId), ['streak', 'early', 'late', 'twinA', 'twinB']);
  assert.deepEqual(board.map((r) => r.rank), [1, 2, 3, 4, 4]);
});

test('plant unlocks: free path, earned, Sprout+, and lapse rules', () => {
  const free = { xp: 240, harvests: 0, permanent: [], sub: 'free' as SubState };
  assert.deepEqual(canStartPlant('mustard', free), { allowed: true, via: 'launch' });
  assert.deepEqual(canStartPlant('chilli', free), { allowed: false, reason: 'locked', freePath: '1,500 XP or 3 harvests', creditCost: 250 });
  assert.deepEqual(canStartPlant('okra', free), { allowed: false, reason: 'locked', freePath: '3,000 XP', creditCost: 500 });
  assert.deepEqual(canStartPlant('tulsi', { ...free, harvests: 1 }), { allowed: true, via: 'earned' });
  assert.deepEqual(canStartPlant('curry', { ...free, sub: 'trial' }), { allowed: true, via: 'sprout_plus' });
  assert.deepEqual(canStartPlant('curry', { ...free, sub: 'grace' }), { allowed: true, via: 'sprout_plus' });
  for (const s of ['hold', 'expired', 'pending', 'refunded', 'billing_unavailable'] as SubState[]) {
    assert.equal(canStartPlant('curry', { ...free, sub: s }).allowed, false, s);
  }
  // credits unlock is permanent and survives a lapse
  assert.deepEqual(canStartPlant('chilli', { ...free, permanent: ['chilli'], sub: 'expired' }), { allowed: true, via: 'earned' });
});

test('Sprout+ gates only extras, and every state has one message and one next step', () => {
  assert.equal(hasSproutPlus('active'), true);
  assert.equal(hasSproutPlus('hold'), false);
  assert.equal(canUse('insights', 'free'), false);
  assert.equal(subStatusCopy('free'), null);
  for (const s of ['trial', 'active', 'grace', 'hold', 'expired', 'pending', 'refunded', 'billing_unavailable'] as SubState[]) {
    const c = subStatusCopy(s);
    assert.ok(c && c.title && c.body && c.cta, s);
  }
});

test('credits: grants are idempotent, spends check balance, reversals need a note', () => {
  let l: LedgerEntry[] = [];
  const g1 = grant(l, { at: 'x', amount: 50, reason: 'first_harvest', ref: 'h:1' });
  assert.ok(g1.ok); l = g1.ok ? g1.ledger : l;
  const dup = grant(l, { at: 'x', amount: 50, reason: 'first_harvest', ref: 'h:1' });
  assert.ok(dup.ok && dup.duplicate);
  assert.equal(balance(dup.ok ? dup.ledger : []), 50);
  assert.deepEqual(spend(l, { at: 'x', cost: 100, reason: 'spend_tier_unlock', ref: 's:1' }), { ok: false, reason: 'insufficient' });
  const sp = spend(l, { at: 'x', cost: 30, reason: 'spend_freeze', ref: 's:2' });
  assert.ok(sp.ok); l = sp.ok ? sp.ledger : l;
  assert.equal(balance(l), 20);
  assert.deepEqual(adjust(l, { at: 'x', amount: -60, reason: 'fraud_reversal', ref: 'f:1' }), { ok: false, reason: 'needs_note' });
  const rev = adjust(l, { at: 'x', amount: -60, reason: 'fraud_reversal', ref: 'f:1', note: 'Duplicate device cluster' });
  assert.ok(rev.ok); l = rev.ok ? rev.ledger : l;
  assert.equal(balance(l), -40);
  assert.deepEqual(spend(l, { at: 'x', cost: 10, reason: 'spend_game_energy', ref: 's:3' }), { ok: false, reason: 'negative_balance' });
  assert.deepEqual(grant(l, { at: 'x', amount: 0, reason: 'harvest', ref: 'z' }), { ok: false, reason: 'invalid_amount' });
  assert.deepEqual(grant(l, { at: 'x', amount: 2.5, reason: 'harvest', ref: 'z' }), { ok: false, reason: 'invalid_amount' });
});

test('cheers: 30 a day, one per plant a day, first 3 distinct growers count for the watcher streak', () => {
  const now = new Date('2026-12-13T06:00:00Z');
  const yesterday = new Date('2026-12-12T06:00:00Z');
  const t = (g: string, p = `p_${g}`) => ({ growerId: g, growId: p });
  assert.deepEqual(checkCheer([], t('g1'), now), { ok: true, countsForStreak: true, remaining: 29 });
  const three = ['g1', 'g2', 'g3'].map((growerId) => ({ growerId, growId: `p_${growerId}`, at: now }));
  assert.equal(watcherStreakEarned(three, now), true);
  assert.equal(watcherStreakEarned(three, new Date('2026-12-14T06:00:00Z')), false);
  assert.deepEqual(checkCheer(three, t('g4'), now), { ok: true, countsForStreak: false, remaining: 26 });
  assert.deepEqual(checkCheer(three, t('g1'), now), { ok: false, reason: 'already_today' });
  // The same grower's other plant can take a cheer too, but it does not count twice for the streak.
  assert.deepEqual(checkCheer([three[0]!], t('g1', 'p_other'), now), { ok: true, countsForStreak: false, remaining: 28 });
  assert.deepEqual(checkCheer([{ growerId: 'g1', growId: 'p_g1', at: yesterday }], t('g1'), now), { ok: true, countsForStreak: true, remaining: 29 });
  const thirty = Array.from({ length: 30 }, (_, i) => ({ growerId: `x${i}`, growId: `p${i}`, at: now }));
  assert.deepEqual(checkCheer(thirty, t('new'), now), { ok: false, reason: 'daily_cap' });
});

test('predictions, follows and freeze gifts', () => {
  assert.deepEqual(canPredict(2, false), { ok: true });
  assert.deepEqual(canPredict(3, false), { ok: false, reason: 'daily_cap' });
  assert.deepEqual(canPredict(0, true), { ok: false, reason: 'one_per_plant' });
  assert.equal(canFollow(299), true);
  assert.equal(canFollow(300), false);
  assert.deepEqual(canReceiveFreezeGift(null, '2026-12-13'), { ok: true });
  assert.deepEqual(canReceiveFreezeGift('2026-12-01', '2026-12-13'), { ok: false, reason: 'recently_gifted', nextOn: 18 });
  assert.deepEqual(canReceiveFreezeGift('2026-11-13', '2026-12-13'), { ok: true });
});

test('sample service: every scenario returns the right shape', async () => {
  const svc = createMockService({ latencyMs: 0 });
  const me = await svc.getMe();
  assert.ok(me.ok && me.data.city === 'Bengaluru');
  const garden = await svc.getGarden();
  assert.ok(garden.ok && garden.data.length === 2);
  svc.options.scenario = 'empty';
  const empty = await svc.getGarden();
  assert.ok(empty.ok && empty.data.length === 0);
  for (const s of ['error', 'offline', 'suspended'] as const) {
    svc.options.scenario = s;
    const r = await svc.getFeed('today');
    assert.ok(!r.ok);
    if (!r.ok) assert.equal(r.error.kind, s === 'error' ? 'server' : s);
  }
});

test('sample service: fertiliser refused for a plant that needs none; returned data cannot mutate the store', async () => {
  const svc = createMockService({ latencyMs: 0 });
  const bad = await svc.setFertiliser('g_1', 'artificial'); // mustard
  assert.ok(!bad.ok && bad.error.kind === 'validation');
  const good = await svc.setFertiliser('g_2', 'artificial'); // coriander
  assert.ok(good.ok && good.data.fertiliser === 'artificial');
  const missing = await svc.setFertiliser('nope', 'natural');
  assert.ok(!missing.ok && missing.error.kind === 'not_found');
  const g = await svc.getGarden();
  if (g.ok) g.data[0]!.day = 99;
  const again = await svc.getGarden();
  assert.ok(again.ok && again.data[0]!.day === 4);
});

test('sample feed never exposes anything finer than a city and a distance band', async () => {
  const svc = createMockService({ latencyMs: 0 });
  const r = await svc.getFeed('today');
  assert.ok(r.ok);
  if (r.ok) for (const f of r.data) {
    const keys = Object.keys(f);
    for (const forbidden of ['lat', 'lng', 'latitude', 'longitude', 'address', 'distanceKm', 'geo']) assert.ok(!keys.includes(forbidden));
  }
});

test('what you need and feeding notes follow the plant type', async () => {
  const { getPlant, whatYouNeed, feedingNote, fertiliserOptions } = await import('../src/domain/plants.ts');
  assert.deepEqual(whatYouNeed(getPlant('mustard')), ['tray', 'seeds', 'medium', 'spray']);
  assert.deepEqual(whatYouNeed(getPlant('moong')), ['moong', 'jar']);
  assert.deepEqual(whatYouNeed(getPlant('pudina')), ['pot', 'cutting', 'medium', 'can']);
  assert.deepEqual(whatYouNeed(getPlant('tulsi')), []);
  assert.equal(feedingNote(getPlant('radish')), 'microgreens');
  assert.equal(feedingNote(getPlant('moong')), 'sprouts');
  assert.equal(feedingNote(getPlant('onion')), 'regrow');
  assert.equal(feedingNote(getPlant('coriander')), null);
  assert.deepEqual(fertiliserOptions(getPlant('coriander')), ['natural', 'artificial', 'later']);
  assert.deepEqual(fertiliserOptions(getPlant('onion')), []); // in water: no choice yet
});
