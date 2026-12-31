import type { PlantId } from './plants.ts';
import { bandRank, type DistanceBand } from './area.ts';

/**
 * Today's Sprouts (PRD 6.1): a 30-second, auto-advancing sequence of 3-second loops, about 8 to 10 plants.
 * Order: followed growers first, then growers in your city (nearest band first), then plants like yours, then the
 * rest; the others only while few people you follow have one (`fillBelow`). One sprout per grower, never your own. Pure functions; the server builds the same order.
 */

export const SPROUT_LOOP_MS = 3000;
export const SPROUTS_MAX = 10;
/** Days in one loop: the newest days of the grow, oldest first. */
export const SPROUT_FRAMES = 6;

export type SproutReason = 'following' | 'nearby' | 'similar' | 'more';
const REASON_RANK: Record<SproutReason, number> = { following: 0, nearby: 1, similar: 2, more: 3 };

export interface SproutSource {
  id: string;
  growerId: string;
  city: string;
  distanceBand: DistanceBand | null;
  plantId: PlantId;
  postedAt: string;
}

export interface SproutContext {
  meId: string;
  /** The viewer's city, or null for browse-only accounts (no Nearby). */
  city: string | null;
  following: ReadonlySet<string>;
  myPlants: ReadonlySet<PlantId>;
  /**
   * Sprouts come from people you follow (founder, 31 Dec 2026). Only while fewer than this many of them have one do
   * others (nearby, plants like yours) fill in, so a new grower's strip is not empty. 0 never fills.
   */
  fillBelow?: number;
}

/** The fewest followed sprouts before the strip stops filling with others. */
export const SPROUT_FILL_BELOW = 3;

export function sproutReason(x: SproutSource, ctx: SproutContext): SproutReason {
  if (ctx.following.has(x.growerId)) return 'following';
  if (ctx.city && x.city === ctx.city) return 'nearby';
  if (ctx.myPlants.has(x.plantId)) return 'similar';
  return 'more';
}

/** The sequence to play: own posts out, the newest post per grower, ordered by reason, band, then newest; capped. */
export function sproutQueue<T extends SproutSource>(items: readonly T[], ctx: SproutContext): Array<T & { reason: SproutReason }> {
  const newest = new Map<string, T>();
  for (const x of items) {
    if (x.growerId === ctx.meId) continue;
    const had = newest.get(x.growerId);
    if (!had || x.postedAt > had.postedAt) newest.set(x.growerId, x);
  }
  const all = [...newest.values()].map((x) => ({ ...x, reason: sproutReason(x, ctx) }));
  const fill = typeof ctx.fillBelow === 'number' && Number.isFinite(ctx.fillBelow) ? Math.max(0, ctx.fillBelow) : SPROUT_FILL_BELOW;
  const followed = all.filter((x) => x.reason === 'following').length;
  return (followed >= fill ? all.filter((x) => x.reason === 'following') : all)
    .sort((a, b) =>
      REASON_RANK[a.reason] - REASON_RANK[b.reason]
      || bandRank(a.distanceBand) - bandRank(b.distanceBand)
      || (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : 0)
      || a.id.localeCompare(b.id))
    .slice(0, SPROUTS_MAX);
}

export type Connection = 'wifi' | 'cellular' | 'offline' | 'unknown';

/**
 * How the player behaves (PRD 6.1, 17): data saver shows stills and autoplays only on wifi; Lite mode and Reduce
 * Motion show stills but keep the timed advance (it can be paused); a screen reader never auto-advances.
 */
export function sproutPlayback(o: { dataSaver: boolean; connection: Connection; lite: boolean; reduceMotion: boolean; screenReader: boolean }): {
  loop: boolean; autoAdvance: boolean; why: 'data_saver' | 'screen_reader' | null;
} {
  const loop = !o.dataSaver && !o.lite && !o.reduceMotion;
  if (o.screenReader) return { loop, autoAdvance: false, why: 'screen_reader' };
  if (o.dataSaver && o.connection !== 'wifi') return { loop, autoAdvance: false, why: 'data_saver' };
  return { loop, autoAdvance: true, why: null };
}

/** The frames to show: the newest SPROUT_FRAMES days, oldest first; a still is the newest day only. */
export function loopFrames<T extends { day: number }>(frames: readonly T[], loop: boolean): T[] {
  const sorted = [...frames].sort((a, b) => a.day - b.day);
  return loop ? sorted.slice(-SPROUT_FRAMES) : sorted.slice(-1);
}

/** Vitality is feedback, not a ranking (PRD 6.1): a green score with a word, never compared with others. */
export type VitalityWord = 'lush' | 'steady' | 'thirsty';
export function vitalityWord(score: number): VitalityWord {
  return score >= 75 ? 'lush' : score >= 50 ? 'steady' : 'thirsty';
}
export const clampVitality = (score: number) => Math.max(0, Math.min(100, Math.round(score)));
