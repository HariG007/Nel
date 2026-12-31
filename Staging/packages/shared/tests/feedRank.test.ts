import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  blend, buildFeed, clampFeedLimits, cleanSeen, closeness, diversify, FEED_DEFAULTS, growersToWatch, scorePost,
  type RankItem, type Ranked, type Viewer,
} from '../src/domain/feedRank.ts';

const NOW = Date.parse('2026-12-31T10:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
let n = 0;
const item = (o: Partial<RankItem> = {}): RankItem => ({
  id: `p${++n}`, kind: 'weekly', growerId: 'g', city: 'Bengaluru', distanceBand: null, plantId: 'mustard', language: 'en',
  postedAt: hoursAgo(1), cheers: 0, vitality: 80, welcomeCrew: false, ...o,
});
const viewer = (o: Partial<Viewer> = {}): Viewer => ({ meId: 'me', city: 'Bengaluru', following: new Set(), myPlants: new Set(), language: 'en', ...o });
const L = clampFeedLimits(null);

test('limits: the server may tune them, within sane bounds', () => {
  assert.deepEqual(clampFeedLimits(undefined), { ...FEED_DEFAULTS });
  assert.equal(clampFeedLimits({ pageMax: 30 }).pageMax, 30);
  assert.equal(clampFeedLimits({ pageMax: 500 }).pageMax, 20);
  assert.equal(clampFeedLimits({ pageMax: Number.NaN, suggestedShare: 0.3 }).suggestedShare, 0.3);
  assert.equal(clampFeedLimits({ halfLifeHours: '9' }).halfLifeHours, 18);
});

test('score: newer beats older, cheers help with diminishing returns, seen posts sink, bad input scores 0', () => {
  const v = viewer();
  assert.ok(scorePost(item({ postedAt: hoursAgo(1) }), v, NOW, L) > scorePost(item({ postedAt: hoursAgo(30) }), v, NOW, L));
  const a = scorePost(item({ cheers: 10 }), v, NOW, L);
  const b = scorePost(item({ cheers: 100 }), v, NOW, L);
  const c = scorePost(item({ cheers: 1000 }), v, NOW, L);
  assert.ok(b > a && c >= b && c - b < b - a); // log-damped: a viral post cannot drown the rest
  const seenOne = item({ id: 'seen1' });
  assert.ok(scorePost(seenOne, viewer({ seen: new Set(['seen1']) }), NOW, L) < scorePost(seenOne, v, NOW, L) / 2);
  assert.equal(scorePost(item({ postedAt: 'yesterday' }), v, NOW, L), 0);
  assert.ok(Number.isFinite(scorePost(item({ cheers: Number.NaN, vitality: Infinity }), v, NOW, L)));
});

test('closeness: follow, city and band, your plant, your language, people you cheer', () => {
  const v = viewer({ following: new Set(['f']), myPlants: new Set(['mustard']), cheered: new Map([['c', 3]]) });
  assert.ok(closeness(item({ growerId: 'f' }), v) > closeness(item({ growerId: 'x' }), v));
  assert.ok(closeness(item({ distanceBand: 'under_1km' }), v) > closeness(item({ distanceBand: 'over_5km' }), v));
  assert.ok(closeness(item({ growerId: 'c' }), v) > closeness(item({ growerId: 'x' }), v));
  assert.ok(closeness(item({ city: 'Chennai', plantId: 'radish', language: 'ta' }), v) === 0);
  assert.ok(closeness(item({ growerId: 'f', distanceBand: 'under_1km' }), v) <= 1);
});

test('diversity: two a grower at most, never the same grower twice in a row while others remain', () => {
  const ranked: Ranked<RankItem>[] = ['a', 'a', 'a', 'b', 'a', 'c'].map((g, i) => ({ item: item({ growerId: g }), score: 10 - i, reason: 'following' }));
  const out = diversify(ranked, 2, 20).map((r) => r.item.growerId);
  assert.deepEqual(out, ['a', 'b', 'a', 'c']);
  assert.equal(diversify([], 2, 20).length, 0);
  const one = Array.from({ length: 50 }, (_, i) => ({ item: item({ growerId: 'solo' }), score: 50 - i, reason: 'following' as const }));
  assert.equal(diversify(one, 2, 20).length, 2); // ends, never loops
});

test('blend: suggested at most the share, never two in a row; it fills when the network is empty', () => {
  const r = (g: string, s: number, reason: 'following' | 'suggested') => ({ item: item({ growerId: g }), score: s, reason });
  const inNet = [r('f1', 5, 'following'), r('f2', 4, 'following'), r('f3', 3, 'following')];
  const outNet = [r('s1', 9, 'suggested'), r('s2', 8, 'suggested'), r('s3', 7, 'suggested')];
  const mixed = blend(inNet, outNet, 0.5, 6).map((x) => x.reason);
  assert.deepEqual(mixed, ['suggested', 'following', 'suggested', 'following', 'suggested', 'following']);
  assert.ok(!mixed.some((x, i) => x === 'suggested' && mixed[i - 1] === 'suggested'));
  assert.deepEqual(blend([], outNet, 0.5, 2).map((x) => x.item.growerId), ['s1', 's2']); // cold start
  assert.equal(blend(inNet, outNet, 0, 10).filter((x) => x.reason === 'suggested').length, 3); // network ran out: the rest fill
});

test('today: your fresh post first, people you follow, their snap days only, suggestions to fill, capped at 20', () => {
  const v = viewer({ following: new Set(['f1', 'f2']) });
  const items: RankItem[] = [
    item({ growerId: 'me', id: 'mine' }),
    item({ growerId: 'f1', kind: 'status', id: 'f1s' }),
    item({ growerId: 'f2', id: 'f2p', cheers: 4 }),
    item({ growerId: 'x', kind: 'status', id: 'xs' }), // a stranger's snap day never shows
    item({ growerId: 'y', id: 'yp', cheers: 2 }),
    ...Array.from({ length: 40 }, (_, i) => item({ growerId: `z${i}`, id: `z${i}`, postedAt: hoursAgo(2 + i) })),
  ];
  const page = buildFeed('today', items, v, NOW);
  assert.equal(page[0]!.id, 'mine');
  assert.equal(page[0]!.reason, 'yours');
  assert.ok(page.some((x) => x.id === 'f1s'));
  assert.ok(!page.some((x) => x.id === 'xs'));
  assert.ok(page.length <= 20);
  // While posts from people I follow remain, suggestions never come two in a row; after that they fill the page.
  const lastFollowed = page.map((x) => x.reason).lastIndexOf('following');
  const head = page.slice(0, lastFollowed + 1).map((x) => x.reason !== 'following' && x.reason !== 'yours');
  assert.ok(!head.some((s, i) => s && head[i - 1]));
  assert.equal(page.length, 20);
});

test('nearby: your city only (snap days too), not you; browse-only gets none', () => {
  const items = [
    item({ id: 'n1', growerId: 'a', distanceBand: 'under_1km' }), item({ id: 'n2', growerId: 'b', city: 'Chennai', distanceBand: 'under_1km' }),
    item({ id: 'n3', growerId: 'c', distanceBand: '1_to_5km', kind: 'status' }), item({ id: 'n4', growerId: 'me', distanceBand: 'under_1km' }),
  ];
  assert.deepEqual(buildFeed('nearby', items, viewer(), NOW).map((x) => x.id), ['n1', 'n3']);
  assert.deepEqual(buildFeed('nearby', items, viewer({ city: null }), NOW), []);
});

test('discover: people you do not follow yet; the most cheered of the day sits near the top', () => {
  const v = viewer({ following: new Set(['f']) });
  const items = [
    ...Array.from({ length: 8 }, (_, i) => item({ id: `d${i}`, growerId: `g${i}`, postedAt: hoursAgo(0.5 + i * 0.1) })),
    item({ id: 'hot', growerId: 'h', cheers: 400, postedAt: hoursAgo(20) }),
    item({ id: 'fp', growerId: 'f', cheers: 999 }),
  ];
  const page = buildFeed('discover', items, v, NOW);
  assert.ok(!page.some((x) => x.id === 'fp'));
  const at = page.findIndex((x) => x.id === 'hot');
  assert.ok(at >= 0 && at <= FEED_DEFAULTS.topSlot, `hot at ${at}`);
  assert.equal(page[at]!.reason, 'top');
});

test('old, future, broken and repeated posts are dropped; a refresh with seen posts brings new ones up', () => {
  const v = viewer();
  const items = [
    item({ id: 'old', postedAt: hoursAgo(200) }), item({ id: 'future', postedAt: hoursAgo(-2) }), item({ id: 'bad', postedAt: 'x' }),
    item({ id: 'dup' }), item({ id: 'dup' }), { ...item({ id: 'weird' }), kind: 'ad' as RankItem['kind'] },
    item({ id: 'oldStatus', kind: 'status', postedAt: hoursAgo(30), growerId: 'f' }),
  ];
  const page = buildFeed('today', items, { ...v, following: new Set(['f']) }, NOW);
  assert.deepEqual(page.map((x) => x.id), ['dup']);
  const a = item({ id: 'a', growerId: 'a', postedAt: hoursAgo(1), cheers: 5 });
  const b = item({ id: 'b', growerId: 'b', postedAt: hoursAgo(3), cheers: 5 });
  assert.equal(buildFeed('discover', [a, b], v, NOW)[0]!.id, 'a');
  assert.equal(buildFeed('discover', [a, b], { ...v, seen: new Set(['a']) }, NOW)[0]!.id, 'b');
});

test('the work stays bounded: 50,000 candidates rank fast and give 20', () => {
  const many = Array.from({ length: 50_000 }, (_, i) => item({ id: `m${i}`, growerId: `u${i % 9000}`, postedAt: hoursAgo((i % 90) + 0.1), cheers: i % 37 }));
  const t0 = performance.now();
  const page = buildFeed('discover', many, viewer(), NOW);
  const ms = performance.now() - t0;
  assert.equal(page.length, 20);
  assert.ok(ms < 1500, `took ${ms} ms`);
});

test('growers to watch for an empty feed, and a clean seen list', () => {
  const v = viewer({ following: new Set(['f']) });
  const w = growersToWatch([item({ growerId: 'a', cheers: 3 }), item({ growerId: 'a', cheers: 9 }), item({ growerId: 'b', cheers: 5 }), item({ growerId: 'f', cheers: 50 }), item({ growerId: 'me', cheers: 99 })], v);
  assert.deepEqual(w.map((x) => [x.growerId, x.cheers]), [['a', 9], ['b', 5]]);
  assert.deepEqual(cleanSeen(['a', 'b', 'a', 7, '<script>', 'x'.repeat(80), 'c']), ['b', 'a', 'c']);
  assert.equal(cleanSeen(Array.from({ length: 1000 }, (_, i) => `s${i}`)).length, 300);
  assert.deepEqual(cleanSeen('nope'), []);
});
