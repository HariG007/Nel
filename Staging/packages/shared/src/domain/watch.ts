/**
 * Watch helpers on top of the cheer limits in limits.ts (PRD 6.1, 6.3, 6.4).
 * Counting rules (one per grower per day, daily cap, 3 for the watcher streak) stay in limits.ts.
 */
import { istDayKey, istMinuteOfDay } from './time.ts';
import { LIMITS, type Cheer } from './limits.ts';

/** Preset sticker reactions. No free-text comments at launch. */
export const CHEER_REACTIONS = ['mist', 'crisp', 'sunshine', 'sprout'] as const;
export type CheerReaction = (typeof CHEER_REACTIONS)[number];
/** Each cheer as an emoji, the phone's own (Noto on Android): Mist it, Crisp, Sunshine, Sprout power. */
export const CHEER_EMOJI: Record<CheerReaction, string> = { mist: '\u{1F4A7}', crisp: '\u{1F96C}', sunshine: '\u2600\uFE0F', sprout: '\u{1F331}' };
/** The cheer a plain tap or a double-tap sends. */
export const DEFAULT_CHEER: CheerReaction = 'sprout';

/**
 * Distinct growers cheered on the IST day of `now`, toward the watcher-streak day. On a quiet day the target scales
 * down to the growers who posted (PRD 16.6 cold start), never below 1.
 */
export function watcherProgress(cheers: readonly Cheer[], now: Date, available?: number): { growers: number; target: number; done: boolean } {
  const today = istDayKey(now);
  const growers = new Set(cheers.filter((c) => istDayKey(c.at) === today).map((c) => c.growerId)).size;
  const target = available === undefined ? LIMITS.cheersCountingForStreak : Math.max(1, Math.min(LIMITS.cheersCountingForStreak, available));
  return { growers: Math.min(growers, target), target, done: growers >= target };
}

/** Your own plants never take your cheers (PRD 6.4 anti-gaming). */
export function isOwnPost(growerId: string, myId: string): boolean {
  return growerId === myId;
}

/** Server time on the Live capture badge, in IST: "7:40 am". */
export function formatIstClock(at: Date): string {
  const m = istMinuteOfDay(at);
  const h24 = Math.floor(m / 60);
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'am' : 'pm'}`;
}

/**
 * Changing your cheer (founder, 24 Dec 2026, like LinkedIn): today's cheer on a plant can be swapped for another
 * of the four, taken back with a tap, and given again. What a tap or a pick does, from what is on record today:
 * - 'new': nothing today, so a fresh cheer (it counts towards the cap and the watcher streak);
 * - 'change': a different one of the four (no new count);
 * - 'remove': taken back (it leaves the plant's count and today's progress, but still uses one of the day's cheers,
 *   and a watcher-streak day already earned stays earned);
 * - 'restore': given again after taking it back (no new count);
 * - 'same': nothing to do.
 */
export type CheerChange = 'new' | 'change' | 'remove' | 'restore' | 'same';
export function cheerChange(current: { reaction: CheerReaction; removed: boolean } | null, next: CheerReaction | null): CheerChange {
  if (!current) return next ? 'new' : 'same';
  if (current.removed) return next ? 'restore' : 'same';
  if (!next) return 'remove';
  return next === current.reaction ? 'same' : 'change';
}
