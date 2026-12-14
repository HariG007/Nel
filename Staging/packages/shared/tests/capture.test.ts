import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  alignmentScore, analyzeFrame, assessCapture, base64ToBytes, canTapStage, colorProfile, expectedStage, laplacianVariance, motionBetween,
  relaxedDetection, toHsv, type Pixels,
} from '../src/domain/capture.ts';

/** A w×h frame painted by f(x, y) → [r, g, b]. */
function frame(w: number, h: number, f: (x: number, y: number) => [number, number, number]): Pixels {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = f(x, y), i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return { width: w, height: h, data };
}
// Microgreens: leafy green texture on brown soil, shifted by `dx` to fake a little sway.
const tray = (dx = 0) => frame(48, 36, (x, y) => ((x + dx) * 7 + y * 13) % 5 < 3 ? [70, 150 + ((x + y) % 4) * 15, 60] : [90, 70, 50]);
const flat = (v: number) => frame(48, 36, () => [v, v, v]);

test('colour maths: hsv of pure colours', () => {
  assert.deepEqual(toHsv(255, 0, 0), { h: 0, s: 1, v: 1 });
  assert.equal(Math.round(toHsv(0, 255, 0).h), 120);
  assert.equal(toHsv(10, 10, 10).s, 0);
});

test('each plant has its own colour profile (PRD 16.3)', () => {
  assert.deepEqual(colorProfile('mustard'), ['green']);
  assert.ok(colorProfile('moong').includes('pale'));
  assert.ok(colorProfile('radish').includes('red'));
  const pink = frame(20, 20, () => [200, 60, 110]);
  assert.equal(analyzeFrame(pink, ['green']).coverage, 0);
  assert.equal(analyzeFrame(pink, colorProfile('radish')).coverage, 1);
  const pale = frame(20, 20, () => [235, 225, 180]);
  assert.ok(analyzeFrame(pale, colorProfile('moong')).coverage > 0.9);
});

test('frame stats: dark, sharp, blank, backlit, glare', () => {
  assert.ok(analyzeFrame(flat(20)).brightness < 0.1);
  assert.ok(analyzeFrame(tray()).sharpness > 50);
  assert.equal(analyzeFrame(flat(120)).sharpness, 0);
  const backlit = frame(48, 36, (x, y) => (x > 12 && x < 36 && y > 9 && y < 27 ? [40, 60, 40] : [240, 240, 235]));
  assert.equal(analyzeFrame(backlit).backlit, true);
  assert.ok(analyzeFrame(flat(255)).glare > 0.99);
  assert.equal(laplacianVariance([1, 2], 1, 2), 0);
  assert.equal(analyzeFrame({ width: 0, height: 0, data: [] }).brightness, 0);
});

test('motion and outline match', () => {
  assert.equal(motionBetween(tray(), tray()), 0);
  assert.ok(motionBetween(tray(0), tray(2)) > 0.01);
  assert.equal(alignmentScore(tray(), tray()), 1);
  const stripes = frame(48, 36, (x) => (x < 24 ? [250, 250, 250] : [10, 10, 10]));
  const flipped = frame(48, 36, (x) => (x < 24 ? [10, 10, 10] : [250, 250, 250]));
  assert.equal(alignmentScore(stripes, flipped), 0);
  assert.equal(alignmentScore(flat(100), flat(100)), 1);
});

test('a good snap passes with no issues', () => {
  const a = assessCapture({ frames: [tray(0), tray(1), tray(2)], plantId: 'mustard', day: 5, firstSnap: false, ghost: tray(2), clipOk: true });
  assert.equal(a.light, 'ok');
  assert.equal(a.sharp, true);
  assert.equal(a.plantFound, true);
  assert.equal(a.motion, true);
  assert.deepEqual(a.issues, []);
  assert.equal(a.retake, false);
  assert.ok(a.anchorScore > 0.8);
});

test('retake hints come first; advice never blocks', () => {
  const dark = assessCapture({ frames: [flat(15), flat(16), flat(15)], plantId: 'mustard', day: 5, firstSnap: false, clipOk: true });
  assert.equal(dark.issues[0], 'too_dark');
  assert.equal(dark.retake, true);
  assert.equal(dark.plantFound, null); // can't judge in the dark
  const wall = assessCapture({ frames: [flat(140), flat(141), flat(140)], plantId: 'mustard', day: 5, firstSnap: false, clipOk: true });
  assert.deepEqual(wall.issues.slice(0, 2), ['blurry', 'no_plant']);
  const still = assessCapture({ frames: [tray(), tray(), tray()], plantId: 'mustard', day: 5, firstSnap: false, clipOk: true });
  assert.deepEqual(still.issues, ['no_motion']);
  assert.equal(still.retake, false);
  const noClip = assessCapture({ frames: [null, null, tray()], plantId: 'mustard', day: 5, firstSnap: false, clipOk: false });
  assert.deepEqual(noClip.issues, ['clip_failed']);
});

test('Days 1 and 2: bare soil is fine (seeds not up yet)', () => {
  const soil = frame(48, 36, (x, y) => ((x * 7 + y * 13) % 5 < 3 ? [110, 85, 60] : [80, 60, 45]));
  assert.equal(relaxedDetection(2), true);
  assert.equal(relaxedDetection(3), false);
  const d1 = assessCapture({ frames: [soil, soil, soil], plantId: 'methi', day: 1, firstSnap: true, clipOk: true });
  assert.equal(d1.plantFound, false);
  assert.equal(d1.retake, false);
  assert.equal(d1.anchorScore, 1); // the first snap is the anchor
  const d4 = assessCapture({ frames: [soil, soil, soil], plantId: 'methi', day: 4, firstSnap: false, clipOk: true });
  assert.ok(d4.issues.includes('no_plant') && d4.retake);
});

test('no readable frames: nothing blocks and the server decides', () => {
  const a = assessCapture({ frames: [null, null, null], plantId: 'mustard', day: 5, firstSnap: false, clipOk: true });
  assert.deepEqual(a.issues, ['checks_skipped']);
  assert.equal(a.retake, false);
  assert.equal(a.light, 'unknown');
});

test('stage suggestion and when the stage tap is allowed', () => {
  assert.equal(expectedStage('mustard', 1), 'sown');
  assert.equal(expectedStage('mustard', 2), 'sprouted');
  assert.equal(expectedStage('mustard', 4), 'first_leaves');
  assert.equal(expectedStage('mustard', 7), 'ready');
  assert.equal(expectedStage('coriander', 12), 'first_leaves');
  assert.equal(canTapStage('pass'), true);
  assert.equal(canTapStage('rejected'), false);
  assert.equal(canTapStage('queued'), false);
});

test('base64 to bytes, with and without a data URL', () => {
  assert.deepEqual([...base64ToBytes('TmVs')], [78, 101, 108]);
  assert.deepEqual([...base64ToBytes('data:image/jpeg;base64,TmU=')], [78, 101]);
  assert.deepEqual([...base64ToBytes('_-8')], [255, 239]);
  assert.throws(() => base64ToBytes('a*b'));
});
