/**
 * What happens after a snap (PRD 5.2, 5.3, 13.3, 16.3, 16.4): the trust score that decides pass, soft pass or
 * review; the stage milestones; and the offline-queue rules. Pure and server-side in spirit: the phone shows
 * these, the server decides.
 */
import { getPlant, type PlantId } from './plants.ts';
import { XP } from './progression.ts';
import type { CaptureMeta } from '../services/types.ts';

// ── Trust score (PRD 13.3) ──────────────────────────────────────────────────

export type TrustReason = 'anchor' | 'motion' | 'clip' | 'glare' | 'location' | 'checks' | 'offline';

/** Starting thresholds, tuned in the pilot: 70+ pass, 40 to 69 soft pass, below 40 review. Users never see the number. */
export const TRUST = { pass: 70, soft: 40 } as const;

const PENALTY: Record<TrustReason, number> = {
  anchor: 35, // weak match with the Day-1 anchor
  motion: 31, // the clip did not move
  clip: 31, // the clip failed, photo only
  glare: 31, // glare or a transparent container: a soft flag, never a rejection (PRD 16.3)
  location: 20, // location could not be confirmed this time
  checks: 10, // the phone could not run its checks
  offline: 5, // sent later from the offline queue
};

export interface TrustResult { score: number; verdict: 'pass' | 'soft_pass' | 'review'; reasons: TrustReason[] }

/**
 * Layered trust (PRD 13.2): kind to honest users. Each weak layer costs points; one weak layer is still a
 * pass or a soft pass, and only several together send a snap to review. Location turned off is not a flag:
 * the snap counts with fewer perks (no society or city boards).
 */
export function trustScore(c: Pick<CaptureMeta, 'anchorScore' | 'motionOk' | 'clipOk' | 'glare' | 'locationPass' | 'sharpOk' | 'plantFound' | 'offline'>): TrustResult {
  const reasons: TrustReason[] = [];
  let score = 100;
  if (c.anchorScore < 0.6) reasons.push('anchor');
  if (!c.clipOk) reasons.push('clip');
  else if (c.motionOk === false) reasons.push('motion');
  if (c.glare) reasons.push('glare');
  if (c.locationPass === 'weak') reasons.push('location');
  if (c.sharpOk === null && c.plantFound === null) reasons.push('checks');
  if (c.offline) reasons.push('offline');
  for (const r of reasons) score -= PENALTY[r];
  if (c.anchorScore >= 0.6) score -= Math.round((1 - c.anchorScore) * 20);
  score = Math.max(0, Math.min(100, score));
  reasons.sort((a, b) => PENALTY[b] - PENALTY[a]);
  return { score, verdict: score >= TRUST.pass ? 'pass' : score >= TRUST.soft ? 'soft_pass' : 'review', reasons };
}

// ── Milestones (PRD 5.3, 10.1, 10.2) ────────────────────────────────────────

export type MilestoneKey = 'first_sprout' | 'streak_5' | 'week_warrior' | 'first_leaves' | 'harvest_window';

export interface MilestoneRule { badge: string | null; xp: number; credits: number }

/** Each shows a badge, a tip and a prompt for watchers to cheer. XP for streak days comes from streakBonusXp. */
export const MILESTONES: Record<MilestoneKey, MilestoneRule> = {
  first_sprout: { badge: 'first_sprout', xp: XP.firstSprout, credits: 0 },
  streak_5: { badge: null, xp: 0, credits: 0 },
  week_warrior: { badge: 'week_warrior', xp: 0, credits: 10 }, // 7-day streak: 10 credits (PRD 10.2)
  first_leaves: { badge: null, xp: 0, credits: 0 },
  harvest_window: { badge: null, xp: 0, credits: 0 },
};

/** Day of the cycle the first sprout is expected (seeds up). Microgreens: Day 3. */
export function sproutDay(plantId: PlantId): number {
  const { min } = getPlant(plantId).cycle;
  return Math.max(2, Math.min(5, Math.round(min * 0.35)));
}

/**
 * The milestone a counted snap reaches, if any; at most one, the biggest first. `sprouted` says whether this
 * plant already had its first-sprout moment.
 */
export function checkInMilestone(x: { plantId: PlantId; plantDay: number; streak: number; sprouted: boolean }): MilestoneKey | null {
  if (x.plantDay === getPlant(x.plantId).cycle.min) return 'harvest_window';
  if (x.streak === 7) return 'week_warrior';
  if (x.streak === 5) return 'streak_5';
  if (!x.sprouted && x.plantDay >= sproutDay(x.plantId)) return 'first_sprout';
  return null;
}

// ── Offline queue (PRD 13.2, 16.3, 16.4) ────────────────────────────────────

/** A queued snap counts if it reaches the server within this many hours of being taken. */
export const QUEUE_HOURS = 12;
/** Queue size cap, and when to warn that it is nearly full. */
export const QUEUE_CAP = 10;
export const QUEUE_WARN = 8;

/** Hours left to send a snap taken at `takenAt` (ms), never below 0. */
export function queueHoursLeft(takenAt: number, now: number): number {
  return Math.max(0, QUEUE_HOURS - (now - takenAt) / 3_600_000);
}

export type QueueRoom = 'ok' | 'nearly_full' | 'full';
export function queueRoom(count: number): QueueRoom {
  return count >= QUEUE_CAP ? 'full' : count >= QUEUE_WARN ? 'nearly_full' : 'ok';
}
