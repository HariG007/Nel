import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BAR_SCROLL, BAR_START, barReset, barScroll, barTimerFired, type BarCmd, type BarScrollState } from '../src/domain/barScroll.ts';

/** Feeds offsets in order; returns the final state and every command that was not 'none'. */
function run(ys: number[], maxY = Infinity, from: BarScrollState = BAR_START) {
  let s = from;
  const cmds: BarCmd[] = [];
  for (const y of ys) {
    const r = barScroll(s, y, maxY);
    s = r.next;
    if (r.cmd !== 'none') cmds.push(r.cmd);
  }
  return { s, cmds };
}

test('scrolling down past the top hides once; more down changes nothing', () => {
  const { s, cmds } = run([0, 30, 60, 90, 400, 800]);
  assert.deepEqual(cmds, ['hide']);
  assert.equal(s.hidden, true);
});

test('jitter under the travel threshold never flips the bar', () => {
  const { s, cmds } = run([104, 99, 103, 98, 102], Infinity, { ...BAR_START, y: 100 });
  assert.deepEqual(cmds, []);
  assert.equal(s.hidden, false);
});

test('up arms the show once; the timer shows it', () => {
  const down = run([0, 100, 300]);
  const up = run([290, 270, 250, 200], Infinity, down.s);
  assert.deepEqual(up.cmds, ['arm']);
  assert.equal(up.s.hidden, true);
  const fired = barTimerFired(up.s);
  assert.equal(fired.cmd, 'show');
  assert.equal(fired.next.hidden, false);
  assert.equal(fired.next.armed, false);
});

test('turning down again before the half second cancels the show', () => {
  const down = run([0, 100, 300]);
  const back = run([280, 260, 280, 300], Infinity, down.s);
  assert.deepEqual(back.cmds, ['arm', 'disarm']);
  assert.equal(barTimerFired(back.s).cmd, 'none', 'a late timer after a cancel does nothing');
  assert.equal(back.s.hidden, true);
});

test('the top and the end always show; a pull to refresh too', () => {
  const down = run([0, 200, 500]);
  assert.equal(barScroll(down.s, BAR_SCROLL.topPx).cmd, 'show');
  assert.equal(barScroll(down.s, -60).cmd, 'show');
  assert.equal(barScroll(down.s, 990, 1000).cmd, 'show');
  // Short content (end inside the top zone) never counts as "the end".
  assert.equal(run([0, 10, 20], 20).cmds.length, 0);
});

test('bad input changes nothing', () => {
  const down = run([0, 200, 500]);
  for (const y of [NaN, Infinity, -Infinity]) assert.deepEqual(barScroll(down.s, y), { next: down.s, cmd: 'none' });
  assert.equal(barScroll(down.s, 520, NaN).cmd, 'none');
  assert.equal(barScroll(down.s, 520, -5).cmd, 'none');
});

test('reset shows a hidden bar and cancels a waiting show', () => {
  const down = run([0, 200, 500]);
  assert.equal(barReset(down.s, 500).cmd, 'show');
  assert.equal(barReset(BAR_START).cmd, 'none');
  assert.equal(barReset({ ...BAR_START, armed: true }).cmd, 'disarm');
  assert.equal(barReset(down.s, NaN).next.y, 0);
});

test('10k events stay O(1) each', () => {
  const ys = Array.from({ length: 10_000 }, (_, i) => 30 + Math.abs(Math.sin(i / 50)) * 5000);
  const t0 = performance.now();
  run(ys);
  assert.ok(performance.now() - t0 < 100);
});
