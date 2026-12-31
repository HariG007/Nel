import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextLevelOpens } from '../src/domain/entitlement.ts';

// The ladder (founder, 31 Dec 2026): Tier 1 at Level 3 (800 XP), Tier 2 at Level 5 (3,100), Tier 3 at Level 8
// (9,150), Tier 4 at Level 11 (17,600); slot 3 at Level 3, slot 4 at Level 6 (4,900), slot 5 at Level 10 (14,450).
test('the next level opens the tier its XP reaches and any new plant slot', () => {
  assert.deepEqual(nextLevelOpens(240, 0), { level: 2, plants: [], slot: null });
  assert.deepEqual(nextLevelOpens(600, 0), { level: 3, plants: ['tulsi', 'wheatgrass'], slot: 3 });
  assert.deepEqual(nextLevelOpens(2000, 0), { level: 5, plants: ['chilli', 'ctomato'], slot: null });
  assert.deepEqual(nextLevelOpens(4000, 0), { level: 6, plants: [], slot: 4 });
  assert.deepEqual(nextLevelOpens(8000, 0), { level: 8, plants: ['okra', 'brinjal'], slot: null });
  assert.deepEqual(nextLevelOpens(15000, 0), { level: 11, plants: ['curry', 'lemongrass'], slot: null });
});

test('tiers already open by harvests or credits, and slots already given, are left out', () => {
  assert.deepEqual(nextLevelOpens(600, 1), { level: 3, plants: [], slot: null }, 'a first harvest opened Tier 1 and slot 3');
  assert.deepEqual(nextLevelOpens(2000, 3), { level: 5, plants: [], slot: null }, 'three harvests opened Tier 2');
  assert.deepEqual(nextLevelOpens(600, 0, ['tulsi']), { level: 3, plants: ['wheatgrass'], slot: 3 });
});

test('the top level opens nothing more', () => {
  assert.equal(nextLevelOpens(10_000_000, 0), null);
  assert.equal(nextLevelOpens(99_999_999, 5), null);
});
