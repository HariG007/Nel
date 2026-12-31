import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canStartPlant, canUnlockWithCredits, tierPlants, tierProgress } from '../src/domain/entitlement.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const free = { xp: 0, harvests: 0, permanent: [] as const };

test('tier progress: the closer of XP and harvests, capped at the goal', () => {
  assert.deepEqual(tierProgress(1, 240, 0), { xp: { have: 240, need: 800 }, harvests: { have: 0, need: 1 }, ratio: 0.3 });
  assert.equal(tierProgress(1, 100, 1).ratio, 1);
  assert.deepEqual(tierProgress(2, 9000, 7).xp, { have: 3100, need: 3100 });
  assert.equal(tierProgress(3, 1500, 20).harvests, null); // Tier 3 has no harvest path
  assert.equal(tierProgress(3, 4575, 20).ratio, 0.5);
  assert.equal(tierProgress(4, 1000, 5).ratio, 0.5); // 5 of 10 harvests beats 1,000 of 17,600 XP
});

test('tier plants: two per tier, launch plants never listed', () => {
  assert.deepEqual(tierPlants(1).sort(), ['tulsi', 'wheatgrass']);
  assert.equal(tierPlants(2).length, 2);
  assert.equal(tierPlants(4).length, 2);
});

test('credit unlock: launch and open plants are refused, the price is the tier price', () => {
  assert.equal(canUnlockWithCredits('mustard', { ...free, credits: 999 }), 'launch');
  assert.equal(canUnlockWithCredits('tulsi', { ...free, xp: 800, credits: 0 }), 'open');
  assert.equal(canUnlockWithCredits('tulsi', { ...free, credits: 99 }), 'credits');
  assert.equal(canUnlockWithCredits('tulsi', { ...free, credits: 100 }), 'ok');
  assert.equal(canUnlockWithCredits('okra', { ...free, credits: 599 }), 'credits');
});

const NOW = new Date('2026-12-13T06:30:00.000Z');
const svc = () => createMockService({ latencyMs: 0, now: () => NOW });

test('catalog: slots, credits, progress and why each plant is open', async () => {
  const s = svc();
  const r = await s.getCatalog();
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.data.entries.length, 18);
  assert.deepEqual(r.data.slots.total, 2);
  assert.equal(r.data.credits, 120);
  assert.equal('sub' in r.data, false);
  const tulsi = r.data.entries.find((e) => e.plant.id === 'tulsi');
  assert.equal(tulsi?.state, 'locked');
  assert.equal(tulsi?.unlock?.credits, 100);
  assert.equal(tulsi?.unlock?.xp.have, 240);
  const mustard = r.data.entries.find((e) => e.plant.id === 'mustard');
  assert.equal(mustard?.via, 'launch');
  assert.equal(mustard?.unlock, undefined);
});

test('unlock with credits: spends once, opens only that plant for good, survives a lapse', async () => {
  const s = svc();
  const a = await s.unlockWithCredits('tulsi', 'k1');
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.deepEqual([...a.data.unlocked], ['tulsi']);
  assert.equal(a.data.credits, 20);
  // A retried request never pays twice.
  const again = await s.unlockWithCredits('tulsi', 'k1');
  assert.ok(again.ok && again.data.credits === 20);
  // The same plant again is refused: it is already open.
  const twice = await s.unlockWithCredits('tulsi', 'k3');
  assert.equal(!twice.ok && twice.error.code, 'already_open');
  // Its tier partner stays locked, with its own price.
  const partner = await s.unlockWithCredits('wheatgrass', 'k2');
  assert.equal(!partner.ok && partner.error.code, 'not_enough_credits');
  const ledger = await s.getLedger();
  assert.ok(ledger.ok && ledger.data.filter((l) => l.reason === 'spend_tier_unlock').length === 1);
  const me = await s.getMe();
  assert.ok(me.ok && me.data.permanentUnlocks.includes('tulsi') && !me.data.permanentUnlocks.includes('wheatgrass'));
  const cat = await s.getCatalog();
  assert.ok(cat.ok && cat.data.entries.find((e) => e.plant.id === 'tulsi')?.via === 'earned');
  assert.ok(cat.ok && cat.data.entries.find((e) => e.plant.id === 'wheatgrass')?.state === 'locked');
});

test('unlock with credits: refused without enough credits, and for launch plants', async () => {
  const s = svc();
  const chilli = await s.unlockWithCredits('chilli', 'k1');
  assert.equal(!chilli.ok && chilli.error.code, 'not_enough_credits');
  const mustard = await s.unlockWithCredits('mustard', 'k2');
  assert.equal(!mustard.ok && mustard.error.code, 'already_open');
  const me = await s.getMe();
  assert.ok(me.ok && me.data.credits === 120);
});

test('start a plant: locked plants and full slots are refused by the server', async () => {
  const s = svc();
  const locked = await s.startPlant({ plantId: 'tulsi', mode: 'today' }, 's1');
  assert.equal(!locked.ok && locked.error.code, 'plant_locked');
  const full = await s.startPlant({ plantId: 'radish', mode: 'today' }, 's2');
  assert.equal(!full.ok && full.error.code, 'slots_full');
  assert.equal(canStartPlant('tulsi', free).allowed, false);
});

