import { test } from 'node:test';
import assert from 'node:assert/strict';
import { squirclePath, squircleReach, CORNER_SMOOTHING } from '../src/index.ts';

/** Walks a path of M, L, H, V, c, a and Z commands and returns the points it passes (curve ends and control points). */
function walk(d: string) {
  const pts: Array<[number, number]> = [];
  const on: Array<[number, number]> = [];   // only the points on the curve (no control points)
  let x = 0, y = 0;
  for (const [, cmd, args] of d.matchAll(/([MLHVcaZ])([^MLHVcaZ]*)/g)) {
    const v = args.trim() ? args.trim().split(/[ ,]+/).map(Number) : [];
    if (cmd === 'M' || cmd === 'L') { x = v[0]!; y = v[1]!; }
    else if (cmd === 'H') x = v[0]!;
    else if (cmd === 'V') y = v[0]!;
    else if (cmd === 'c') { pts.push([x + v[0]!, y + v[1]!], [x + v[2]!, y + v[3]!]); x += v[4]!; y += v[5]!; }
    else if (cmd === 'a') { x += v[5]!; y += v[6]!; }
    else continue;
    pts.push([x, y]);
    on.push([x, y]);
  }
  return { pts, on };
}

test('a smooth card path closes where it starts and stays inside its box', () => {
  for (const [w, h, r] of [[342, 180, 28], [160, 96, 16], [60, 40, 28], [300, 56, 999]] as const) {
    const d = squirclePath(w, h, r);
    const { pts } = walk(d);
    const { on } = walk(d);
    const first = on[0]!;
    const last = on[on.length - 1]!;
    // The loop ends at the top-left corner's reach on the top edge, and Z draws the top edge back to the start.
    // Each number is kept to two decimals, so the relative steps may drift by a few hundredths over the loop.
    const p = squircleReach(w, h, r);
    assert.ok(Math.abs(first[0] - (w - p)) < 0.15 && Math.abs(first[1]) < 0.15, `starts on the top edge: ${first}`);
    assert.ok(Math.abs(last[0] - p) < 0.15 && Math.abs(last[1]) < 0.15, `ends on the top edge: ${w}x${h} r${r} ${last}`);
    for (const [x, y] of pts) assert.ok(x >= -0.05 && x <= w + 0.05 && y >= -0.05 && y <= h + 0.05, `inside: ${x},${y}`);
  }
});

test('the curve reaches (1 + smoothing) × radius along each edge, less when the box is small', () => {
  assert.equal(Math.round(squircleReach(342, 180, 28) * 100) / 100, Math.round((1 + CORNER_SMOOTHING) * 28 * 100) / 100);
  assert.equal(squircleReach(60, 40, 28), 20);   // half the short side: the corners meet, no straight edge left
  assert.equal(squircleReach(60, 40, 0), 0);
});

test('an inset path (for a border) is the same shape moved in, and a box too small draws nothing', () => {
  const d = squirclePath(100, 80, 20, { inset: 0.5 });
  const { pts } = walk(d);
  for (const [x, y] of pts) assert.ok(x >= 0.45 && x <= 99.55 && y >= 0.45 && y <= 79.55);
  assert.equal(squirclePath(0, 80, 20), '');
  assert.equal(squirclePath(1, 1, 20, { inset: 0.5 }), '');
  assert.match(squirclePath(50, 30, 0), /^M0 0H50V30H0Z$/);
});

test('the smooth corner lies inside the plain rounded corner of the same radius', () => {
  // So a view clipped to a plain radius (its overflow, its shadow) never cuts the smooth shape.
  const w = 200, h = 120, r = 28;
  const { on } = walk(squirclePath(w, h, r));
  // Every point of the top-left corner that lies in the corner square is within the quarter circle (no further from
  // the circle's centre than r), so it is on or inside the plain rounded corner.
  let seen = 0;
  for (const [x, y] of on) {
    if (x < r && y < r) { seen++; assert.ok(Math.hypot(r - x, r - y) <= r + 0.15, `inside the round corner: ${x},${y}`); }
  }
  assert.ok(seen >= 2);
});
