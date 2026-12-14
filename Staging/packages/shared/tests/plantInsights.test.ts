import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMockService } from '../src/services/mock/mockService.ts';
import { sampleInsights } from '../src/services/mock/insights.ts';

const NOW = new Date('2026-12-14T04:00:00.000Z'); // 9:30 am IST

test('plant insights: coriander in Bengaluru has a city price, 4 forecast days, pests with the monthly note and struggles, and recipes', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const r = await svc.getPlantInsights('g_2');
  assert.ok(r.ok);
  const d = r.data;
  assert.equal(d.plantId, 'coriander');
  assert.equal(d.city, 'Bengaluru');
  assert.equal(d.sample, true);
  assert.equal(d.price?.scope, 'city');
  assert.equal(d.price?.commodity, 'Coriander(Leaves)');
  assert.equal(d.price?.summary.trend, 'up');
  assert.equal(d.price?.summary.weeks.length, 4);
  assert.ok((d.price?.summary.perKg ?? 0) > 20 && (d.price?.summary.perKg ?? 0) < 80, 'a believable wholesale ₹/kg');
  assert.equal(d.weather?.days.length, 4);
  assert.equal(d.weather?.days[0]?.day, '2026-12-14');
  assert.ok(d.weather?.days.every((x) => x.min < 18 ? x.tip === 'Expect slower growth.' : true));
  assert.match(d.pests?.monthNote ?? '', /Aphids/);
  assert.deepEqual(d.pests?.struggles, { problem: 'aphids', reporters: 3 });
  assert.deepEqual(d.feeding.recipes.map((x) => x.id), ['panchagavya', 'nske']);

  // A Plant Doctor report this week adds one grower to the struggles count.
  await svc.reportProblem('g_2', { symptom: 'bugs', problem: 'aphids', helped: null }, 'k1');
  await svc.reportProblem('g_2', { symptom: 'bugs', problem: 'aphids', helped: true }, 'k1');
  const again = await svc.getPlantInsights('g_2');
  assert.ok(again.ok);
  assert.equal(again.data.pests?.struggles?.reporters, 4);
});

test('plant insights: mustard microgreens compare to the mature leaf and need no feeding, so no recipes or partner', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const r = await svc.getPlantInsights('g_1');
  assert.ok(r.ok);
  assert.equal(r.data.price?.label, 'mature_leaf');
  assert.equal(r.data.feeding.state, 'not_needed');
  assert.equal(r.data.feeding.recipes.length, 0);
  assert.equal(r.data.feeding.partner, null);
  assert.equal(r.data.pests?.entries[0]?.problem, 'Mold, damping off');
});

test('plant insights: errors and scenarios', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const missing = await svc.getPlantInsights('nope');
  assert.equal(missing.ok, false);
  svc.options.scenario = 'offline';
  const off = await svc.getPlantInsights('g_1');
  assert.ok(!off.ok && off.error.kind === 'offline');
});

test('sample data has the gaps a real feed has: state average, hidden cards, no area', () => {
  const base = { growId: 'x', choice: null, potted: false, now: NOW, reports: [] } as const;
  const mint = sampleInsights({ ...base, plantId: 'pudina', city: 'Mysuru' });
  assert.equal(mint.price?.scope, 'state');
  assert.equal(mint.price?.place, 'Karnataka');
  assert.equal(mint.pests, null, 'pudina pests wait for the expert');
  assert.equal(sampleInsights({ ...base, plantId: 'mustard', city: 'Madurai' }).price, null, 'no market reports anywhere in the state');
  assert.equal(sampleInsights({ ...base, plantId: 'sunflower', city: 'Bengaluru' }).price, null, 'not traded at mandis');
  const far = sampleInsights({ ...base, plantId: 'coriander', city: 'Mangaluru' });
  assert.equal(far.weather, null);
  assert.equal(far.price?.scope, 'state');
  const none = sampleInsights({ ...base, plantId: 'coriander', city: null });
  assert.equal(none.price, null);
  assert.equal(none.weather, null);
  assert.equal(none.pests?.struggles, null, 'no city, no struggles line');
  const chennai = sampleInsights({ ...base, plantId: 'keerai', city: 'Chennai' });
  assert.ok(chennai.weather?.days.some((x) => x.condition === 'humid'), 'December monsoon humidity in Chennai');
  const keeraiBlr = sampleInsights({ ...base, plantId: 'keerai', city: 'Bengaluru' });
  assert.equal(keeraiBlr.pests?.struggles, null, 'under 5 growers in the city: no struggles line');
  const potted = sampleInsights({ ...base, plantId: 'coriander', city: 'Bengaluru', choice: 'artificial' });
  assert.equal(potted.feeding.partner?.type, 'npk');
});
