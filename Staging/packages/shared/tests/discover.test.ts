import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandFor, bandRank } from '../src/domain/area.ts';
import {
  bandCounts, DISCOVER_ALL, discoverFacets, discoverPosts, followingOrder, nearbyPosts, requestsToShow, settleFilter,
} from '../src/domain/discover.ts';
import type { DistanceBand } from '../src/domain/area.ts';

const post = (growerId: string, o: Partial<{ city: string; band: DistanceBand | null; plant: string; stage: string; lang: string; at: string }> = {}) => ({
  growerId, city: o.city ?? 'Bengaluru', distanceBand: o.band === undefined ? 'under_1km' as DistanceBand : o.band,
  plantId: o.plant ?? 'methi', stage: o.stage ?? 'sprouted', language: o.lang ?? 'en', postedAt: o.at ?? '2026-12-13T02:00:00.000Z',
});
const STAGES = ['sown', 'sprouted', 'first_leaves', 'ready'];

test('bands: under 1 km, 1 to 5 km, over 5 km, and none outside your city', () => {
  assert.equal(bandFor(0.4, true), 'under_1km');
  assert.equal(bandFor(1, true), '1_to_5km');
  assert.equal(bandFor(5, true), '1_to_5km');
  assert.equal(bandFor(5.1, true), 'over_5km');
  assert.equal(bandFor(2, false), null);
  assert.equal(bandFor(null, true), null);
  assert.equal(bandFor(-1, true), null);
  assert.ok(bandRank('under_1km') < bandRank('1_to_5km') && bandRank('over_5km') < bandRank(null));
});

test('Following: newest check-in first', () => {
  const out = followingOrder([post('a', { at: '2026-12-13T01:00:00Z' }), post('b', { at: '2026-12-13T03:00:00Z' }), post('c', { at: '2026-12-13T02:00:00Z' })]);
  assert.deepEqual(out.map((x) => x.growerId), ['b', 'c', 'a']);
});

test('Nearby: only your city, nearest band first, then newest; a band chip narrows it; browse-only gets none', () => {
  const items = [
    post('far', { band: 'over_5km' }),
    post('mid', { band: '1_to_5km' }),
    post('near-old', { band: 'under_1km', at: '2026-12-13T01:00:00Z' }),
    post('near-new', { band: 'under_1km', at: '2026-12-13T03:00:00Z' }),
    post('chennai', { city: 'Chennai', band: null }),
  ];
  assert.deepEqual(nearbyPosts(items, 'Bengaluru').map((x) => x.growerId), ['near-new', 'near-old', 'mid', 'far']);
  assert.deepEqual(nearbyPosts(items, 'Bengaluru', '1_to_5km').map((x) => x.growerId), ['mid']);
  assert.deepEqual(nearbyPosts(items, null), []);
  assert.deepEqual(bandCounts(items, 'Bengaluru'), { under_1km: 2, '1_to_5km': 1, over_5km: 1 });
  assert.deepEqual(bandCounts([...items, post('near-new', { band: 'under_1km' })], 'Bengaluru').under_1km, 2);
  assert.deepEqual(bandCounts(items, null), { under_1km: 0, '1_to_5km': 0, over_5km: 0 });
});

test('Discover: filter by plant, stage and language; choices only lead to posts', () => {
  const items = [
    post('a', { plant: 'mustard', stage: 'sprouted', lang: 'en' }),
    post('b', { plant: 'mustard', stage: 'first_leaves', lang: 'ta' }),
    post('c', { plant: 'methi', stage: 'first_leaves', lang: 'ta' }),
    post('d', { plant: 'radish', stage: 'sown', lang: 'kn' }),
  ];
  assert.equal(discoverPosts(items, DISCOVER_ALL).length, 4);
  assert.deepEqual(discoverPosts(items, { ...DISCOVER_ALL, plant: 'mustard', language: 'ta' }).map((x) => x.growerId), ['b']);
  const f = discoverFacets(items, { ...DISCOVER_ALL, language: 'ta' }, STAGES);
  assert.deepEqual(f.plant.map((x) => x.key), ['methi', 'mustard']);
  assert.deepEqual(f.stage.map((x) => [x.key, x.count]), [['first_leaves', 2]]);
  // Languages are counted without the language filter, so you can switch to another one.
  assert.deepEqual(f.language.map((x) => x.key), ['ta', 'en', 'kn']);
  // Stages keep growth order.
  assert.deepEqual(discoverFacets(items, DISCOVER_ALL, STAGES).stage.map((x) => x.key), ['sown', 'sprouted', 'first_leaves']);
  // A choice with no posts left (after a refresh) falls back to all.
  assert.deepEqual(settleFilter({ plant: 'coriander', stage: 'all', language: 'ta' }, f), { plant: 'all', stage: 'all', language: 'ta' });
});

test('follow requests: shown newest first on a followers-only account, never on a public one', () => {
  const r = [
    { id: 'r1', fromId: 'u_a', nickname: 'A', city: 'Bengaluru', at: '2026-12-12T10:00:00Z' },
    { id: 'r2', fromId: 'u_b', nickname: 'B', city: null, at: '2026-12-13T10:00:00Z' },
  ];
  assert.deepEqual(requestsToShow(r, 'followers').map((x) => x.id), ['r2', 'r1']);
  assert.deepEqual(requestsToShow(r, 'private').map((x) => x.id), ['r2', 'r1']);
  assert.deepEqual(requestsToShow(r, 'public'), []);
});

import { createMockService } from '../src/services/mock/mockService.ts';

const svc = () => createMockService({ latencyMs: 0, now: () => new Date('2026-12-15T06:00:00.000Z'), scenario: 'normal' });

test('service: Nearby lists your city only, ranked; Following newest first', async () => {
  const s = svc();
  const near = await s.getFeed('nearby');
  assert.ok(near.ok);
  assert.deepEqual(near.data.map((x) => x.growerNickname).sort(), ['Arjun', 'Farhan', 'Karthik', 'Lakshmi']);
  assert.ok(near.data.every((x) => x.reason === 'nearby' || x.reason === 'top'));
  assert.ok(near.data.every((x) => x.city === 'Bengaluru' && x.distanceBand !== null));
  const fol = await s.getFeed('following');
  assert.ok(fol.ok);
  const at = fol.data.map((x) => x.postedAt);
  assert.deepEqual(at, [...at].sort().reverse());
});

test('service: follow requests appear while the account is followers-only; approve adds a follower, decline is silent', async () => {
  const s = svc();
  const none = await s.getFollowRequests();
  assert.ok(none.ok && none.data.length === 0);
  await s.setPrivacy('followers');
  const two = await s.getFollowRequests();
  assert.ok(two.ok);
  assert.deepEqual(two.data.map((x) => x.nickname), ['Suresh', 'Kavya']);
  const me0 = await s.getMe();
  assert.ok(me0.ok);
  const ok = await s.answerFollowRequest('fr_suresh', true);
  assert.ok(ok.ok && ok.data.followers === me0.data.followers + 1);
  const no = await s.answerFollowRequest('fr_kavya', false);
  assert.ok(no.ok && no.data.followers === me0.data.followers + 1);
  const left = await s.getFollowRequests();
  assert.ok(left.ok && left.data.length === 0);
  const again = await s.answerFollowRequest('fr_kavya', true);
  assert.ok(!again.ok && again.error.kind === 'not_found');
});

test('service: suggest lists each grower I do not follow once, never me', async () => {
  const s = svc();
  const r = await s.getFeed('suggest');
  assert.ok(r.ok);
  const ids = r.data.map((x) => x.growerId);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length > 0 && ids.length <= 10);
  assert.ok(!ids.includes('u_karthik') && !ids.includes('u_meena'), 'followed growers are not suggested');
  const me = await s.getMe();
  assert.ok(me.ok && !ids.includes(me.data.id));
});
