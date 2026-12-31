import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loopFrames, SPROUT_FRAMES, SPROUT_LOOP_MS, SPROUTS_MAX, sproutPlayback, sproutQueue, sproutReason, vitalityWord, clampVitality } from '../src/domain/sprouts.ts';
import { sampleFeed } from '../src/services/mock/data.ts';
import type { PlantId } from '../src/domain/plants.ts';

const ctx = { meId: 'u_me', city: 'Bengaluru', following: new Set(['u_meena']), myPlants: new Set<PlantId>(['mustard', 'coriander']) };
const item = (id: string, growerId: string, o: Partial<{ city: string; band: 'under_1km' | '1_to_5km' | 'over_5km'; plant: PlantId; at: string }> = {}) => ({
  id, growerId, city: o.city ?? 'Chennai', distanceBand: o.band ?? null, plantId: o.plant ?? 'methi', postedAt: o.at ?? '2026-12-13T02:00:00.000Z',
});

test('about 30 seconds: 3-second loops, at most 10 sprouts', () => {
  assert.equal(SPROUT_LOOP_MS, 3000);
  assert.equal(SPROUTS_MAX * SPROUT_LOOP_MS, 30000);
});

test('reason: followed, then your city, then plants like yours, then the rest', () => {
  assert.equal(sproutReason(item('a', 'u_meena', { city: 'Bengaluru' }), ctx), 'following');
  assert.equal(sproutReason(item('b', 'u_x', { city: 'Bengaluru' }), ctx), 'nearby');
  assert.equal(sproutReason(item('c', 'u_y', { plant: 'mustard' }), ctx), 'similar');
  assert.equal(sproutReason(item('d', 'u_z'), ctx), 'more');
  // Browse-only accounts have no city, so nobody is "nearby".
  assert.equal(sproutReason(item('b', 'u_x', { city: 'Bengaluru' }), { ...ctx, city: null }), 'more');
});

test('queue: order by reason, nearest band, then newest; own posts out; one per grower', () => {
  const q = sproutQueue([
    item('more', 'u_z'),
    item('similar', 'u_y', { plant: 'mustard' }),
    item('far', 'u_far', { city: 'Bengaluru', band: 'over_5km' }),
    item('near-old', 'u_near', { city: 'Bengaluru', band: 'under_1km', at: '2026-12-13T01:00:00.000Z' }),
    item('near-new', 'u_near', { city: 'Bengaluru', band: 'under_1km', at: '2026-12-13T03:00:00.000Z' }),
    item('mid', 'u_mid', { city: 'Bengaluru', band: '1_to_5km' }),
    item('mine', 'u_me', { city: 'Bengaluru' }),
    item('followed', 'u_meena'),
  ], ctx);
  assert.deepEqual(q.map((x) => x.id), ['followed', 'near-new', 'mid', 'far', 'similar', 'more']);
  assert.deepEqual(q.map((x) => x.reason), ['following', 'nearby', 'nearby', 'nearby', 'similar', 'more']);
});

test('queue: capped at 10, and the sample feed plays all nine growers', () => {
  const many = Array.from({ length: 14 }, (_, i) => item(`i${i}`, `u_${i}`));
  assert.equal(sproutQueue(many, ctx).length, 10);
  const sample = sproutQueue(sampleFeed, { ...ctx, following: new Set(['u_karthik', 'u_meena']) });
  assert.equal(sample.length, 9);
  // Both followed: Karthik is in your city (1 to 5 km), Meena in Chennai, so Karthik plays first.
  assert.deepEqual(sample.slice(0, 2).map((x) => x.growerNickname), ['Karthik', 'Meena']);
});

test('playback: data saver means stills and wifi-only autoplay; Lite keeps the timed advance', () => {
  const base = { dataSaver: false, connection: 'cellular' as const, lite: false, reduceMotion: false, screenReader: false };
  assert.deepEqual(sproutPlayback(base), { loop: true, autoAdvance: true, why: null });
  assert.deepEqual(sproutPlayback({ ...base, dataSaver: true }), { loop: false, autoAdvance: false, why: 'data_saver' });
  assert.deepEqual(sproutPlayback({ ...base, dataSaver: true, connection: 'wifi' }), { loop: false, autoAdvance: true, why: null });
  assert.deepEqual(sproutPlayback({ ...base, dataSaver: true, connection: 'unknown' }), { loop: false, autoAdvance: false, why: 'data_saver' });
  assert.deepEqual(sproutPlayback({ ...base, lite: true }), { loop: false, autoAdvance: true, why: null });
  assert.deepEqual(sproutPlayback({ ...base, reduceMotion: true }), { loop: false, autoAdvance: true, why: null });
  assert.deepEqual(sproutPlayback({ ...base, screenReader: true }), { loop: true, autoAdvance: false, why: 'screen_reader' });
});

test('loop frames: newest six days oldest first; a still is the newest day', () => {
  const frames = [9, 1, 2, 3, 4, 5, 6, 7, 8].map((day) => ({ day }));
  assert.deepEqual(loopFrames(frames, true).map((f) => f.day), [4, 5, 6, 7, 8, 9]);
  assert.equal(loopFrames(frames, true).length, SPROUT_FRAMES);
  assert.deepEqual(loopFrames(frames, false).map((f) => f.day), [9]);
  assert.deepEqual(loopFrames([], true), []);
});

test('vitality: a word for the score, clamped to 0..100', () => {
  assert.equal(vitalityWord(90), 'lush');
  assert.equal(vitalityWord(75), 'lush');
  assert.equal(vitalityWord(74), 'steady');
  assert.equal(vitalityWord(50), 'steady');
  assert.equal(vitalityWord(49), 'thirsty');
  assert.equal(clampVitality(120.4), 100);
  assert.equal(clampVitality(-3), 0);
  assert.ok(sampleFeed.every((x) => x.loop.length >= 1 && x.loop.at(-1)?.day === x.day));
});

test('sprouts come from people you follow; others fill in only while fewer than three of them have one', () => {
  const ctx = { meId: 'me', city: 'Bengaluru', following: new Set(['a', 'b', 'c']), myPlants: new Set<'mustard'>(['mustard']) };
  const at = '2026-12-31T03:00:00.000Z';
  const x = (id: string, growerId: string) => ({ id, growerId, city: 'Bengaluru', distanceBand: 'under_1km' as const, plantId: 'mustard' as const, postedAt: at });
  const items = [x('1', 'a'), x('2', 'b'), x('3', 'c'), x('4', 'stranger')];
  assert.deepEqual(sproutQueue(items, ctx).map((s) => s.growerId), ['a', 'b', 'c']);
  assert.deepEqual(sproutQueue(items.filter((i) => i.growerId !== 'c'), ctx).map((s) => s.growerId), ['a', 'b', 'stranger']);
  assert.deepEqual(sproutQueue(items, { ...ctx, fillBelow: 0 }).map((s) => s.growerId), ['a', 'b', 'c']);
  assert.equal(sproutQueue([x('9', 'stranger')], { ...ctx, following: new Set() }).length, 1); // a new grower still sees some
});
