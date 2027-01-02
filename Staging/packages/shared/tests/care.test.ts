import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEAT_C, alertKey, keepAlertKeys, keepHiddenNotes, rootHairNoteDue, shownAlert, weatherAlert } from '../src/domain/care.ts';
import { parseSkyNow } from '../src/domain/sky.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('only weather that asks for something gets a banner', () => {
  assert.equal(weatherAlert(null), null);
  for (const w of ['clear', 'cloudy', 'drizzle', 'rain', 'fog'] as const) assert.equal(weatherAlert({ weather: w, tempC: 30 }), null, w);
  assert.equal(weatherAlert({ weather: 'heavy' }), 'heavy');
  assert.equal(weatherAlert({ weather: 'storm', tempC: 40 }), 'storm', 'a storm comes before heat');
  assert.equal(weatherAlert({ weather: 'clear', tempC: HEAT_C }), 'heat');
  assert.equal(weatherAlert({ weather: 'clear', tempC: HEAT_C - 0.1 }), null);
  assert.equal(weatherAlert({ weather: 'clear', tempC: Number.NaN }), null);
  assert.equal(weatherAlert({ weather: 'clear', tempC: 99 }), null, 'a broken reading is not heat');
});

test('a closed banner stays closed for that kind, that day only', () => {
  const closed = [alertKey('heavy', '2027-01-02')];
  assert.equal(shownAlert('heavy', '2027-01-02', closed), null);
  assert.equal(shownAlert('storm', '2027-01-02', closed), 'storm', 'a storm after heavy rain still shows');
  assert.equal(shownAlert('heavy', '2027-01-03', closed), 'heavy', 'a new day shows it again');
  assert.deepEqual(keepAlertKeys(['2027-01-01:heavy', '2027-01-02:storm', 5, '2027-01-02:storm'], '2027-01-02'), ['2027-01-02:storm']);
});

test('the root-hair line shows on Days 2 to 4, once per plant', () => {
  const g = (day: number, status = 'snap_today') => ({ id: 'g1', day, status });
  assert.equal(rootHairNoteDue(g(1), []), false);
  assert.equal(rootHairNoteDue(g(2), []), true);
  assert.equal(rootHairNoteDue(g(4), []), true);
  assert.equal(rootHairNoteDue(g(5), []), false);
  assert.equal(rootHairNoteDue(g(3), ['g1']), false, 'closed for good');
  assert.equal(rootHairNoteDue(g(3, 'failed'), []), false);
  assert.equal(rootHairNoteDue(g(Number.NaN), []), false);
  assert.deepEqual(keepHiddenNotes(['g1', 'gone', 'g1', 7], ['g1', 'g2']), ['g1']);
});

test('the sky reading carries a temperature, read tolerantly', () => {
  const now = new Date('2027-01-02T08:00:00Z');
  const at = now.toISOString();
  assert.equal(parseSkyNow({ city: 'Chennai', weather: 'clear', updatedAt: at, tempC: 37.26 }, now)?.tempC, 37.3);
  assert.equal(parseSkyNow({ city: 'Chennai', weather: 'clear', updatedAt: at, tempC: '37' }, now)?.tempC, null);
  assert.equal(parseSkyNow({ city: 'Chennai', weather: 'clear', updatedAt: at, tempC: 200 }, now)?.tempC, null);
});

test('the sample sky has a sensible temperature, and the preview can force heat', async () => {
  const s = createMockService();
  const r = await s.getSky();
  assert.ok(r.ok && r.data && typeof r.data.tempC === 'number' && r.data.tempC > 5 && r.data.tempC < 35);
  s.devSkyTemp(38);
  const hot = await s.getSky();
  assert.ok(hot.ok && hot.data?.tempC === 38);
  assert.equal(weatherAlert(hot.ok ? hot.data : null), 'heat');
});
