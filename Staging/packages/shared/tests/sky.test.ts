import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayPhase, dropDiameter, nextPhaseChange, parseSkyNow, parseSkyWeather, planRain, rainPreset,
  skyFromWmo, skyIsDark, sprayArc, sprayCount, sunTimes, terminalSpeed, boltPath, SKY_STALE_MS,
} from '../src/domain/sky.ts';
import { seeded } from '../src/domain/celebrate.ts';

const BLR = { lat: 12.9716, lng: 77.5946 };
const ist = (s: string) => new Date(`${s}+05:30`);
const clock = (ms: number) => new Date(ms + 330 * 60_000).toISOString().slice(11, 16);

test('Bengaluru sunrise and sunset match the almanac within a few minutes', () => {
  const jan = sunTimes(ist('2027-01-02T12:00:00'), BLR.lat, BLR.lng)!;
  assert.ok(Math.abs(Date.parse('2027-01-02T06:42:00+05:30') - jan.rise) < 5 * 60_000, clock(jan.rise));
  assert.ok(Math.abs(Date.parse('2027-01-02T18:05:00+05:30') - jan.set) < 5 * 60_000, clock(jan.set));
  const may = sunTimes(ist('2027-05-15T12:00:00'), BLR.lat, BLR.lng)!;
  assert.ok(may.set - Date.parse('2027-05-15T00:00:00+05:30') > jan.set - Date.parse('2027-01-02T00:00:00+05:30'), 'May sets later than January');
  assert.equal(sunTimes(new Date(), 95, 0), null);
  assert.equal(sunTimes(new Date(), NaN, 0), null);
});

test('the part of the day follows the sun at the city, whatever the phone clock', () => {
  assert.equal(dayPhase(ist('2027-01-02T06:20:00'), BLR.lat, BLR.lng), 'morning'); // dawn: 30 min before sunrise
  assert.equal(dayPhase(ist('2027-01-02T06:05:00'), BLR.lat, BLR.lng), 'night');
  assert.equal(dayPhase(ist('2027-01-02T13:00:00'), BLR.lat, BLR.lng), 'afternoon');
  assert.equal(dayPhase(ist('2027-01-02T17:00:00'), BLR.lat, BLR.lng), 'evening');
  assert.equal(dayPhase(ist('2027-01-02T18:50:00'), BLR.lat, BLR.lng), 'night');
  assert.equal(dayPhase(ist('2027-01-02T23:30:00'), BLR.lat, BLR.lng), 'night');
  // The same instant written in another zone is the same phase.
  assert.equal(dayPhase(new Date('2027-01-02T07:30:00Z'), BLR.lat, BLR.lng), 'afternoon');
  // No coordinates: the IST clock.
  assert.equal(dayPhase(ist('2027-01-02T08:00:00')), 'morning');
  assert.equal(dayPhase(ist('2027-01-02T20:00:00')), 'night');
});

test('the next change is the next cut, never more than an hour away', () => {
  const at = ist('2027-01-02T13:00:00');
  const next = nextPhaseChange(at, BLR.lat, BLR.lng);
  assert.ok(next > at.getTime() && next - at.getTime() <= 60 * 60_000);
  const late = ist('2027-01-02T16:20:00');
  const cut = nextPhaseChange(late, BLR.lat, BLR.lng);
  assert.equal(dayPhase(new Date(cut + 1000), BLR.lat, BLR.lng), 'evening');
  assert.equal(dayPhase(new Date(cut - 1000), BLR.lat, BLR.lng), 'afternoon');
});

test('drop sizes follow Marshall–Palmer, always in range, bigger in harder rain', () => {
  const r = seeded(7);
  let lightSum = 0; let heavySum = 0;
  for (let i = 0; i < 2000; i++) {
    const u = r();
    const a = dropDiameter(u, 5, false); const b = dropDiameter(u, 50, false); const c = dropDiameter(u, 0.6, true);
    assert.ok(a >= 0.3 && a <= 5.5 && b >= 0.3 && b <= 5.5 && c >= 0.1 && c <= 0.5);
    lightSum += a; heavySum += b;
  }
  assert.ok(heavySum > lightSum);
  assert.ok(Number.isFinite(dropDiameter(NaN, 5, false)));
  assert.ok(dropDiameter(1, 5, false) <= 5.5);
});

test('falling speeds match Atlas 1973', () => {
  assert.ok(Math.abs(terminalSpeed(0.5) - 2.06) < 0.1);
  assert.ok(Math.abs(terminalSpeed(2) - 6.49) < 0.1);
  assert.ok(terminalSpeed(5) > 8.9 && terminalSpeed(5) < 9.65);
  assert.ok(terminalSpeed(0) >= 0.3 && terminalSpeed(-1) >= 0.3);
});

test('rain plan: seeded, bounded, near drops land on the header or the page edge', () => {
  const a = planRain('heavy', 390, 112, 160, 3);
  const b = planRain('heavy', 390, 112, 160, 3);
  assert.deepEqual(a, b);
  assert.equal(a.length, 160);
  assert.equal(planRain('clear', 390, 112, 100).length, 0);
  assert.equal(planRain('rain', 0, 112, 100).length, 0);
  assert.equal(planRain('rain', 390, 112, 9999).length, 400);
  const near = a.filter((d) => d.layer === 2);
  assert.ok(near.every((d) => d.hits && d.landY <= 113 && d.landY >= 18));
  assert.ok(near.some((d) => d.landY < 100) && near.some((d) => d.landY === 113));
  assert.ok(a.filter((d) => d.layer < 2).every((d) => !d.hits && d.landY > 112));
  for (const d of a) {
    assert.ok(d.period > 0 && d.phase >= 0 && d.phase < d.period && d.vy > 0 && d.opacity > 0 && d.opacity <= 1);
    assert.ok(Math.abs(d.vy - terminalSpeed(d.diameter) * 52 * [0.42, 0.68, 1][d.layer]) < 1e-6);
  }
  // Small drops slant more: same wind, slower fall.
  const slow = a.reduce((m, d) => (d.layer === 2 && d.vy < m.vy ? d : m), near[0]!);
  const fast = a.reduce((m, d) => (d.layer === 2 && d.vy > m.vy ? d : m), near[0]!);
  assert.ok(slow.vx / slow.vy > fast.vx / fast.vy);
  assert.ok(rainPreset('storm')!.drops > rainPreset('storm')!.liteDrops);
});

test('spray: only drops over 0.8 mm, a real gravity arc back to the ground', () => {
  assert.equal(sprayCount(0.5), 0);
  assert.equal(sprayCount(1), 1);
  assert.equal(sprayCount(5), 4);
  const arc = sprayArc(1.2, 0.6, 6);
  assert.equal(arc.length, 7);
  assert.deepEqual(arc[0], [0, 0, 0]);
  assert.ok(Math.abs(arc[6]![2]) < 1e-6, 'lands where it left');
  assert.ok(Math.min(...arc.map((p) => p[2])) < 0, 'rises first');
  assert.ok(arc[3]![2] <= arc[1]![2], 'peak in the middle');
});

test('weather words and WMO codes read tolerantly', () => {
  assert.equal(parseSkyWeather('Heavy rain'), 'heavy');
  assert.equal(parseSkyWeather(' STORM '), 'storm');
  assert.equal(parseSkyWeather('thunderstorm'), 'storm');
  assert.equal(parseSkyWeather('mist'), 'fog');
  assert.equal(parseSkyWeather('<script>'), 'clear');
  assert.equal(parseSkyWeather(42), 'clear');
  assert.deepEqual([0, 2, 45, 53, 63, 65, 82, 95, 99, 73, -1].map(skyFromWmo), ['clear', 'cloudy', 'fog', 'drizzle', 'rain', 'heavy', 'heavy', 'storm', 'storm', 'cloudy', 'clear']);
});

test('a sky reading is trusted only when whole and recent', () => {
  const now = new Date('2027-01-02T01:00:00Z');
  assert.deepEqual(parseSkyNow({ city: 'Bengaluru', weather: 'rain', updatedAt: '2027-01-02T00:30:00Z', sample: true }, now), { city: 'Bengaluru', weather: 'rain', updatedAt: '2027-01-02T00:30:00.000Z', sample: true, tempC: null });
  assert.equal(parseSkyNow(null, now), null);
  assert.equal(parseSkyNow({ city: '', weather: 'rain', updatedAt: '2027-01-02T00:30:00Z' }, now), null);
  assert.equal(parseSkyNow({ city: 'Bengaluru', weather: 'rain', updatedAt: 'soon' }, now), null);
  assert.equal(parseSkyNow({ city: 'Bengaluru', weather: 'rain', updatedAt: new Date(now.getTime() - SKY_STALE_MS - 1).toISOString() }, now), null);
  assert.equal(parseSkyNow({ city: 'Bengaluru', weather: 'rain', updatedAt: '2027-01-02T03:00:00Z' }, now), null);
  assert.equal(parseSkyNow({ city: 'Bengaluru', weather: 'nonsense', updatedAt: '2027-01-02T00:59:00Z' }, now)!.weather, 'clear');
});

test('dark header for night and storms; bolts are seeded and bounded', () => {
  assert.equal(skyIsDark('night', 'clear'), true);
  assert.equal(skyIsDark('afternoon', 'storm'), true);
  assert.equal(skyIsDark('morning', 'rain'), false);
  assert.equal(boltPath(100, 70, 5), boltPath(100, 70, 5));
  assert.notEqual(boltPath(100, 70, 5), boltPath(100, 70, 6));
  assert.ok(boltPath(100, 70, 5).split('L').length < 60);
});

test('the mock sky: city level, steady for three hours, a preview override, nothing for an unknown city', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const { sampleSky } = await import('../src/services/mock/insights.ts');
  const now = new Date('2027-01-02T07:00:00Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const r = await s.getSky();
  assert.ok(r.ok);
  if (r.ok && r.data) {
    assert.equal(r.data.city, 'Bengaluru');
    assert.ok(parseSkyNow(r.data, now), 'the server reading passes the app reader');
    assert.ok(!('lat' in r.data) && !('lng' in r.data), 'no coordinates leave the server');
  }
  s.devSky('storm');
  const f = await s.getSky();
  assert.ok(f.ok && f.data?.weather === 'storm');
  assert.deepEqual(sampleSky('Bengaluru', now), sampleSky('Bengaluru', new Date(now.getTime() + 30 * 60_000)));
  assert.equal(sampleSky('Atlantis', now), null);
});
