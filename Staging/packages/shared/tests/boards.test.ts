import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  boardLayout, boardMonth, isRising, pastMonths, pointsToPass, rankMove, rankWatchers, resetLabelParts, rewardEligible, scopeState,
  shownOnBoard, topPercent, watcherScore, WATCHER_POINTS, type WatcherMonth,
} from '../src/domain/boards.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const w = (userId: string, o: Partial<WatcherMonth> = {}): WatcherMonth => ({
  userId, streakDays: 0, distinctGrowers: 0, predictions: 0, correct: 0, rescues: 0, helpfulTips: 0, lastCheerAt: null, ...o,
});

test('watcher score: streak days, distinct growers, accuracy only from 10 predictions, rescues and tips, with caps', () => {
  assert.equal(watcherScore(w('a', { streakDays: 10, distinctGrowers: 20 })), 3 * 10 + 20);
  assert.equal(watcherScore(w('b', { streakDays: 40, distinctGrowers: 99 })), 3 * WATCHER_POINTS.maxStreakDays + WATCHER_POINTS.maxGrowers);
  assert.equal(watcherScore(w('c', { predictions: 9, correct: 9 })), 0, 'under 10 predictions, accuracy adds nothing');
  assert.equal(watcherScore(w('d', { predictions: 10, correct: 7 })), 7);
  assert.equal(watcherScore(w('e', { predictions: 10, correct: 50 })), 10, 'correct never exceeds made');
  assert.equal(watcherScore(w('f', { rescues: 1, helpfulTips: 2 })), 10 + 10);
  assert.equal(watcherScore(w('g', { streakDays: -3, distinctGrowers: Number.NaN })), 0);
});

test('watcher ranking: ties break on streak days, then growers, then the earlier last cheer; full ties share a rank', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 10, h));
  const board = rankWatchers([
    w('growers', { streakDays: 4, distinctGrowers: 12 }),   // 24
    w('streak', { streakDays: 8 }),                         // 24, more streak days
    w('late', { distinctGrowers: 6, lastCheerAt: at(9) }),
    w('early', { distinctGrowers: 6, lastCheerAt: at(5) }),
    w('twinA', { distinctGrowers: 2 }), w('twinB', { distinctGrowers: 2 }),
  ]);
  assert.deepEqual(board.map((r) => r.userId), ['streak', 'growers', 'early', 'late', 'twinA', 'twinB']);
  assert.deepEqual(board.map((r) => r.rank), [1, 2, 3, 4, 5, 5]);
});

test('the month resets at 00:00 IST on the 1st', () => {
  const b = boardMonth(new Date('2026-12-16T06:00:00.000Z'));
  assert.equal(b.month, '2026-12');
  assert.equal(b.resetsAt.toISOString(), '2026-12-31T18:30:00.000Z');
  assert.equal(b.daysLeft, 15);
  // 11:59 pm IST on 31 Dec is still December; 12:00 am IST on 1 Jan is January.
  assert.equal(boardMonth(new Date('2026-12-31T18:29:00.000Z')).month, '2026-12');
  assert.equal(boardMonth(new Date('2026-12-31T18:30:00.000Z')).month, '2027-01');
  assert.deepEqual(resetLabelParts(new Date('2026-12-31T10:00:00.000Z')), { unit: 'hours', n: 8 });
  assert.deepEqual(pastMonths(new Date('2027-01-05T06:00:00.000Z'), 3), ['2026-12', '2026-11', '2026-10']);
});

test('rank movement, Rising Stars and reward eligibility', () => {
  assert.deepEqual(rankMove(9, 4), { kind: 'up', by: 5 });
  assert.deepEqual(rankMove(4, 6), { kind: 'down', by: 2 });
  assert.deepEqual(rankMove(4, 4), { kind: 'same' });
  assert.deepEqual(rankMove(null, 4), { kind: 'new' });
  assert.equal(isRising('2026-11-17', '2026-12-16'), true);
  assert.equal(isRising('2026-11-16', '2026-12-16'), false);
  assert.deepEqual(rewardEligible({ joinedOn: '2026-12-10', today: '2026-12-16', flagged: false }), { ok: false, reason: 'new_account', inDays: 8 });
  assert.deepEqual(rewardEligible({ joinedOn: '2026-12-02', today: '2026-12-16', flagged: false }), { ok: true });
  assert.deepEqual(rewardEligible({ joinedOn: '2025-01-01', today: '2026-12-16', flagged: true }), { ok: false, reason: 'flagged' });
});

test('which boards show: opt-in groups need joining, area boards need an area; private mode keeps you off public boards', () => {
  const none = new Set<never>();
  assert.equal(scopeState('society', { browseOnly: false, joined: none }), 'join');
  assert.equal(scopeState('college', { browseOnly: false, joined: new Set(['college'] as const), members: 40 }), 'ok');
  assert.equal(scopeState('city', { browseOnly: true, joined: none }), 'no_area');
  assert.equal(scopeState('friends', { browseOnly: true, joined: none }), 'ok');
  assert.equal(shownOnBoard('city', { privateMode: true, publicBoards: true }), false);
  assert.equal(shownOnBoard('city', { privateMode: false, publicBoards: false }), false);
  assert.equal(shownOnBoard('friends', { privateMode: true, publicBoards: false }), true);
});

test('layout: podium, list to 20, and the rows around you further down', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ rank: i + 1, userId: `u${i + 1}` }));
  const far = boardLayout(rows, 'u27');
  assert.deepEqual(far.podium.map((r) => r?.userId), ['u1', 'u2', 'u3']);
  assert.equal(far.list.length, 17);
  assert.deepEqual(far.around.map((r) => r.userId), ['u26', 'u27', 'u28']);
  const near = boardLayout(rows, 'u5');
  assert.deepEqual(near.around, []);
  const last = boardLayout(rows, 'u30');
  assert.deepEqual(last.around.map((r) => r.userId), ['u29', 'u30']);
  const two = boardLayout(rows.slice(0, 2), null);
  assert.deepEqual(two.podium.map((r) => r?.userId ?? null), ['u1', 'u2', null]);
  assert.deepEqual(two.list, []);
});

test('Sprout+ numbers: points to pass and top percent', () => {
  assert.equal(pointsToPass(40, 52), 13);
  assert.equal(pointsToPass(52, 52), 1);
  assert.equal(pointsToPass(52, null), null);
  assert.equal(topPercent(1, 40), 3);
  assert.equal(topPercent(27, 40), 68);
  assert.equal(topPercent(0, 0), 100);
});

test('service: city board is ranked with movement; private mode takes you off but keeps your score', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-16T06:00:00.000Z') });
  const b = await s.getBoard({ who: 'grower', scope: 'city' });
  assert.ok(b.ok);
  if (!b.ok) return;
  assert.equal(b.data.month, '2026-12');
  assert.ok(b.data.rows.length >= 8);
  assert.ok(b.data.rows.every((r, i, all) => i === 0 || all[i - 1]!.rank <= r.rank), 'ranks ascend');
  assert.ok(b.data.rows.every((r) => r.city === null || r.city === 'Bengaluru'), 'city board stays in your city');
  assert.ok(b.data.me?.shown && b.data.me.rank !== null);
  assert.equal(b.data.rows.filter((r) => r.isMe).length, 1);
  assert.equal(b.data.insights, null, 'advanced views are Sprout+ only');
  await s.setPrivacy('private');
  await s.updateSettings({ publicBoards: false });
  const off = await s.getBoard({ who: 'grower', scope: 'city' });
  assert.ok(off.ok && off.data.me && !off.data.me.shown && off.data.me.rank === null && off.data.rows.every((r) => !r.isMe));
  assert.ok(off.ok && off.data.me && off.data.me.score > 0, 'you still see your own score');
  const friends = await s.getBoard({ who: 'grower', scope: 'friends' });
  assert.ok(friends.ok && friends.data.rows.some((r) => r.isMe), 'friends boards are not public');
});

test('service: society needs joining; watchers board; hall of fame keeps the top 10 of closed months', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-16T06:00:00.000Z') });
  const soc = await s.getBoard({ who: 'grower', scope: 'society' });
  assert.ok(soc.ok && soc.data.state === 'join' && soc.data.rows.length === 0);
  const groups = await s.getBoardGroups('society');
  assert.ok(groups.ok && groups.data.length > 0);
  if (!groups.ok) return;
  const joined = await s.joinBoardGroup('society', groups.data[0]!.id);
  assert.ok(joined.ok);
  const soc2 = await s.getBoard({ who: 'grower', scope: 'society' });
  assert.ok(soc2.ok && soc2.data.state === 'ok' && soc2.data.group?.id === groups.data[0]!.id);
  const watchers = await s.getBoard({ who: 'watcher', scope: 'city' });
  assert.ok(watchers.ok && watchers.data.rows.length > 0);
  const hall = await s.getHallOfFame('grower');
  assert.ok(hall.ok && hall.data.length === 3 && hall.data.every((m) => m.rows.length <= 10 && m.rows[0]?.rank === 1));
  assert.ok(hall.ok && hall.data[0]!.month === '2026-11');
});

test('rank reveal: tiers by rank, the roll start, and when it plays', async () => {
  const { revealTier, revealFrom, shouldReveal, REVEAL_WAIT_MS } = await import('../src/domain/boards.ts');
  assert.equal(revealTier(1), 'gold');
  assert.equal(revealTier(2), 'silver');
  assert.equal(revealTier(3), 'bronze');
  assert.equal(revealTier(4), 'top10');
  assert.equal(revealTier(10), 'top10');
  assert.equal(revealTier(11), 'ranked');
  assert.equal(revealTier(null), 'unranked');
  assert.equal(revealTier(null, 42), 'hidden');
  assert.equal(revealTier(0), 'unranked');
  assert.equal(revealTier(Number.NaN, 5), 'hidden');
  assert.equal(revealFrom(1), 10);
  assert.equal(revealFrom(12), 30);
  assert.equal(revealFrom(500), 560, 'never more than 60 steps');
  assert.ok(REVEAL_WAIT_MS <= 1200);
  const base = { playedThisSession: false, lite: false, reduceMotion: false, screenReader: false };
  assert.equal(shouldReveal(base), true);
  assert.equal(shouldReveal({ ...base, playedThisSession: true }), false);
  assert.equal(shouldReveal({ ...base, lite: true }), false);
  assert.equal(shouldReveal({ ...base, reduceMotion: true }), false);
  assert.equal(shouldReveal({ ...base, screenReader: true }), false);
});
