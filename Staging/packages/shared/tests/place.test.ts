import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaForCoords, distanceKm, isPilotCity } from '../src/domain/place.ts';

test('distance is roughly right', () => {
  const blr = { lat: 12.9716, lng: 77.5946 };
  const mys = { lat: 12.2958, lng: 76.6394 };
  const d = distanceKm(blr, mys);
  assert.ok(d > 120 && d < 135, String(d));
  assert.equal(distanceKm(blr, blr), 0);
});

test('coordinates become a hub label only', () => {
  assert.deepEqual(areaForCoords(12.93, 77.62), { kind: 'hub', city: 'Bengaluru', state: 'Karnataka' }); // Koramangala
  assert.deepEqual(areaForCoords(12.84, 77.66), { kind: 'hub', city: 'Bengaluru', state: 'Karnataka' }); // Electronic City
  assert.deepEqual(areaForCoords(13.05, 80.21), { kind: 'hub', city: 'Chennai', state: 'Tamil Nadu' });
  assert.deepEqual(areaForCoords(11.0, 76.96), { kind: 'hub', city: 'Coimbatore', state: 'Tamil Nadu' });
  assert.deepEqual(areaForCoords(14.45, 75.92), { kind: 'state', city: 'Karnataka', state: 'Karnataka' }); // Davangere
  assert.deepEqual(areaForCoords(28.61, 77.21), { kind: 'outside' }); // Delhi
  assert.equal(areaForCoords(Number.NaN, 77), null);
  assert.equal(areaForCoords(95, 77), null);
});

test('pilot cities', () => {
  assert.equal(isPilotCity('Chennai'), true);
  assert.equal(isPilotCity('Delhi'), false);
});
