import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dampingRatio, settleSeconds, WATER_SPRINGS, waterVerdict } from '../src/theme/water.ts';

test('water springs: a firm press, a soft wobbling release that settles in about a second', () => {
  const { press, release } = WATER_SPRINGS;
  // Under the finger: almost no bounce.
  assert.ok(dampingRatio(press.depth) > 0.65);
  assert.ok(dampingRatio(press.tilt) > 0.75);
  // Let go: the squash overshoots and wobbles (a balloon), but never rings on forever.
  assert.ok(dampingRatio(release.squash) > 0.15 && dampingRatio(release.squash) < 0.35);
  assert.ok(settleSeconds(release.squash) < 1.4);
  // The label follows half a beat behind: slower than the body.
  assert.ok(Math.sqrt(release.label.stiffness) < Math.sqrt(release.squash.stiffness));
  for (const c of [...Object.values(press), ...Object.values(release)]) assert.ok(settleSeconds(c) < 1.6);
});

test('water turns off when animations come back late, and stays on when they are on time', () => {
  assert.equal(waterVerdict([]), 'ok');
  assert.equal(waterVerdict([40, 700, 30]), 'ok'); // one slow frame is not a hang
  assert.equal(waterVerdict([40, 700, 900]), 'off'); // twice in a row is
  assert.equal(waterVerdict([2500]), 'off'); // one long stall is enough
});
