import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cheerChange } from '../src/domain/watch.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('cheer changes: new, change, remove, restore, same', () => {
  assert.equal(cheerChange(null, 'adore'), 'new');
  assert.equal(cheerChange(null, null), 'same');
  assert.equal(cheerChange({ reaction: 'adore', removed: false }, 'bravo'), 'change');
  assert.equal(cheerChange({ reaction: 'adore', removed: false }, 'adore'), 'same');
  assert.equal(cheerChange({ reaction: 'adore', removed: false }, null), 'remove');
  assert.equal(cheerChange({ reaction: 'adore', removed: true }, 'heart'), 'restore');
  assert.equal(cheerChange({ reaction: 'adore', removed: true }, null), 'same');
});

test('service: a cheer can be changed, taken back and given again, counted once', async () => {
  const s = createMockService({ latencyMs: 0 });
  const feed = await s.getFeed('discover');
  assert.ok(feed.ok);
  if (!feed.ok) return;
  const me = await s.getMe();
  const item = feed.data.find((f) => me.ok && f.growerId !== me.data.id)!;
  const st0 = await s.getCheerState();
  assert.ok(st0.ok);
  if (!st0.ok) return;
  const a = await s.cheer(item.growId, 'adore', 'k1');
  assert.ok(a.ok && a.data.counted);
  if (!a.ok) return;
  const total = a.data.total;
  const left = a.data.state.remaining;
  const b = await s.cheer(item.growId, 'bravo', 'k2');
  assert.ok(b.ok && !b.data.counted && b.data.total === total);
  assert.equal(b.ok && b.data.state.today.find((c) => c.growId === item.growId)?.reaction, 'bravo');
  const c = await s.cheer(item.growId, null, 'k3');
  assert.ok(c.ok && c.data.total === total - 1);
  assert.ok(c.ok && !c.data.state.today.some((x) => x.growId === item.growId));
  // Taking it back still uses the day's cheer: the cap does not refill.
  assert.equal(c.ok && c.data.state.remaining, left);
  const d = await s.cheer(item.growId, 'amazing', 'k4');
  assert.ok(d.ok && !d.data.counted && d.data.total === total);
  assert.equal(d.ok && d.data.state.remaining, left);
  // Removing nothing is fine and changes nothing.
  const other = feed.data.find((f) => f.growId !== item.growId && me.ok && f.growerId !== me.data.id)!;
  const e = await s.cheer(other.growId, null, 'k5');
  assert.ok(e.ok && !e.data.counted);
});
