import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cheerXp, clampLadder, climbSteps, climbWindow, headlineReward, harvestCredits, harvestXp, LADDER, ladderTable, levelFloor, levelPath, levelsReached, levelState,
  nextSlotFor, slotsFor, snapXp, streakDayXp, tierOnLadder, type LadderStats,
} from '../src/domain/ladder.ts';

const at = (o: Partial<LadderStats>): LadderStats => ({ xp: 0, harvests: 0, plantTypes: 0, longestStreak: 0, ...o });

test('the table: 30 levels, close together to Level 4, then each step 12% bigger, in six chapters', () => {
  const t = ladderTable();
  assert.equal(t.length, 30);
  assert.deepEqual(t.slice(0, 5).map((r) => r.minXp), [0, 300, 800, 1500, 3100]);
  for (let i = 1; i < t.length; i++) assert.ok(t[i]!.minXp > t[i - 1]!.minXp, 'floors rise');
  for (let i = 5; i < t.length; i++) assert.ok(t[i]!.minXp - t[i - 1]!.minXp >= t[i - 1]!.minXp - t[i - 2]!.minXp, 'steps never shrink after Level 5');
  assert.deepEqual(t.filter((r) => r.chapterStart).map((r) => [r.n, r.chapter]), [[5, 'sprout'], [9, 'sapling'], [13, 'bloom'], [18, 'grove'], [24, 'forest']]);
  assert.equal(t[0]!.rewards.credits, 0);
  assert.equal(t[1]!.rewards.credits, 10);
  assert.equal(t[4]!.rewards.credits, 20 + 100, 'Level 5 opens a chapter: a bonus');
  assert.ok(t.every((r) => r.rewards.credits <= 100 + 100));
  assert.ok(ladderTable() === t, 'built once per config');
});

test('gates: XP alone cannot climb past Level 4; the level never drops', () => {
  assert.equal(levelState(at({ xp: 1500 })).n, 4);
  const blocked = levelState(at({ xp: 50_000, harvests: 1, plantTypes: 1 }));
  assert.equal(blocked.n, 4, 'Level 5 needs 2 harvests');
  assert.equal(blocked.waiting, true);
  assert.deepEqual(blocked.needs, [{ kind: 'harvests', have: 1, need: 2 }]);
  assert.equal(blocked.progress, 1);
  assert.equal(levelState(at({ xp: 3100, harvests: 2, plantTypes: 1 })).n, 5);
  // Level 8 needs 5 harvests, 3 plant types and a 7-day streak.
  const l8 = levelState(at({ xp: 9150, harvests: 5, plantTypes: 3, longestStreak: 6 }));
  assert.equal(l8.n, 7);
  assert.deepEqual(l8.needs, [{ kind: 'streak', have: 6, need: 7 }]);
  // The floor the server keeps holds the level even if the numbers say less (a changed ladder, a reversal).
  assert.equal(levelState(at({ xp: 100, floor: 9 })).n, 9);
  assert.equal(levelState(at({ xp: 100, floor: 999 })).n, 30);
});

test('the top, and bad input', () => {
  const top = levelState(at({ xp: 10_000_000, harvests: 999, plantTypes: 99, longestStreak: 999 }));
  assert.equal(top.n, 30);
  assert.equal(top.maxed, true);
  assert.equal(top.nextAt, null);
  const bad = levelState({ xp: NaN, harvests: -4, plantTypes: Infinity, longestStreak: -1 } as LadderStats);
  assert.equal(bad.n, 1);
  assert.equal(bad.xpToNext, 300);
  assert.equal(levelFloor(NaN), 0);
});

test('levels reached between two moments (each pays once)', () => {
  const after = levelState(at({ xp: 3200, harvests: 2, plantTypes: 1 }));
  assert.deepEqual(levelsReached(2, after).map((r) => r.n), [3, 4, 5]);
  assert.deepEqual(levelsReached(5, after), []);
});

test('the climbing path: a bounded window with states', () => {
  const v = levelState(at({ xp: 3200, harvests: 2, plantTypes: 1 }));
  const p = levelPath(v);
  assert.deepEqual(p.map((x) => [x.n, x.state]), [[3, 'done'], [4, 'done'], [5, 'current'], [6, 'next'], [7, 'locked'], [8, 'locked'], [9, 'locked'], [10, 'locked'], [11, 'locked']]);
  assert.equal(levelPath(v, LADDER, { behind: 999, ahead: 999 }).length, 25, 'clamped to 20 ahead, all behind');
  assert.deepEqual(levelPath(levelState(at({ xp: 0 }))).map((x) => x.n)[0], 1);
});

test('earning: snaps, streak days, harvests, credits, cheers', () => {
  assert.equal(snapXp({ firstToday: true, morning: false, plantsBefore: 0 }), 50);
  assert.equal(snapXp({ firstToday: true, morning: true, plantsBefore: 0 }), 100);
  assert.deepEqual([1, 2, 3, 4].map((k) => snapXp({ firstToday: false, morning: false, plantsBefore: k })), [10, 10, 10, 0]);
  assert.equal(snapXp({ firstToday: false, morning: false, plantsBefore: 0 }), 0, 'a second snap of the same plant');
  assert.deepEqual([3, 5, 7, 14, 30, 365].map((d) => streakDayXp(d)), [25, 0, 75, 150, 300, 2000]);
  assert.equal(harvestXp(2, false), 200, 'moong');
  assert.equal(harvestXp(7, true), 475, 'a week-long crop, a new type');
  assert.equal(harvestXp(500, false), 2000, 'capped');
  assert.deepEqual([[7, true], [7, false], [21, false], [60, false]].map(([d, f]) => harvestCredits(d as number, f as boolean)), [50, 15, 25, 40]);
  assert.deepEqual([0, 9, 10, 50].map((k) => cheerXp(k)), [2, 2, 0, 0]);
});

test('slots and tiers sit on the ladder', () => {
  assert.deepEqual([[0, 0], [0, 1], [800, 0], [4900, 0], [14450, 0]].map(([x, h]) => slotsFor(x!, h!)), [2, 3, 3, 4, 5]);
  assert.deepEqual(nextSlotFor(0, 0), { slot: 3, xp: 800, orFirstHarvest: true });
  assert.deepEqual(nextSlotFor(0, 1), { slot: 4, xp: 4900, orFirstHarvest: false });
  assert.equal(nextSlotFor(20000, 0), null);
  assert.deepEqual([1, 2, 3, 4].map((k) => tierOnLadder(k as 1 | 2 | 3 | 4).xp), [800, 3100, 9150, 17600]);
  assert.deepEqual([1, 2, 3, 4].map((k) => tierOnLadder(k as 1 | 2 | 3 | 4).credits), [100, 250, 600, 1000]);
});

test('a server config: any shape is safe, valid parts are kept, gates only rise', () => {
  for (const raw of [null, undefined, 42, 'x', [], { easy: 'no' }, { maxLevel: NaN, growth: Infinity }]) {
    const c = clampLadder(raw);
    assert.equal(c.maxLevel, raw && typeof raw === 'object' && 'maxLevel' in raw ? 30 : 30);
    assert.deepEqual(c.easy, LADDER.easy);
    assert.ok(c.growth >= 1 && c.growth <= 1.5);
  }
  const c = clampLadder({ maxLevel: 40, easy: [0, 200, 600], base: 2000, growth: 9, gates: [{ from: 5, harvests: 4 }, { from: 9, harvests: 1, plantTypes: 3 }] });
  assert.equal(c.maxLevel, 40);
  assert.deepEqual(c.easy, [0, 200, 600]);
  assert.equal(c.growth, 1.5);
  assert.deepEqual(c.gates.map((g) => [g.from, g.harvests, g.plantTypes]), [[5, 4, 0], [9, 4, 3]], 'a later gate keeps the earlier harvests');
  assert.equal(ladderTable(c).length, 40);
  assert.deepEqual(clampLadder({ easy: [5, 10] }).easy, LADDER.easy, 'Level 1 starts at 0');
  assert.deepEqual(clampLadder({ easy: [0, 300, 200] }).easy, LADDER.easy, 'floors must rise');
  // A harder ladder never demotes anyone who already reached a level (the floor the server keeps).
  const harder = clampLadder({ easy: [0, 3000, 8000, 15000] });
  assert.equal(levelState(at({ xp: 1500, floor: 4 }), harder).n, 4);
});

// ── Pacing: the ladder must feel easy early and slow later, for real kinds of growers ──────────────────────────

function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
interface Persona { rate: number; morning: number; plants: number; harvestEvery: number; cycles: (d: number) => number[]; types: (d: number) => number; cheers: number }
const PERSONAS: Record<'casual' | 'regular' | 'dedicated', Persona> = {
  casual: { rate: 0.6, morning: 0.1, plants: 1, harvestEvery: 14, cycles: () => [3, 7, 8], types: (d) => 2 + Math.min(2, Math.floor(d / 60)), cheers: 1 },
  regular: { rate: 0.85, morning: 0.3, plants: 2, harvestEvery: 7, cycles: (d) => (d > 60 ? [7, 8, 10, 21] : [3, 7, 8]), types: (d) => 3 + Math.floor(d / 45), cheers: 4 },
  dedicated: { rate: 0.97, morning: 0.6, plants: 3, harvestEvery: 4, cycles: (d) => (d > 45 ? [7, 10, 21, 28, 45] : [7, 8, 10]), types: (d) => 4 + Math.floor(d / 30), cheers: 10 },
};
/** The day each level is first reached (median of 5 runs), using the ladder's own rules. */
function pace(p: Persona, days = 1500): Map<number, number> {
  const runs: Array<Map<number, number>> = [];
  for (let seed = 1; seed <= 5; seed++) {
    const r = rng(seed);
    let xp = 0, harvests = 0, streak = 0, best = 0, floor = 1;
    const types = new Set<number>();
    const first = new Map<number, number>();
    for (let d = 1; d <= days; d++) {
      if (r() < p.rate) {
        xp += snapXp({ firstToday: true, morning: r() < p.morning, plantsBefore: 0 });
        for (let k = 1; k < p.plants; k++) xp += snapXp({ firstToday: false, morning: false, plantsBefore: k });
        streak += 1;
        xp += streakDayXp(streak);
      } else if (r() > 0.4) streak = 0; // a Freeze or a pause covers some misses
      best = Math.max(best, streak);
      for (let c = 0; c < p.cheers; c++) xp += cheerXp(c);
      if (r() < 1 / p.harvestEvery) {
        const cyc = p.cycles(d);
        const kind = Math.floor(r() * p.types(d));
        xp += harvestXp(cyc[Math.floor(r() * cyc.length)]!, !types.has(kind));
        types.add(kind);
        harvests += 1;
      }
      const v = levelState({ xp, harvests, plantTypes: types.size, longestStreak: best, floor });
      for (let n = floor + 1; n <= v.n; n++) first.set(n, d);
      floor = v.n;
    }
    runs.push(first);
  }
  const out = new Map<number, number>();
  for (let n = 2; n <= 30; n++) {
    const ds = runs.map((m) => m.get(n) ?? Infinity).sort((a, b) => a - b);
    out.set(n, ds[2]!);
  }
  return out;
}

test('pacing: Level 4 within two weeks for a regular grower; Level 5 is a real step; the top takes years', () => {
  const reg = pace(PERSONAS.regular);
  const cas = pace(PERSONAS.casual);
  const ded = pace(PERSONAS.dedicated);
  assert.ok(reg.get(4)! <= 14, `regular: Level 4 by day 14 (${reg.get(4)})`);
  assert.ok(cas.get(4)! <= 35, `casual: Level 4 by day 35 (${cas.get(4)})`);
  assert.ok(reg.get(5)! >= 14 && reg.get(5)! <= 35, `regular: Level 5 in weeks 2 to 5 (${reg.get(5)})`);
  assert.ok(reg.get(10)! >= 75 && reg.get(10)! <= 200, `regular: Level 10 in months 3 to 6 (${reg.get(10)})`);
  assert.ok(reg.get(20)! >= 365, `regular: Level 20 takes over a year (${reg.get(20)})`);
  assert.ok(ded.get(30)! >= 600, `dedicated: Level 30 takes well over a year and a half (${ded.get(30)})`);
  assert.ok(Number.isFinite(cas.get(10)!), `casual: Level 10 is still reachable (${cas.get(10)})`);
});

test('service: the ladder view, and a level reached pays its credits once', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-15T06:00:00.000Z'), scenario: 'normal' });
  const lad = await s.getLadder();
  assert.ok(lad.ok);
  if (!lad.ok) return;
  assert.equal(lad.data.total, 30);
  assert.equal(lad.data.levels.length, 30);
  assert.equal(lad.data.levels.filter((x) => x.state === 'current').length, 1);
  assert.equal(lad.data.levels.find((x) => x.state === 'current')!.n, lad.data.level.n);
  const me = await s.getMe();
  assert.ok(me.ok && me.data.level && me.data.level.n === lad.data.level.n, 'Me carries the same level');
  // The sample grower starts without level credits owed.
  const ledger = await s.getLedger();
  assert.ok(ledger.ok && !ledger.data.some((l) => l.reason === 'level_up'));
});

test('climb steps: six levels, yours third from the left, pinned at both ends of the ladder', () => {
  const ns = (n: number) => climbSteps({ n }).steps.map((s) => s.n);
  assert.deepEqual(ns(6), [4, 5, 6, 7, 8, 9]);
  assert.equal(climbSteps({ n: 6 }).you, 2);
  assert.deepEqual(ns(1), [1, 2, 3, 4, 5, 6]);
  assert.equal(climbSteps({ n: 1 }).you, 0);
  assert.deepEqual(ns(2), [1, 2, 3, 4, 5, 6]);
  assert.equal(climbSteps({ n: 2 }).you, 1);
  assert.deepEqual(ns(30), [25, 26, 27, 28, 29, 30]);
  assert.equal(climbSteps({ n: 30 }).you, 5);
  assert.deepEqual(ns(29), [25, 26, 27, 28, 29, 30]);
  assert.equal(climbSteps({ n: 29 }).you, 4);
  const s = climbSteps({ n: 6 }).steps.map((x) => x.state);
  assert.deepEqual(s, ['done', 'done', 'current', 'next', 'locked', 'locked']);
  // Garbage in: clamped, never throws, never empty.
  for (const n of [NaN, -4, 0, 1e9, Infinity]) {
    const r = climbSteps({ n });
    assert.equal(r.steps.length, 6);
    assert.ok(r.you >= 0 && r.you < 6);
  }
  assert.equal(climbSteps({ n: 6 }, LADDER, 3).steps.length, 3);
  assert.equal(climbSteps({ n: 6 }, LADDER, 99).steps.length, 30, 'never more than the ladder');
});

test('headline reward: plants, then a slot, then credits', () => {
  const t = ladderTable();
  for (const r of t) {
    const h = headlineReward(r);
    if (r.rewards.tiers.length) assert.equal(h.kind, 'plants');
    else if (r.rewards.slots) assert.equal(h.kind, 'slot');
    else if (r.rewards.credits) assert.equal(h.kind, 'credits');
    else assert.equal(h.kind, 'none');
  }
  assert.deepEqual(headlineReward({ rewards: { credits: 30, slots: null, tiers: [] } }), { kind: 'credits', credits: 30 });
  assert.deepEqual(headlineReward({ rewards: { credits: 0, slots: null, tiers: [] } }), { kind: 'none' });
});

test('climb window over a server list: sorted, deduplicated, states from n, tolerant of junk', () => {
  const t = ladderTable().map((r) => ({ ...r, state: 'locked' as const }));
  const shuffled = [t[9]!, t[3]!, t[5]!, t[5]!, t[4]!, t[7]!, t[6]!, t[8]!, { ...t[0]!, n: NaN }, null as never];
  const w = climbWindow(shuffled, 6);
  assert.deepEqual(w.steps.map((s) => s.n), [4, 5, 6, 7, 8, 9]);
  assert.equal(w.you, 2);
  assert.deepEqual(w.steps.map((s) => s.state), ['done', 'done', 'current', 'next', 'locked', 'locked']);
  assert.deepEqual(climbWindow([], 3), { steps: [], you: 0 });
  const short = climbWindow(t.slice(0, 3), 2);
  assert.deepEqual(short.steps.map((s) => s.n), [1, 2, 3]);
  assert.equal(short.you, 1);
  assert.equal(climbWindow(t, 99).steps.at(-1)!.n, 30, 'past the top: the last level');
});
