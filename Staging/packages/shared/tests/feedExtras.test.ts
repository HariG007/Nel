import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canPickStake, cheersHelped, FACT_LIBRARY, factOfDay, resolveStake, STAKE_POINTS, stakeEligible, stakePoints, stakeResolvesBy, weatherExtreme,
  type PlantFact,
} from '../src/domain/feedExtras.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('fact library: a line for each day of the year, every one in all three languages, short enough for one card', () => {
  const rotation = FACT_LIBRARY.filter((f) => f.on === null);
  assert.equal(rotation.length, 365);
  const kinds = new Set(FACT_LIBRARY.map((f) => f.kind));
  for (const k of ['fact', 'tip', 'line', 'impact']) assert.ok(kinds.has(k as never), `has ${k}`);
  // No kind runs more than three days in a row, so the card keeps changing character.
  let run = 1;
  for (let i = 1; i < rotation.length; i++) { run = rotation[i]!.kind === rotation[i - 1]!.kind ? run + 1 : 1; assert.ok(run <= 3, `${rotation[i]!.id} repeats its kind`); }
  for (const f of FACT_LIBRARY) {
    for (const l of ['en', 'ta', 'kn'] as const) {
      assert.ok(f.text[l].length > 10, `${f.id} ${l}`);
      assert.ok(f.text[l].length <= 140, `${f.id} ${l} is ${f.text[l].length} characters`);
    }
  }
  assert.equal(new Set(FACT_LIBRARY.map((f) => f.id)).size, FACT_LIBRARY.length);
});

test('fact of the day: drafts only in the preview, stable for a day, changes the next day', () => {
  assert.equal(factOfDay(FACT_LIBRARY, '2026-12-13'), null);
  const a = factOfDay(FACT_LIBRARY, '2026-12-13', { allowDrafts: true });
  assert.ok(a);
  assert.equal(factOfDay(FACT_LIBRARY, '2026-12-13', { allowDrafts: true })?.id, a?.id);
  assert.notEqual(factOfDay(FACT_LIBRARY, '2026-12-14', { allowDrafts: true })?.id, a?.id);
});

test('fact of the day: a scheduled fact wins its day; plants you grow come up on alternate days', () => {
  const lib: PlantFact[] = [
    ...FACT_LIBRARY.map((f) => ({ ...f, reviewed: true })),
    { id: 'pongal', kind: 'line', plants: [], on: '2027-01-14', reviewed: true, text: { en: 'Happy Pongal from the garden!', ta: 'இனிய பொங்கல் வாழ்த்துகள்!', kn: 'ಸಂಕ್ರಾಂತಿಯ ಶುಭಾಶಯಗಳು!' } },
  ];
  assert.equal(factOfDay(lib, '2027-01-14')?.id, 'pongal');
  assert.equal(factOfDay(lib, '2027-06-05')?.id, 'w_environment_2027');
  // Over two weeks, a methi grower sees the methi fact at least once and general tips too.
  const seen = new Set<string>();
  for (let d = 1; d <= 14; d++) seen.add(factOfDay(lib, `2027-02-${String(d).padStart(2, '0')}`, { myPlants: ['methi'] })!.id);
  const methi = lib.filter((f) => f.plants.includes('methi')).map((f) => f.id);
  assert.ok([...seen].some((id) => methi.includes(id)));
  assert.ok(seen.size >= 5);
  assert.ok(![...seen].includes('pongal'));
});

test('weather extremes: heat above 38 °C, heavy rain from 64.5 mm, a humid spell of 2 days', () => {
  const calm = { maxC: 33, rainMm: 2, humidityPct: 60, humidDays: 0 };
  assert.equal(weatherExtreme(calm), null);
  assert.equal(weatherExtreme({ ...calm, maxC: 38 }), null);
  assert.equal(weatherExtreme({ ...calm, maxC: 38.5 }), 'heat');
  assert.equal(weatherExtreme({ ...calm, rainMm: 64.5 }), 'heavy_rain');
  assert.equal(weatherExtreme({ ...calm, humidityPct: 90, humidDays: 1 }), null);
  assert.equal(weatherExtreme({ ...calm, humidityPct: 90, humidDays: 2 }), 'humid');
});

test('stake eligibility: growers can opt out; no stake on harvest day or after', () => {
  const g = { optedOut: false, status: 'growing' as const, day: 4, totalDays: 8 };
  assert.equal(stakeEligible(g), true);
  assert.equal(stakeEligible({ ...g, optedOut: true }), false);
  assert.equal(stakeEligible({ ...g, day: 8 }), false);
  assert.equal(stakeEligible({ ...g, status: 'harvested' }), false);
});

test('stake picks: once, never on your own plant, closed when the resolve window starts', () => {
  const s = { growerId: 'u_meena', openedAt: '2026-12-13T00:00:00.000Z', resolved: null, myPick: null };
  const at = (h: number) => new Date(Date.parse(s.openedAt) + h * 3600_000);
  assert.deepEqual(canPickStake(s, 'u_me', at(5)), { ok: true });
  assert.deepEqual(canPickStake(s, 'u_meena', at(5)), { ok: false, reason: 'own' });
  assert.deepEqual(canPickStake({ ...s, myPick: 'survive' }, 'u_me', at(5)), { ok: false, reason: 'picked' });
  assert.deepEqual(canPickStake(s, 'u_me', at(24)), { ok: false, reason: 'closed' });
  assert.deepEqual(canPickStake({ ...s, resolved: 'survive' }, 'u_me', at(5)), { ok: false, reason: 'resolved' });
});

test('stake outcome: from the next check-ins 24 to 48 hours later', () => {
  const s = { openedAt: '2026-12-13T00:00:00.000Z', vitalityBefore: 80 };
  const h = (n: number) => new Date(Date.parse(s.openedAt) + n * 3600_000).toISOString();
  assert.equal(resolveStake(s, [], new Date(h(30))), null);
  assert.equal(resolveStake(s, [{ at: h(10), passed: true, vitality: 80 }], new Date(h(30))), null); // too early to count
  assert.equal(resolveStake(s, [{ at: h(26), passed: true, vitality: 72 }], new Date(h(30))), 'survive');
  assert.equal(resolveStake(s, [{ at: h(26), passed: true, vitality: 65 }], new Date(h(30))), 'struggle');
  assert.equal(resolveStake(s, [{ at: h(26), passed: false, vitality: 0, failed: true }], new Date(h(30))), 'struggle');
  assert.equal(resolveStake(s, [], new Date(h(49))), 'struggle'); // no check-in in time
  assert.equal(stakeResolvesBy('2026-12-13T20:00:00.000Z'), '2026-12-16'); // 48 h later is the 16th in IST
});

test('stake points: 2 for taking part, 12 when right, nothing before it resolves', () => {
  assert.equal(stakePoints('survive', 'survive'), STAKE_POINTS.join + STAKE_POINTS.correct);
  assert.equal(stakePoints('struggle', 'survive'), 2);
  assert.equal(stakePoints('survive', null), 0);
  assert.equal(stakePoints(null, 'survive'), 0);
});

test('impact: distinct plants cheered this month that reached Day 7 or harvest this month', () => {
  const now = new Date('2026-12-20T06:00:00.000Z');
  const plants = [
    { growId: 'a', startedOn: '2026-12-01', harvestedOn: null }, // Day 7 on the 7th
    { growId: 'b', startedOn: '2026-12-18', harvestedOn: null }, // Day 7 not yet
    { growId: 'c', startedOn: '2026-11-20', harvestedOn: '2026-12-03' }, // harvested this month
    { growId: 'd', startedOn: '2026-12-02', harvestedOn: null, failedOn: '2026-12-05' }, // failed before Day 7
    { growId: 'e', startedOn: '2026-11-01', harvestedOn: '2026-11-10' }, // last month
  ];
  const cheers = [
    { growId: 'a', at: '2026-12-02T04:00:00.000Z' }, { growId: 'a', at: '2026-12-03T04:00:00.000Z' },
    { growId: 'b', at: '2026-12-19T04:00:00.000Z' }, { growId: 'c', at: '2026-12-01T04:00:00.000Z' },
    { growId: 'd', at: '2026-12-03T04:00:00.000Z' }, { growId: 'e', at: '2026-12-01T04:00:00.000Z' },
  ];
  assert.equal(cheersHelped(cheers, plants, now), 2);
  // A cheer from last month (IST) does not count this month.
  assert.equal(cheersHelped([{ growId: 'a', at: '2026-11-30T19:00:00.000Z' }], plants, now), 1); // 12:30 am on Dec 1 in IST
  assert.equal(cheersHelped([{ growId: 'a', at: '2026-11-30T18:00:00.000Z' }], plants, now), 0); // 11:30 pm on Nov 30 in IST
  assert.equal(cheersHelped([{ growId: 'a', at: '2026-12-02T04:00:00.000Z' }], plants, new Date('2027-01-02T06:00:00.000Z')), 0);
});

const NOW = new Date('2026-12-13T06:30:00.000Z');

test('service: fact of the day, stakes in order, a pick counts once', async () => {
  const s = createMockService({ latencyMs: 0, now: () => NOW });
  const f = await s.getFactOfDay();
  assert.ok(f.ok && f.data && f.data.day === '2026-12-13');
  const st = await s.getStakes();
  assert.ok(st.ok);
  if (!st.ok) return;
  assert.deepEqual(st.data.map((x) => x.id), ['st_meena', 'st_divya', 'st_ravi']);
  assert.equal(st.data[2]?.points, 2);
  const pick = await s.pickStake('st_meena', 'survive', 'k1');
  assert.ok(pick.ok && pick.data.myPick === 'survive' && pick.data.counts.survive === 42);
  const again = await s.pickStake('st_meena', 'survive', 'k1');
  assert.ok(again.ok && again.data.counts.survive === 42);
  const twice = await s.pickStake('st_meena', 'struggle', 'k2');
  assert.equal(!twice.ok && twice.error.code, 'stake_picked');
  const closed = await s.pickStake('st_divya', 'struggle', 'k3');
  assert.equal(!closed.ok && closed.error.code, 'stake_picked');
});

test('service: impact counts sample cheers and new ones', async () => {
  const s = createMockService({ latencyMs: 0, now: () => NOW });
  const before = await s.getImpact();
  assert.ok(before.ok);
  if (!before.ok) return;
  // Sample: one harvested on the 9th, one reached Day 7 on the 8th, one failed on Day 4.
  assert.equal(before.data.helped, 2);
  await s.cheer('pg_f_3', 'adore', 'c1'); // Divya's methi: Day 6 today, started on the 8th, so no Day 7 yet
  await s.cheer('pg_f_6', 'adore', 'c2'); // Farhan's coriander: Day 11, reached Day 7 on the 9th
  const after = await s.getImpact();
  assert.ok(after.ok && after.data.helped === 3 && after.data.growingNow > 0);
});
