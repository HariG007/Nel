import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextLevelOpens } from '../src/domain/entitlement.ts';

test('the next level opens the tier its XP reaches and any new plant slot', () => {
  assert.deepEqual(nextLevelOpens(240, 0), { level: 2, plants: ['tulsi', 'wheatgrass'], slot: null });
  assert.deepEqual(nextLevelOpens(600, 0), { level: 3, plants: ['chilli', 'ctomato'], slot: 3 });
  assert.deepEqual(nextLevelOpens(2000, 3), { level: 4, plants: ['okra', 'brinjal'], slot: 4 });
  assert.deepEqual(nextLevelOpens(4000, 0), { level: 5, plants: ['curry', 'lemongrass'], slot: 5 });
  assert.deepEqual(nextLevelOpens(7000, 0), { level: 6, plants: [], slot: null });
});

test('tiers already open by harvests or credits, and slots already given, are left out', () => {
  assert.deepEqual(nextLevelOpens(240, 1), { level: 2, plants: [], slot: null }, 'a first harvest opened Tier 1');
  assert.deepEqual(nextLevelOpens(600, 1), { level: 3, plants: ['chilli', 'ctomato'], slot: null }, 'the harvest gave the 3rd slot');
  assert.deepEqual(nextLevelOpens(240, 0, ['tulsi']), { level: 2, plants: ['wheatgrass'], slot: null });
});

test('the top level opens nothing more', () => {
  assert.equal(nextLevelOpens(10000, 0), null);
  assert.equal(nextLevelOpens(99999, 5), null);
});
