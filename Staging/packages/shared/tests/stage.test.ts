import { test } from 'node:test';
import assert from 'node:assert/strict';
import { talkLayout, talkOrder, talkUnits } from '../src/domain/stage.ts';

test('talk layout: the bubble stays on the stage, pulls to the anchor side, and the line meets its lower edge', () => {
  const left = talkLayout({ stageW: 390, anchorX: 130, anchorY: 114, bubbleW: 120, bubbleH: 32, top: 6 });
  assert.ok(left.left >= 12 && left.left + 120 <= 390 - 12);
  assert.ok(left.left + 60 < 130, 'pulled to the left');
  const end = { x: left.line.x + Math.cos(left.line.angle) * left.line.length, y: left.line.y + Math.sin(left.line.angle) * left.line.length };
  assert.ok(Math.abs(end.y - 38) < 1.5, `ends at the bubble's lower edge (${end.y})`);
  assert.ok(end.x >= left.left && end.x <= left.left + 120);
  const right = talkLayout({ stageW: 390, anchorX: 380, anchorY: 120, bubbleW: 150, bubbleH: 32, top: 6 });
  assert.equal(right.left, 390 - 12 - 150, 'clamped to the right margin');
  const wide = talkLayout({ stageW: 200, anchorX: 100, anchorY: 80, bubbleW: 400, bubbleH: 32, top: 6 });
  assert.equal(wide.left, 12, 'a bubble wider than the stage starts at the margin');
  assert.ok(right.line.angle < 0, 'the line goes up from the leaf');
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
