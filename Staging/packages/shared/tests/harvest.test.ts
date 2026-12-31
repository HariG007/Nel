import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harvestXp } from '../src/domain/ladder.ts';
import {
  harvestGate, harvestTips, reelFrames, checkDishCaption, nextPlantAfter, shareText, HARVEST_AMOUNTS, STORE_TIPS, REEL_MAX,
} from '../src/domain/harvest.ts';
import { LAUNCH_PLANT_IDS, getPlant } from '../src/domain/plants.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { istDayKey, addDays } from '../src/domain/time.ts';

const NOW = new Date('2026-12-15T05:00:00.000Z'); // 10:30 am IST
const TODAY = istDayKey(NOW);

test("harvest gate: opens on the earliest harvest day, needs today's snap, never while paused or ended", () => {
  const g = { plantId: 'mustard' as const, status: 'done_today', day: 7, lastSnapOn: TODAY };
  assert.equal(harvestGate(g, TODAY), 'ok');
  assert.equal(harvestGate({ ...g, day: 6 }, TODAY), 'too_early');
  assert.equal(harvestGate({ ...g, lastSnapOn: addDays(TODAY, -1), status: 'snap_today' }, TODAY), 'snap_first');
  assert.equal(harvestGate({ ...g, status: 'paused' }, TODAY), 'paused');
  assert.equal(harvestGate({ ...g, status: 'harvested' }, TODAY), 'ended');
  assert.equal(harvestGate({ ...g, status: 'failed' }, TODAY), 'ended');
  assert.equal(harvestGate({ ...g, day: 30 }, TODAY), 'ok', 'late harvests are fine');
});

test("harvest tips: every launch plant gets cut, store and eat lines; the guide's own line comes first", () => {
  for (const id of LAUNCH_PLANT_IDS) {
    const tips = harvestTips(id);
    assert.ok(tips.cut && tips.store && tips.eat, id);
    const guide = getPlant(id).guide?.harvest;
    if (guide) assert.ok(tips.cut.startsWith(guide), `${id} starts with the guide line`);
  }
  assert.match(harvestTips('moong').eat, /sour/);
  for (const t of Object.values(STORE_TIPS)) assert.ok(/\.$/.test(t.store) && /\.$/.test(t.eat));
  assert.deepEqual([...HARVEST_AMOUNTS], ['little', 'bowl', 'lots']);
});

test('glow-up frames: evenly spaced, always the first and last day, never more than 12', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({ day: i + 1, photoUrl: null, caption: null, stage: null }));
  const f = reelFrames(days);
  assert.equal(f.length, REEL_MAX);
  assert.equal(f[0]?.day, 1);
  assert.equal(f[f.length - 1]?.day, 30);
  assert.ok(f.every((x, i) => i === 0 || x.day > (f[i - 1]?.day ?? 0)));
  assert.deepEqual(reelFrames(days.slice(0, 5).reverse()).map((x) => x.day), [1, 2, 3, 4, 5]);
  assert.deepEqual(reelFrames([]), []);
});

test('How I used it caption: one short line, no phone numbers, links or handles', () => {
  assert.equal(checkDishCaption('Keerai poriyal for lunch'), 'ok');
  assert.equal(checkDishCaption('   '), 'empty');
  assert.equal(checkDishCaption('x'.repeat(81)), 'too_long');
  assert.equal(checkDishCaption('Call me 98450 12345'), 'contact');
  assert.equal(checkDishCaption('see www.example.com'), 'contact');
  assert.equal(checkDishCaption('follow @meena'), 'contact');
  assert.equal(checkDishCaption('2 rotis and 1 bowl dal'), 'ok', 'a few numbers are fine');
});

test('next plant and share text: a different launch plant; the name only when chosen; never a place', () => {
  for (const id of LAUNCH_PLANT_IDS) {
    assert.notEqual(nextPlantAfter(id), id);
    assert.ok(LAUNCH_PLANT_IDS.includes(nextPlantAfter(id)));
  }
  const link = 'https://example.invalid/g';
  assert.equal(shareText({ plantName: 'Mustard microgreens', days: 7, streak: 7, nickname: null, link }), `I grew Mustard microgreens in 7 days with a 7-day streak on Nel. Grow yours: ${link}`);
  assert.equal(shareText({ plantName: 'Radish microgreens', days: 6, streak: 1, nickname: 'Asha', link }), `Asha grew Radish microgreens in 6 days on Nel. Grow yours: ${link}`);
});

test('harvest service: gate, rewards, slot unlock, saved result, idempotent, and the dish', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  // Mustard is on Day 6 of 7 to 10 in the sample: too early, and not snapped today.
  const early = await svc.harvest('g_1', { amount: 'bowl' }, 'a');
  assert.ok(!early.ok && early.error.code === 'too_early');
  svc.devSetDay('g_1', 7);
  const noSnap = await svc.harvest('g_1', { amount: 'bowl' }, 'b');
  assert.ok(!noSnap.ok && noSnap.error.code === 'snap_first');
  // Take today's final snap.
  const ctx = await svc.getCaptureContext();
  assert.ok(ctx.ok);
  const snap = await svc.checkIn('g_1', {
    session: ctx.data.session, capturedAt: NOW.toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true,
    motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass', photoUri: 'file:///final.jpg',
  }, 'snap-1');
  assert.ok(snap.ok, JSON.stringify(snap));
  const before = await svc.getMe();
  assert.ok(before.ok);
  const bad = await svc.harvest('g_1', { amount: 'heaps' as never }, 'c');
  assert.ok(!bad.ok && bad.error.code === 'bad_amount');
  const r = await svc.harvest('g_1', { amount: 'bowl' }, 'd');
  assert.ok(r.ok, JSON.stringify(r));
  // A week-long crop harvested for the first time: 150 + 25 a day for its shortest cycle, + 150 for a new type.
  assert.equal(r.data.xp, harvestXp(getPlant(r.data.plantId).cycle.min, true));
  assert.equal(r.data.firstHarvest, true);
  assert.deepEqual(r.data.badges, ['first_harvest']);
  assert.equal(r.data.days, 7);
  assert.equal(r.data.checkIns, 7, 'six sample days and the final snap');
  assert.equal(r.data.reel.length, 7);
  assert.equal(r.data.reel[6]?.photoUrl, 'file:///final.jpg');
  assert.equal(r.data.slotUnlocked, true, 'the first harvest opens slot 3');
  assert.equal(r.data.next, 'radish');
  const after = await svc.getMe();
  assert.ok(after.ok);
  assert.equal(after.data.harvests, before.data.harvests + 1);
  assert.equal(after.data.xp, before.data.xp + r.data.xp);
  // A second tap, or another key, returns the same harvest and grants nothing more.
  const again = await svc.harvest('g_1', { amount: 'lots' }, 'e');
  assert.ok(again.ok);
  assert.equal(again.data.amount, 'bowl');
  const me2 = await svc.getMe();
  assert.ok(me2.ok);
  assert.equal(me2.data.xp, after.data.xp);
  const grow = await svc.getGrow('g_1');
  assert.ok(grow.ok);
  assert.equal(grow.data.status, 'harvested');
  const saved = await svc.getHarvest('g_1');
  assert.ok(saved.ok);
  assert.equal(saved.data.amount, 'bowl');
  // How I used it.
  const noPhoto = await svc.addDish('g_1', { caption: 'Mustard greens on dosa', photoUri: '' }, 'k1');
  assert.ok(!noPhoto.ok && noPhoto.error.code === 'photo_missing');
  const contact = await svc.addDish('g_1', { caption: 'DM @me', photoUri: 'file:///dish.jpg' }, 'k2');
  assert.ok(!contact.ok && contact.error.code === 'caption_contact');
  const dish = await svc.addDish('g_1', { caption: '  Mustard greens on dosa ', photoUri: 'file:///dish.jpg' }, 'k3');
  assert.ok(dish.ok);
  assert.equal(dish.data.caption, 'Mustard greens on dosa');
  const withDish = await svc.getHarvest('g_1');
  assert.ok(withDish.ok);
  assert.equal(withDish.data.dish?.photoUri, 'file:///dish.jpg');
  const past = await svc.getPastCrops();
  assert.ok(past.ok);
  assert.deepEqual(past.data.map((p) => [p.growId, p.status, p.days]), [['g_1', 'harvested', 7]]);
  assert.equal(past.data[0]?.photoUrl, 'file:///final.jpg');
  const garden = await svc.getGarden();
  assert.ok(garden.ok);
  assert.ok(!garden.data.some((g) => g.id === 'g_1'), 'a harvested plant leaves the growing list');
  const unknown = await svc.getHarvest('g_2');
  assert.ok(!unknown.ok && unknown.error.kind === 'not_found');
});
