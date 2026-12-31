/**
 * The level ladder: XP, levels, chapters, gates, plant tiers, plant slots and level rewards (founder, 31 Dec 2026:
 * "easy up to Level 4, tougher from Level 5, sticky for a lifetime", and ready for the climbing-path UI to come).
 *
 * How a level is worked out, in simple steps:
 *  1. XP adds up from real growing: one snap a day (50, or double in the morning window, PRD 5.2), a little for each extra plant
 *     snapped that day (10, up to 3), streak days (3, 7, 14, 30, 60, 100, 200, 365), first sprouts, harvests (more for
 *     longer crops, more again for a plant type you never harvested before), and a little from watching (capped).
 *  2. Each level has an XP floor. Levels 1 to 4 are close together (300, 800, 1,500), so a new grower climbs in
 *     the first two weeks. From Level 5 each step is 12% bigger than the one before (1,600, 1,800, 2,000 ...), so a
 *     level keeps meaning something for years.
 *  3. From Level 5 a level also has a gate: harvests, different plant types harvested, and a longest streak. XP alone
 *     cannot carry you past a gate, so the ladder rewards growing, not grinding. Gates only ever go up.
 *  4. Your level is the highest one whose XP floor and gate you have both reached, and it never goes down (the
 *     server keeps the highest level you reached, so a future change to the ladder cannot demote anyone).
 *  5. Reaching a level pays credits once (more at the start of a chapter). Plant tiers and plant slots open at set
 *     XP points along the ladder (a tier can also open by harvests), so the path shows what each climb brings.
 *
 * Everything is server-driven: `clampLadder` reads a config from the server (any shape), keeps what is valid and falls
 * back to LADDER for the rest, so a bad or partial config can never break the app or hand out unbounded rewards.
 * Pure and deterministic; tables are built once per config.
 */

export type ChapterId = 'seed' | 'sprout' | 'sapling' | 'bloom' | 'grove' | 'forest';

export interface LadderGate { harvests: number; plantTypes: number; streak: number }

export interface LadderConfig {
  version: number;
  maxLevel: number;
  /** The XP floors of the easy levels, from Level 1 (always 0). */
  easy: readonly number[];
  /** The XP from the last easy level to the next one, and how much bigger each step after it is. */
  base: number;
  growth: number;
  /** Floors are rounded to this, so they read cleanly. */
  round: number;
  /** A gate applies from its level upwards, until a later one replaces it. */
  gates: ReadonlyArray<{ from: number } & LadderGate>;
  chapters: ReadonlyArray<{ id: ChapterId; from: number; name: string }>;
  /** Plant slots: the level whose XP floor opens each one (the 3rd also opens with a first harvest). */
  slots: ReadonlyArray<{ slots: number; level: number; orFirstHarvest: boolean }>;
  /** Plant tiers: the level whose XP floor opens each one, a harvest count that also opens it, and its credit price. */
  tiers: ReadonlyArray<{ tier: 1 | 2 | 3 | 4; level: number; harvests: number | null; credits: number }>;
  xp: {
    checkIn: number; checkInMorning: number; extraPlant: number; extraPlantsMax: number; firstSprout: number;
    harvestBase: number; harvestPerDay: number; harvestMax: number; newPlantType: number; inspiration: number;
    watcherCheer: number; watcherCheersMax: number; watcherStreakDay: number;
    streak: Readonly<Record<number, number>>;
  };
  credits: {
    firstHarvest: number; harvestShort: number; harvestMid: number; harvestLong: number;
    levelEasy: number; levelBase: number; levelStep: number; levelMax: number; chapterBonus: number;
  };
}

export const LADDER: LadderConfig = {
  version: 2,
  maxLevel: 30,
  easy: [0, 300, 800, 1500],
  base: 1600,
  growth: 1.12,
  round: 50,
  gates: [
    { from: 5, harvests: 2, plantTypes: 1, streak: 0 },
    { from: 6, harvests: 3, plantTypes: 2, streak: 0 },
    { from: 8, harvests: 5, plantTypes: 3, streak: 7 },
    { from: 10, harvests: 8, plantTypes: 4, streak: 7 },
    { from: 12, harvests: 12, plantTypes: 5, streak: 10 },
    { from: 15, harvests: 18, plantTypes: 6, streak: 14 },
    { from: 20, harvests: 30, plantTypes: 8, streak: 21 },
    { from: 25, harvests: 45, plantTypes: 10, streak: 30 },
    { from: 30, harvests: 60, plantTypes: 12, streak: 45 },
  ],
  chapters: [
    { id: 'seed', from: 1, name: 'Seed' },
    { id: 'sprout', from: 5, name: 'Sprout' },
    { id: 'sapling', from: 9, name: 'Sapling' },
    { id: 'bloom', from: 13, name: 'Bloom' },
    { id: 'grove', from: 18, name: 'Grove' },
    { id: 'forest', from: 24, name: 'Forest' },
  ],
  slots: [
    { slots: 3, level: 3, orFirstHarvest: true },
    { slots: 4, level: 6, orFirstHarvest: false },
    { slots: 5, level: 10, orFirstHarvest: false },
  ],
  tiers: [
    { tier: 1, level: 3, harvests: 1, credits: 100 },
    { tier: 2, level: 5, harvests: 3, credits: 250 },
    { tier: 3, level: 8, harvests: null, credits: 600 },
    { tier: 4, level: 11, harvests: 10, credits: 1000 },
  ],
  xp: {
    checkIn: 50, checkInMorning: 100, extraPlant: 10, extraPlantsMax: 3, firstSprout: 25,
    harvestBase: 150, harvestPerDay: 25, harvestMax: 2000, newPlantType: 150, inspiration: 50,
    watcherCheer: 2, watcherCheersMax: 10, watcherStreakDay: 20,
    streak: { 3: 25, 7: 75, 14: 150, 30: 300, 60: 500, 100: 800, 200: 1200, 365: 2000 },
  },
  credits: {
    firstHarvest: 50, harvestShort: 15, harvestMid: 25, harvestLong: 40,
    levelEasy: 10, levelBase: 20, levelStep: 5, levelMax: 100, chapterBonus: 100,
  },
};

// ── Reading a config from the server ───────────────────────────────────────────────────────────────────────

const int = (v: unknown, lo: number, hi: number, dflt: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt;
const num = (v: unknown, lo: number, hi: number, dflt: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const CHAPTER_IDS: readonly ChapterId[] = ['seed', 'sprout', 'sapling', 'bloom', 'grove', 'forest'];

/**
 * A server config, made safe: every field is checked and clamped, lists are sorted, de-duplicated and made
 * monotonic, and anything missing or broken falls back to LADDER. Never throws.
 */
export function clampLadder(raw: unknown): LadderConfig {
  const r = obj(raw);
  const d = LADDER;
  const maxLevel = int(r.maxLevel, 10, 60, d.maxLevel);

  // Easy floors: start at 0, strictly rising, 2 to 8 of them.
  let easy = Array.isArray(r.easy) ? r.easy.map((x) => int(x, 0, 1_000_000, -1)) : [...d.easy];
  const easyOk = easy.length >= 2 && easy.length <= 8 && easy[0] === 0 && easy.every((x, i) => x >= 0 && (i === 0 || x > easy[i - 1]!));
  if (!easyOk) easy = [...d.easy];
  easy = easy.slice(0, maxLevel);

  const pick = <T,>(list: unknown, read: (x: Record<string, unknown>) => T | null, key: (x: T) => number): T[] | null => {
    if (!Array.isArray(list)) return null;
    const out = new Map<number, T>();
    for (const x of list.slice(0, 100)) { const v = read(obj(x)); if (v) out.set(key(v), v); }
    return out.size ? [...out.values()].sort((a, b) => key(a) - key(b)) : null;
  };

  // Gates only ever rise: each one keeps at least the one below it.
  const gatesRaw = pick(r.gates, (g) => {
    const from = int(g.from, 2, maxLevel, -1);
    return from < 2 ? null : { from, harvests: int(g.harvests, 0, 10_000, 0), plantTypes: int(g.plantTypes, 0, 100, 0), streak: int(g.streak, 0, 3650, 0) };
  }, (g) => g.from) ?? d.gates.filter((g) => g.from <= maxLevel).map((g) => ({ ...g }));
  const gates: Array<{ from: number } & LadderGate> = [];
  for (const g of gatesRaw) {
    const prev = gates[gates.length - 1];
    gates.push(prev ? { from: g.from, harvests: Math.max(prev.harvests, g.harvests), plantTypes: Math.max(prev.plantTypes, g.plantTypes), streak: Math.max(prev.streak, g.streak) } : g);
  }

  let chapters = pick(r.chapters, (c) => {
    const id = CHAPTER_IDS.includes(c.id as ChapterId) ? (c.id as ChapterId) : null;
    const from = int(c.from, 1, maxLevel, -1);
    const name = typeof c.name === 'string' && c.name.trim() && c.name.length <= 24 ? c.name.trim() : null;
    return id && from >= 1 && name ? { id, from, name } : null;
  }, (c) => c.from) ?? d.chapters.filter((c) => c.from <= maxLevel).map((c) => ({ ...c }));
  if (chapters[0]?.from !== 1) chapters = [{ ...d.chapters[0]! }, ...chapters.filter((c) => c.from > 1)];

  const slots = pick(r.slots, (s) => {
    const n = int(s.slots, 3, 8, -1);
    const level = int(s.level, 1, maxLevel, -1);
    return n < 3 || level < 1 ? null : { slots: n, level, orFirstHarvest: s.orFirstHarvest === true };
  }, (s) => s.slots) ?? d.slots.filter((s) => s.level <= maxLevel).map((s) => ({ ...s }));
  // A bigger slot count never opens at a lower level.
  for (let i = 1; i < slots.length; i++) if (slots[i]!.level < slots[i - 1]!.level) slots[i] = { ...slots[i]!, level: slots[i - 1]!.level };

  const tiers = pick(r.tiers, (t) => {
    const tier = int(t.tier, 1, 4, -1) as 1 | 2 | 3 | 4;
    const level = int(t.level, 1, maxLevel, -1);
    const harvests = t.harvests === null ? null : int(t.harvests, 1, 10_000, -1);
    return tier < 1 || level < 1 || harvests === -1 ? null : { tier, level, harvests, credits: int(t.credits, 1, 100_000, 100) };
  }, (t) => t.tier);
  const tierList = tiers && tiers.length === 4 ? tiers : d.tiers.map((t) => ({ ...t, level: Math.min(t.level, maxLevel) }));

  const x = obj(r.xp);
  const streakRaw = obj(x.streak);
  const streakDays = Object.keys(streakRaw).map(Number).filter((k) => Number.isInteger(k) && k > 0 && k <= 3650);
  const streak: Record<number, number> = {};
  if (streakDays.length) for (const k of streakDays) streak[k] = int(streakRaw[k], 0, 10_000, 0);
  const xp: LadderConfig['xp'] = {
    checkIn: int(x.checkIn, 0, 1000, d.xp.checkIn),
    checkInMorning: int(x.checkInMorning, 0, 1000, d.xp.checkInMorning),
    extraPlant: int(x.extraPlant, 0, 200, d.xp.extraPlant),
    extraPlantsMax: int(x.extraPlantsMax, 0, 10, d.xp.extraPlantsMax),
    firstSprout: int(x.firstSprout, 0, 1000, d.xp.firstSprout),
    harvestBase: int(x.harvestBase, 0, 10_000, d.xp.harvestBase),
    harvestPerDay: int(x.harvestPerDay, 0, 500, d.xp.harvestPerDay),
    harvestMax: int(x.harvestMax, 0, 50_000, d.xp.harvestMax),
    newPlantType: int(x.newPlantType, 0, 10_000, d.xp.newPlantType),
    inspiration: int(x.inspiration, 0, 10_000, d.xp.inspiration),
    watcherCheer: int(x.watcherCheer, 0, 100, d.xp.watcherCheer),
    watcherCheersMax: int(x.watcherCheersMax, 0, 100, d.xp.watcherCheersMax),
    watcherStreakDay: int(x.watcherStreakDay, 0, 1000, d.xp.watcherStreakDay),
    streak: streakDays.length ? streak : { ...d.xp.streak },
  };
  const c = obj(r.credits);
  const credits: LadderConfig['credits'] = {
    firstHarvest: int(c.firstHarvest, 0, 10_000, d.credits.firstHarvest),
    harvestShort: int(c.harvestShort, 0, 10_000, d.credits.harvestShort),
    harvestMid: int(c.harvestMid, 0, 10_000, d.credits.harvestMid),
    harvestLong: int(c.harvestLong, 0, 10_000, d.credits.harvestLong),
    levelEasy: int(c.levelEasy, 0, 10_000, d.credits.levelEasy),
    levelBase: int(c.levelBase, 0, 10_000, d.credits.levelBase),
    levelStep: int(c.levelStep, 0, 1000, d.credits.levelStep),
    levelMax: int(c.levelMax, 0, 100_000, d.credits.levelMax),
    chapterBonus: int(c.chapterBonus, 0, 100_000, d.credits.chapterBonus),
  };

  return {
    version: int(r.version, 1, 1_000_000, d.version),
    maxLevel,
    easy,
    base: int(r.base, 100, 1_000_000, d.base),
    growth: num(r.growth, 1, 1.5, d.growth),
    round: int(r.round, 1, 1000, d.round),
    gates, chapters, slots, tiers: tierList, xp, credits,
  };
}

// ── The table ──────────────────────────────────────────────────────────────────────────────────────────────

export interface LadderLevel {
  n: number;
  minXp: number;
  chapter: ChapterId;
  /** The chapter's display name (English; the app shows its translation by `chapter`). */
  name: string;
  /** True for the first level of a chapter: a bigger moment on the path. */
  chapterStart: boolean;
  gate: LadderGate;
  /** What reaching this level gives: credits once, and what its XP floor opens. */
  rewards: { credits: number; slots: number | null; tiers: Array<1 | 2 | 3 | 4> };
}

const NO_GATE: LadderGate = { harvests: 0, plantTypes: 0, streak: 0 };
const tables = new WeakMap<LadderConfig, LadderLevel[]>();

/** Every level of a config, built once. Floors only ever rise, and each step after the easy ones is bigger. */
export function ladderTable(cfg: LadderConfig = LADDER): LadderLevel[] {
  const hit = tables.get(cfg);
  if (hit) return hit;
  const floors: number[] = [...cfg.easy];
  const roundTo = (v: number) => Math.max(cfg.round, Math.round(v / cfg.round) * cfg.round);
  const easyN = floors.length;
  for (let n = easyN + 1; n <= cfg.maxLevel; n++) {
    // The first step after the easy levels is `base`; each one after is `growth` times the one before.
    floors.push(floors[floors.length - 1]! + roundTo(cfg.base * cfg.growth ** (n - easyN - 1)));
  }
  const rows: LadderLevel[] = [];
  for (let n = 1; n <= cfg.maxLevel; n++) {
    let chapter = cfg.chapters[0]!;
    for (const c of cfg.chapters) if (n >= c.from) chapter = c;
    let gate = NO_GATE;
    for (const g of cfg.gates) if (n >= g.from) gate = { harvests: g.harvests, plantTypes: g.plantTypes, streak: g.streak };
    const chapterStart = n > 1 && chapter.from === n;
    const lvCredits = n === 1 ? 0
      : n <= cfg.easy.length ? cfg.credits.levelEasy
        : Math.min(cfg.credits.levelMax, cfg.credits.levelBase + cfg.credits.levelStep * (n - cfg.easy.length - 1));
    rows.push({
      n, minXp: floors[n - 1]!, chapter: chapter.id, name: chapter.name, chapterStart, gate,
      rewards: {
        credits: lvCredits + (chapterStart ? cfg.credits.chapterBonus : 0),
        slots: cfg.slots.find((s) => s.level === n)?.slots ?? null,
        tiers: cfg.tiers.filter((t) => t.level === n).map((t) => t.tier),
      },
    });
  }
  tables.set(cfg, rows);
  return rows;
}

/** The XP floor of a level (clamped to the ladder). */
export function levelFloor(n: number, cfg: LadderConfig = LADDER): number {
  const t = ladderTable(cfg);
  return t[Math.max(0, Math.min(t.length - 1, Math.floor(Number.isFinite(n) ? n : 1) - 1))]!.minXp;
}

// ── Where a grower stands ──────────────────────────────────────────────────────────────────────────────────

export interface LadderStats {
  xp: number;
  harvests: number;
  /** Different plant types harvested at least once. */
  plantTypes: number;
  longestStreak: number;
  /** The highest level ever reached (the server keeps it): the level never goes below it. */
  floor?: number;
}

export interface GateNeed { kind: 'harvests' | 'plantTypes' | 'streak'; have: number; need: number }

export interface LevelView {
  n: number;
  chapter: ChapterId;
  name: string;
  minXp: number;
  /** The next level's XP floor, or null at the top. */
  nextAt: number | null;
  /** XP progress toward the next level, 0 to 1 (1 while waiting on a gate or at the top). */
  progress: number;
  xpToNext: number;
  /** What the next level's gate still needs (empty when only XP is left). */
  needs: GateNeed[];
  /** XP is there for the next level, but its gate is not yet: the line that says what to grow. */
  waiting: boolean;
  maxed: boolean;
}

const safeNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

function gateNeeds(gate: LadderGate, s: { harvests: number; plantTypes: number; longestStreak: number }): GateNeed[] {
  const out: GateNeed[] = [];
  if (s.harvests < gate.harvests) out.push({ kind: 'harvests', have: s.harvests, need: gate.harvests });
  if (s.plantTypes < gate.plantTypes) out.push({ kind: 'plantTypes', have: s.plantTypes, need: gate.plantTypes });
  if (s.longestStreak < gate.streak) out.push({ kind: 'streak', have: s.longestStreak, need: gate.streak });
  return out;
}

/** The grower's level: the highest whose XP floor and gate are both reached, never below the floor kept for them. */
export function levelState(raw: LadderStats, cfg: LadderConfig = LADDER): LevelView {
  const t = ladderTable(cfg);
  const s = { xp: safeNum(raw.xp), harvests: safeNum(raw.harvests), plantTypes: safeNum(raw.plantTypes), longestStreak: safeNum(raw.longestStreak) };
  let n = 1;
  for (const row of t) {
    if (s.xp < row.minXp) break;
    if (gateNeeds(row.gate, s).length) break; // a gate stops the climb here, even with XP to spare
    n = row.n;
  }
  n = Math.max(n, Math.min(t.length, safeNum(raw.floor) || 1));
  const cur = t[n - 1]!;
  const next = t[n] ?? null;
  if (!next) return { n, chapter: cur.chapter, name: cur.name, minXp: cur.minXp, nextAt: null, progress: 1, xpToNext: 0, needs: [], waiting: false, maxed: true };
  const needs = gateNeeds(next.gate, s);
  const span = Math.max(1, next.minXp - cur.minXp);
  const progress = Math.min(1, Math.max(0, (s.xp - cur.minXp) / span));
  const xpToNext = Math.max(0, next.minXp - s.xp);
  return { n, chapter: cur.chapter, name: cur.name, minXp: cur.minXp, nextAt: next.minXp, progress, xpToNext, needs, waiting: xpToNext === 0 && needs.length > 0, maxed: false };
}

/** Levels newly reached between two moments (for paying their credits once, by key `level:<n>`). */
export function levelsReached(beforeLevel: number, after: LevelView, cfg: LadderConfig = LADDER): LadderLevel[] {
  const t = ladderTable(cfg);
  const from = Math.max(1, Math.floor(Number.isFinite(beforeLevel) ? beforeLevel : 1));
  return t.filter((r) => r.n > from && r.n <= after.n);
}

// ── The climbing path (UI to come) ─────────────────────────────────────────────────────────────────────────

export type PathState = 'done' | 'current' | 'next' | 'locked';
export interface PathNode extends LadderLevel { state: PathState }

/**
 * A window of the ladder for the climbing path: a few levels behind you, yours, and the ones ahead, each with its
 * state, chapter and rewards. Bounded (at most 40 nodes), so a long ladder never renders all at once.
 */
export function levelPath(view: LevelView, cfg: LadderConfig = LADDER, win: { behind?: number; ahead?: number } = {}): PathNode[] {
  const t = ladderTable(cfg);
  const behind = Math.max(0, Math.min(20, Math.floor(win.behind ?? 2)));
  const ahead = Math.max(1, Math.min(20, Math.floor(win.ahead ?? 6)));
  const lo = Math.max(1, view.n - behind);
  const hi = Math.min(t.length, view.n + ahead);
  return t.slice(lo - 1, hi).map((r) => ({ ...r, state: r.n < view.n ? 'done' : r.n === view.n ? 'current' : r.n === view.n + 1 ? 'next' : 'locked' }));
}

/** Every level with its state, for a screen that scrolls the whole climb (at most maxLevel, 60). */
export function ladderNodes(view: LevelView, cfg: LadderConfig = LADDER): PathNode[] {
  return ladderTable(cfg).map((r) => ({ ...r, state: r.n < view.n ? 'done' : r.n === view.n ? 'current' : r.n === view.n + 1 ? 'next' : 'locked' }));
}

/**
 * The climb screen's steps: a fixed run of `count` levels (default 6) with yours third from the left when it can be
 * (two behind, three ahead); at the bottom of the ladder it starts at Level 1, at the top it ends on the last level.
 * Ladders shorter than `count` show every level. Each step keeps its state, chapter and rewards.
 */
export function climbSteps(view: Pick<LevelView, 'n'>, cfg: LadderConfig = LADDER, count = 6): { steps: PathNode[]; you: number } {
  const t = ladderTable(cfg);
  const n = Math.max(1, Math.min(t.length, Math.floor(Number.isFinite(view.n) ? view.n : 1)));
  return climbWindow(t.map((r): PathNode => ({ ...r, state: r.n < n ? 'done' : r.n === n ? 'current' : r.n === n + 1 ? 'next' : 'locked' })), n, count);
}

/**
 * The same window over a list the server sent (its own ladder, any length): sorted by level, duplicates and broken
 * rows dropped, states recomputed from `n` so a stale row can never put two "you" steps on screen.
 */
export function climbWindow(levels: readonly PathNode[], n: number, count = 6): { steps: PathNode[]; you: number } {
  const seen = new Set<number>();
  const rows = levels
    .filter((r) => r && Number.isInteger(r.n) && r.n >= 1 && r.n <= 60 && !seen.has(r.n) && (seen.add(r.n), true))
    .sort((a, b) => a.n - b.n);
  if (!rows.length) return { steps: [], you: 0 };
  const k = Math.max(1, Math.min(rows.length, Math.floor(Number.isFinite(count) ? count : 6)));
  const nn = Number.isFinite(n) ? Math.floor(n) : rows[0]!.n;
  let at = rows.findIndex((r) => r.n >= nn);
  if (at < 0) at = rows.length - 1;
  const me = rows[at]!.n;
  const lo = Math.max(0, Math.min(at - 2, rows.length - k));
  const steps = rows.slice(lo, lo + k).map((r): PathNode => ({ ...r, state: r.n < me ? 'done' : r.n === me ? 'current' : r.n === me + 1 ? 'next' : 'locked' }));
  return { steps, you: at - lo };
}

export type HeadlineReward = { kind: 'plants'; tiers: Array<1 | 2 | 3 | 4> } | { kind: 'slot'; slot: number } | { kind: 'credits'; credits: number } | { kind: 'none' };

/** The one reward that sells a level best: new plants, else a plant slot, else its credits. */
export function headlineReward(level: Pick<LadderLevel, 'rewards'>): HeadlineReward {
  const r = level.rewards;
  if (r.tiers.length) return { kind: 'plants', tiers: [...r.tiers] };
  if (r.slots !== null && r.slots > 0) return { kind: 'slot', slot: r.slots };
  if (r.credits > 0) return { kind: 'credits', credits: r.credits };
  return { kind: 'none' };
}

// ── Earning ────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * XP for one counted snap: the day's first snap earns the check-in (more in the morning window); the 2nd to 4th
 * plants snapped the same day earn a little each; more plants than that earn nothing more that day.
 */
export function snapXp(o: { firstToday: boolean; morning: boolean; plantsBefore: number }, cfg: LadderConfig = LADDER): number {
  if (o.firstToday) return o.morning ? cfg.xp.checkInMorning : cfg.xp.checkIn;
  const k = safeNum(o.plantsBefore);
  return k >= 1 && k <= cfg.xp.extraPlantsMax ? cfg.xp.extraPlant : 0;
}

/** The bonus for reaching a streak day (3, 7, 14, 30, 60, 100, 200, 365), or 0. */
export function streakDayXp(days: number, cfg: LadderConfig = LADDER): number {
  return cfg.xp.streak[safeNum(days)] ?? 0;
}

/** XP for a harvest: more for a longer crop (by its shortest cycle), more again for a plant type never harvested. */
export function harvestXp(cycleDays: number, newType: boolean, cfg: LadderConfig = LADDER): number {
  const base = Math.min(cfg.xp.harvestMax, cfg.xp.harvestBase + cfg.xp.harvestPerDay * safeNum(cycleDays));
  return base + (newType ? cfg.xp.newPlantType : 0);
}

/** Credits for a harvest: the first one pays most; after that, by how long the crop takes. */
export function harvestCredits(cycleDays: number, first: boolean, cfg: LadderConfig = LADDER): number {
  if (first) return cfg.credits.firstHarvest;
  const d = safeNum(cycleDays);
  return d <= 10 ? cfg.credits.harvestShort : d <= 30 ? cfg.credits.harvestMid : cfg.credits.harvestLong;
}

/** XP for a watcher's cheer: a little each, and nothing after the day's cap (so cheering is never farmed). */
export function cheerXp(cheersBeforeToday: number, cfg: LadderConfig = LADDER): number {
  return safeNum(cheersBeforeToday) < cfg.xp.watcherCheersMax ? cfg.xp.watcherCheer : 0;
}

// ── Slots and tiers on the ladder ──────────────────────────────────────────────────────────────────────────

/** Plant slots: 2 to start, then as the ladder says (by XP floor; the 3rd also by a first harvest). */
export function slotsFor(xp: number, harvests: number, cfg: LadderConfig = LADDER): number {
  const x = safeNum(xp), h = safeNum(harvests);
  let slots = 2;
  for (const s of cfg.slots) if (x >= levelFloor(s.level, cfg) || (s.orFirstHarvest && h >= 1)) slots = Math.max(slots, s.slots);
  return slots;
}

/** The next plant slot and what opens it, or null at the most. */
export function nextSlotFor(xp: number, harvests: number, cfg: LadderConfig = LADDER): { slot: number; xp: number; orFirstHarvest: boolean } | null {
  const have = slotsFor(xp, harvests, cfg);
  const next = cfg.slots.find((s) => s.slots > have);
  return next ? { slot: next.slots, xp: levelFloor(next.level, cfg), orFirstHarvest: next.orFirstHarvest && safeNum(harvests) < 1 } : null;
}

/** A tier's free way in, in XP (its level's floor) and harvests, with its early-unlock price. */
export function tierOnLadder(tier: 1 | 2 | 3 | 4, cfg: LadderConfig = LADDER): { tier: 1 | 2 | 3 | 4; level: number; xp: number; harvests: number | null; credits: number } {
  const t = cfg.tiers.find((x) => x.tier === tier) ?? LADDER.tiers.find((x) => x.tier === tier)!;
  return { tier, level: t.level, xp: levelFloor(t.level, cfg), harvests: t.harvests, credits: t.credits };
}
