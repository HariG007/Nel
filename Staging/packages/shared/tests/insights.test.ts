import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mandiFor, priceSummary, pickPrice, perKg, shownPerKg, commodityLabel, weatherGroup, weatherConditions, weatherTip, pestsFor, recipesFor,
  canShowPartner, showStruggles, STRUGGLE_NAME, CHEMICAL_NOTE, PANCHAGAVYA, NSKE, PESTS, WEATHER_TIPS, type PricePoint, type PartnerCard, type PartnerMemory,
} from '../src/domain/insights.ts';
import { addDays } from '../src/domain/time.ts';
import { LAUNCH_PLANT_IDS } from '../src/domain/plants.ts';

const TODAY = '2026-12-14';
const series = (fromAgo: number, toAgo: number, modal: (ago: number) => number): PricePoint[] => {
  const out: PricePoint[] = [];
  for (let ago = fromAgo; ago >= toAgo; ago--) out.push({ day: addDays(TODAY, -ago), modal: modal(ago) });
  return out;
};

test('market price: per kg is the quintal price / 100; microgreens compare to the mature crop; sunflower and moong are hidden', () => {
  assert.equal(perKg(4250), 42.5);
  assert.equal(mandiFor('coriander')?.label, 'same');
  assert.equal(mandiFor('methi')?.label, 'mature_leaf');
  assert.equal(mandiFor('radish')?.label, 'mature_root');
  assert.equal(mandiFor('sunflower'), null);
  assert.equal(mandiFor('moong'), null);
});

test('market price: this week against last week, within ±5% is steady, four weekly points oldest first', () => {
  const up = priceSummary(series(27, 0, (ago) => (ago < 7 ? 4400 : 4000)), TODAY);
  assert.ok(up);
  assert.equal(up.trend, 'up');
  assert.equal(up.changePct, 10);
  assert.equal(up.perKg, 44);
  assert.deepEqual(up.weeks, [40, 40, 40, 44]);
  assert.equal(up.asOf, TODAY);
  const steady = priceSummary(series(13, 0, (ago) => (ago < 7 ? 4100 : 4000)), TODAY);
  assert.equal(steady?.trend, 'steady');
  assert.deepEqual(steady?.weeks, [null, null, 40, 41]);
  const down = priceSummary(series(13, 1, (ago) => (ago < 7 ? 3000 : 4000)), TODAY);
  assert.equal(down?.trend, 'down');
  assert.equal(down?.changePct, -25);
  assert.equal(down?.asOf, addDays(TODAY, -1));
});

test('market price: a week without a city report falls back to the state average, then hides', () => {
  const stale = series(20, 7, () => 4000);
  const state = series(6, 0, () => 5000);
  assert.equal(priceSummary(stale, TODAY), null);
  assert.equal(pickPrice(stale, state, TODAY)?.scope, 'state');
  assert.equal(pickPrice(stale, [], TODAY), null);
  assert.equal(pickPrice(series(3, 0, () => 4000), state, TODAY)?.scope, 'city');
  // Future-dated, zero and garbage reports never count.
  assert.equal(priceSummary([{ day: addDays(TODAY, 1), modal: 4000 }, { day: TODAY, modal: 0 }], TODAY), null);
});

test('weather: city-level rules by plant group, heat before humidity before cold, pudina ignores cold', () => {
  assert.equal(weatherGroup('mustard'), 'microgreens');
  assert.equal(weatherGroup('moong'), 'sprouts');
  assert.equal(weatherGroup('palak'), 'leafy');
  assert.equal(weatherGroup('pudina'), 'pudina');
  const hotHumid = { day: TODAY, max: 36, min: 26, humidity: 85, rainChance: 10 };
  assert.deepEqual(weatherConditions(hotHumid), ['hot', 'humid']);
  assert.equal(weatherTip('mustard', hotHumid)?.condition, 'hot');
  assert.deepEqual(weatherConditions({ day: TODAY, max: 35, min: 18, humidity: 80, rainChance: 59 }), []);
  assert.deepEqual(weatherConditions({ day: TODAY, max: 27, min: 15, humidity: 60, rainChance: 60 }), ['humid', 'cold']);
  assert.equal(weatherTip('pudina', { day: TODAY, max: 27, min: 15, humidity: 60, rainChance: 0 }), null);
  assert.equal(weatherTip('coriander', { day: TODAY, max: 27, min: 15, humidity: 60, rainChance: 0 })?.tip, 'Expect slower growth.');
  assert.equal(weatherTip('moong', { day: TODAY, max: 30, min: 22, humidity: 60, rainChance: 10 }), null);
  for (const c of Object.values(WEATHER_TIPS)) for (const tip of Object.values(c)) assert.ok(tip === null || /\.$/.test(tip));
});

test('pests: every launch plant but pudina has entries with a fix and a source; no chemicals anywhere', () => {
  for (const id of LAUNCH_PLANT_IDS) {
    const list = pestsFor(id);
    if (id === 'pudina') { assert.equal(list.length, 0); continue; }
    assert.ok(list.length > 0, id);
    for (const p of list) assert.ok(p.fix && p.looks && p.source.name, `${id}: ${p.problem}`);
  }
  assert.ok(pestsFor('radish').some((p) => p.harmless), 'root hairs are listed as harmless');
  assert.ok(pestsFor('moong')[0]?.discard, 'spoiled sprouts are thrown away');
  const text = JSON.stringify([PESTS, PANCHAGAVYA, NSKE, WEATHER_TIPS]).toLowerCase();
  for (const word of ['malathion', 'imidacloprid', 'chlorpyrifos', 'dimethoate', 'carbaryl', 'ml/ha', 'insecticide']) assert.ok(!text.includes(word), word);
  assert.match(CHEMICAL_NOTE, /KVK/);
});

test('recipes: only for plants that take feeding, balcony Panchagavya is one tenth of TNAU, sprayed at 3%', () => {
  assert.equal(recipesFor('mustard', false).length, 0);
  assert.equal(recipesFor('moong', false).length, 0);
  assert.equal(recipesFor('onion', false).length, 0);
  assert.equal(recipesFor('onion', true).length, 2);
  assert.deepEqual(recipesFor('coriander', false).map((r) => r.id), ['panchagavya', 'nske']);
  assert.deepEqual(PANCHAGAVYA.ingredients, ['Cow dung 500 g', 'Ghee 100 ml', 'Cow urine 300 ml', 'Milk 200 ml', 'Curd 200 ml']);
  assert.match(PANCHAGAVYA.howToUse, /30 ml in 1 litre/);
  assert.ok(NSKE.steps.some((s) => s.includes('3:30 pm')));
  for (const r of [PANCHAGAVYA, NSKE]) {
    assert.ok(r.scaledByUs, 'home-scale numbers wait for the expert');
    assert.ok(r.sources.every((s) => s.url?.startsWith('https://')));
  }
});

test('struggles near you: city level, only with at least 5 growers of that plant', () => {
  assert.equal(showStruggles(4, 3), false);
  assert.equal(showStruggles(5, 0), false);
  assert.equal(showStruggles(5, 1), true);
  assert.equal(STRUGGLE_NAME.aphids, 'aphids');
  for (const name of Object.values(STRUGGLE_NAME)) assert.equal(name, name.toLowerCase(), 'reads mid-sentence');
});

test('sponsored card: flag, setting, matching product, paperwork, hide, not interested, one a session, three days a week', () => {
  const organic: PartnerCard = { partnerId: 'p1', name: 'Sample partner', product: 'Vermicompost 1 kg', type: 'organic', url: null, fcoOnFile: true };
  const base: PartnerMemory = { flag: true, setting: true, hidden: [], notInterested: [], sessionCard: null, shownDays: [] };
  const ok = (over: Partial<Parameters<typeof canShowPartner>[0]>, memory: Partial<PartnerMemory> = {}) =>
    canShowPartner({ plantId: 'coriander', choice: 'natural', potted: false, card: organic, today: TODAY, ...over, memory: { ...base, ...memory } });
  assert.equal(ok({}), true);
  assert.equal(ok({}, { flag: false }), false, 'feature flag off');
  assert.equal(ok({}, { setting: false }), false, 'grower switched partner suggestions off');
  assert.equal(ok({ plantId: 'mustard' }), false, 'no card on plants that need no fertiliser');
  assert.equal(ok({ choice: 'later' }), false);
  assert.equal(ok({ choice: 'artificial' }), false, 'organic product never shows under artificial');
  assert.equal(ok({ card: { ...organic, fcoOnFile: false } }), false, 'no FCO paperwork, no card');
  assert.equal(ok({}, { hidden: ['p1'] }), false);
  assert.equal(ok({}, { notInterested: ['feeding:coriander'] }), false);
  assert.equal(ok({ plantId: 'palak' }, { notInterested: ['feeding:coriander'] }), true, 'not interested is per plant');
  assert.equal(ok({}, { sessionCard: 'p2:palak' }), false, 'one card a session');
  assert.equal(ok({}, { sessionCard: 'p1:coriander' }), true, 'the same card can be seen again');
  const three = [addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -3)];
  assert.equal(ok({}, { shownDays: three }), false, 'three days this week already');
  assert.equal(ok({}, { shownDays: [...three.slice(0, 2), TODAY] }), true, 'today already counted');
  assert.equal(ok({}, { shownDays: [addDays(TODAY, -7), addDays(TODAY, -8), addDays(TODAY, -9)] }), true, 'older days drop out');
});

test('market price: the change matches the weekly prices as shown, and names read cleanly', () => {
  // Week averages ₹44.4 and ₹39.6 show as ₹44 and ₹40, so the change reads 10%, not the unrounded 12%.
  const p = priceSummary(series(13, 0, (ago) => (ago < 7 ? 4440 : 3960)), TODAY);
  assert.deepEqual(p?.weeks.slice(2), [39.6, 44.4]);
  assert.equal(p?.changePct, 10);
  assert.equal(shownPerKg(44.4), 44);
  assert.equal(shownPerKg(8.25), 8.3);
  assert.equal(commodityLabel('Coriander(Leaves)'), 'Coriander (leaves)');
  assert.equal(commodityLabel(' Spinach '), 'Spinach');
  assert.equal(commodityLabel('Onion Green'), 'Onion Green');
});
