import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandSpill, talkMaxWidth, talkOrder, talkPlace, talkSegments, talkSide, talkUnits, talkWords } from '../src/domain/stage.ts';

const BED = { cx: 165, footY: 66, footRx: 52, footRy: 9, groundCy: 83, groundRx: 132, groundRy: 14 };

test('talk: points near the edges speak sideways, along the top upwards', () => {
  assert.equal(talkSide({ x: 0.05, y: 0.27 }), 'left');
  assert.equal(talkSide({ x: 0.94, y: 0.3 }), 'right');
  assert.equal(talkSide({ x: 0.42, y: 0.05 }), 'top');
  assert.equal(talkMaxWidth('left', 120, 390), 120 - 12 - 10 - 10);
  assert.equal(talkMaxWidth('right', 300, 390), 390 - 10 - 322);
  assert.equal(talkMaxWidth('left', 5, 390), 0);
});

test('talk place, sideways: a bent callout from the leaf to the bubble beside the plant, all on the stage', () => {
  for (const side of ['left', 'right'] as const) {
    const ax = side === 'left' ? 120 : 270;
    for (const ay of [60, 160, 240, 330]) {
      const p = talkPlace({ side, stageW: 390, stageH: 370, anchorX: ax, anchorY: ay, bubbleW: 84, bubbleH: 46 });
      assert.equal(p.points.length, 3, 'leaf, bend, bubble');
      const [A, B, C] = p.points as [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
      assert.deepEqual(A, { x: ax, y: ay });
      assert.equal(B.y, C.y, 'the second piece is level');
      assert.ok(side === 'left' ? B.x < A.x && C.x < B.x : B.x > A.x && C.x > B.x, 'outwards');
      assert.ok(Math.abs(C.x - B.x) <= 12 && Math.hypot(B.x - A.x, B.y - A.y) <= 40, 'short pieces');
      assert.ok(p.top >= 0 && p.top + 46 <= 370 && p.left >= 0 && p.left + 84 <= 390, 'on the stage');
      assert.ok(C.y >= p.top + 9 && C.y <= p.top + 46 - 9, 'meets the bubble between its rounded ends');
      assert.ok(Math.abs((side === 'left' ? p.left + 84 : p.left) - C.x) <= 1, 'meets its near edge');
    }
  }
});

test('talk place, upwards: a short line up to the bubble, which stays on the stage', () => {
  const p = talkPlace({ side: 'top', stageW: 390, stageH: 370, anchorX: 185, anchorY: 58, bubbleW: 140, bubbleH: 32 });
  const last = p.points.at(-1)!;
  assert.ok(Math.abs(last.y - (p.top + 32)) < 0.5, "ends at the bubble's lower edge");
  assert.ok(p.top >= 0 && p.left >= 10 && p.left + 140 <= 380);
  assert.ok(58 - last.y <= 20, 'a short line');
  const segs = talkSegments(p.points);
  assert.ok(segs.length >= 1 && segs.every((sg) => sg.length > 0));
  assert.deepEqual(talkSegments([{ x: 1, y: 1 }, { x: 1, y: 1 }]), []);
});

test('sand spill: grains hop out, fall, land below where they start, settle and fade; same seed, same fall', () => {
  const a = sandSpill(BED, 3);
  assert.deepEqual(a, sandSpill(BED, 3));
  assert.equal(a.grains.length, 16);
  assert.equal(a.times.length, 24);
  for (const g of a.grains) {
    assert.equal(g.x.length, 24);
    const lastY = g.y.at(-1)!;
    assert.ok(lastY > g.y[0]! + 5, 'it ends lower than it starts');
    assert.ok(Math.min(...g.y) < g.y[0]!, 'it hops up first');
    assert.ok(lastY <= 83 + 14 + 3.5, 'never below the ground');
    assert.equal(g.o[0], 0);
    assert.equal(g.o.at(-1), 0, 'gone at the end');
    assert.ok(Math.max(...g.o) === 1);
    assert.ok(g.size >= 2 && g.size <= 3.7 && g.tone >= 0 && g.tone < 5);
    // Settled: the last two samples agree once at rest.
    const n = g.x.length;
    assert.ok(Math.abs(g.x[n - 1]! - g.x[n - 2]!) < 1.5);
  }
  assert.ok(a.grains.some((g) => g.x.at(-1)! < 165) && a.grains.some((g) => g.x.at(-1)! > 165), 'both sides');
});

test('talk order: a seeded shuffle of every line, once each', () => {
  const a = talkOrder(12, 99);
  assert.deepEqual([...a].sort((x, y) => x - y), Array.from({ length: 12 }, (_, i) => i));
  assert.deepEqual(talkOrder(12, 99), a);
  assert.notDeepEqual(talkOrder(12, 100), a);
  assert.deepEqual(talkOrder(0, 1), []);
});

test('talk units: letters in English, whole words in Tamil and Kannada', () => {
  assert.deepEqual(talkUnits('Hey, you!'), ['H', 'e', 'y', ',', ' ', 'y', 'o', 'u', '!']);
  assert.deepEqual(talkUnits('வணக்கம் நண்பா!'), ['வணக்கம் ', 'நண்பா!']);
  assert.deepEqual(talkUnits('ಹಾಯ್ ಗೆಳೆಯ!'), ['ಹಾಯ್ ', 'ಗೆಳೆಯ!']);
  assert.equal(talkUnits('வணக்கம் நண்பா!').join(''), 'வணக்கம் நண்பா!');
  assert.deepEqual(talkUnits(''), []);
});

test('talk words: wrap between words only, with the typing order kept', () => {
  const w = talkWords('Hey, sunshine!');
  assert.deepEqual(w.map((x) => x.units.join('')), ['Hey, ', 'sunshine!']);
  assert.deepEqual(w.map((x) => x.start), [0, 5]);
  assert.deepEqual(talkWords('வணக்கம் நண்பா!').map((x) => x.start), [0, 1]);
  assert.deepEqual(talkWords(''), []);
});
