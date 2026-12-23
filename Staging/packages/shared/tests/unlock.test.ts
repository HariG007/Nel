import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canStartPlant, canUnlockWithCredits, PLUS_PLANS, PLUS_TRIAL_DAYS, tierPlants, tierProgress } from '../src/domain/entitlement.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const free = { xp: 0, harvests: 0, permanent: [] as const, sub: 'free' as const };

test('tier progress: the closer of XP and harvests, capped at the goal', () => {
  assert.deepEqual(tierProgress(1, 240, 0), { xp: { have: 240, need: 500 }, harvests: { have: 0, need: 1 }, ratio: 0.48 });
  assert.equal(tierProgress(1, 100, 1).ratio, 1);
  assert.deepEqual(tierProgress(2, 9000, 7).xp, { have: 1500, need: 1500 });
  assert.equal(tierProgress(3, 1500, 20).harvests, null); // Tier 3 has no harvest path
  assert.equal(tierProgress(3, 1500, 20).ratio, 0.5);
  assert.equal(tierProgress(4, 1000, 5).ratio, 0.5);
});

test('tier plants: two per tier, launch plants never listed', () => {
  assert.deepEqual(tierPlants(1).sort(), ['tulsi', 'wheatgrass']);
  assert.equal(tierPlants(2).length, 2);
  assert.equal(tierPlants(4).length, 2);
});

test('credit unlock: launch and open plants are refused, the price is the tier price', () => {
  assert.equal(canUnlockWithCredits('mustard', { ...free, credits: 999 }), 'launch');
  assert.equal(canUnlockWithCredits('tulsi', { ...free, xp: 500, credits: 0 }), 'open');
  assert.equal(canUnlockWithCredits('tulsi', { ...free, credits: 99 }), 'credits');
  assert.equal(canUnlockWithCredits('tulsi', { ...free, credits: 100 }), 'ok');
  assert.equal(canUnlockWithCredits('okra', { ...free, credits: 499 }), 'credits');
  // Sprout+ opens a plant but does not make it permanent, so buying it for good is still allowed.
  assert.equal(canUnlockWithCredits('tulsi', { ...free, sub: 'active', credits: 100 }), 'ok');
});

test('Sprout+ plans: rupee prices and a trial are drafts', () => {
  assert.deepEqual(PLUS_PLANS.map((p) => p.price), [49, 399]);
  assert.equal(PLUS_TRIAL_DAYS, 7);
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
  assert.equal(r.data.sub, 'free');
  const tulsi = r.data.entries.find((e) => e.plant.id === 'tulsi');
  assert.equal(tulsi?.state, 'locked');
  assert.equal(tulsi?.unlock?.credits, 100);
  assert.equal(tulsi?.unlock?.xp.have, 240);
  const mustard = r.data.entries.find((e) => e.plant.id === 'mustard');
  assert.equal(mustard?.via, 'launch');
  assert.equal(mustard?.unlock, undefined);
});

test('unlock with credits: spends once, opens the whole tier for good, survives a lapse', async () => {
  const s = svc();
  const a = await s.unlockWithCredits('tulsi', 'k1');
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.deepEqual([...a.data.unlocked].sort(), ['tulsi', 'wheatgrass']);
  assert.equal(a.data.credits, 20);
  // A retried request never pays twice.
  const again = await s.unlockWithCredits('tulsi', 'k1');
  assert.ok(again.ok && again.data.credits === 20);
  // A second key for the same tier is refused: it is already open.
  const twice = await s.unlockWithCredits('wheatgrass', 'k2');
  assert.equal(!twice.ok && twice.error.code, 'already_open');
  const ledger = await s.getLedger();
  assert.ok(ledger.ok && ledger.data.filter((l) => l.reason === 'spend_tier_unlock').length === 1);
  const me = await s.getMe();
  assert.ok(me.ok && me.data.permanentUnlocks.includes('wheatgrass'));
  const cat = await s.getCatalog();
  assert.ok(cat.ok && cat.data.entries.find((e) => e.plant.id === 'tulsi')?.via === 'earned');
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

test('Sprout+: opens locked plants for new starts; a lapse closes them but keeps the grow', async () => {
  const s = svc();
  const buy = await s.startPurchase('monthly', 'b1');
  assert.ok(buy.ok && buy.data.sub === 'trial' && buy.data.renewsOn === '2026-12-20');
  const cat = await s.getCatalog();
  assert.ok(cat.ok);
  if (!cat.ok) return;
  assert.ok(cat.data.entries.filter((e) => e.plant.tier > 0).every((e) => e.state !== 'locked' && e.via === 'sprout_plus'));
  // Free a slot first: the sample garden is full.
  const garden = await s.getGarden();
  assert.ok(garden.ok);
  if (!garden.ok) return;
  const fail = await s.failGrow(garden.data[0]!.id, 'forgot', 'f1');
  assert.ok(fail.ok);
  const started = await s.startPlant({ plantId: 'okra', mode: 'today' }, 's1');
  assert.ok(started.ok);
  s.devSetSub('expired');
  const after = await s.getCatalog();
  assert.ok(after.ok && after.data.entries.find((e) => e.plant.id === 'okra')?.state === 'growing');
  assert.ok(after.ok && after.data.entries.find((e) => e.plant.id === 'brinjal')?.state === 'locked');
  const restore = await s.restorePurchases();
  assert.ok(restore.ok && restore.data.sub === 'expired' && restore.data.renewsOn === null);
});

test('Sprout+: a bad plan is refused; buying while subscribed changes nothing', async () => {
  const s = svc();
  const bad = await s.startPurchase('weekly' as never, 'b0');
  assert.equal(!bad.ok && bad.error.code, 'bad_plan');
  s.devSetSub('active');
  const again = await s.startPurchase('yearly', 'b1');
  assert.ok(again.ok && again.data.sub === 'active');
});

test('Sprout+: coming back after it ended starts a paid period, no second trial', async () => {
  const s = svc();
  s.devSetSub('expired');
  const back = await s.startPurchase('yearly', 'b1');
  assert.ok(back.ok && back.data.sub === 'active' && back.data.renewsOn === '2027-12-13');
  const me = await s.getMe();
  assert.ok(me.ok && me.data.subRenewsOn === '2027-12-13');
});

test('Sprout+: pending and billing-unavailable phones cannot buy', async () => {
  const s = svc();
  s.devSetSub('pending');
  const p = await s.startPurchase('monthly', 'b1');
  assert.equal(!p.ok && p.error.code, 'purchase_pending');
  s.devSetSub('billing_unavailable');
  const b = await s.startPurchase('monthly', 'b2');
  assert.equal(!b.ok && b.error.code, 'billing_unavailable');
});

test('start a plant: locked plants and full slots are refused by the server', async () => {
  const s = svc();
  const locked = await s.startPlant({ plantId: 'tulsi', mode: 'today' }, 's1');
  assert.equal(!locked.ok && locked.error.code, 'plant_locked');
  const full = await s.startPlant({ plantId: 'radish', mode: 'today' }, 's2');
  assert.equal(!full.ok && full.error.code, 'slots_full');
  assert.equal(canStartPlant('tulsi', free).allowed, false);
});

test('Sprout+ offer: one source for the card, the timeline and the button', async () => {
  const { plusOffer, yearlySavePct } = await import('../src/domain/entitlement.ts');
  const m = plusOffer('monthly', 'free', '2026-12-24');
  assert.deepEqual([m.perMonth, m.billed, m.period, m.trial, m.trialDays, m.chargeOn, m.renewsOn, m.savePct], [49, 49, 'month', true, 7, '2026-12-31', '2027-01-30', 0]);
  const y = plusOffer('yearly', 'free', '2026-12-24');
  assert.deepEqual([y.perMonth, y.billed, y.period, y.chargeOn, y.renewsOn, y.savePct], [33, 399, 'year', '2026-12-31', '2027-12-31', 32]);
  // A returning grower has no trial: charged today, renews a period later.
  for (const sub of ['expired', 'refunded', 'trial', 'active'] as const) {
    const r = plusOffer('yearly', sub, '2026-12-24');
    assert.equal(r.trial, false); assert.equal(r.trialDays, 0); assert.equal(r.chargeOn, '2026-12-24'); assert.equal(r.renewsOn, '2027-12-24');
  }
  // Across a month end and a leap day the dates stay real IST days.
  assert.equal(plusOffer('monthly', 'free', '2028-02-25').chargeOn, '2028-03-03');
  assert.equal(plusOffer('yearly', 'expired', '2028-02-29').renewsOn, '2029-02-28');
  assert.equal(yearlySavePct(), 32);
});
