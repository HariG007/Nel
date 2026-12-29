/**
 * Who may start which plant (PRD 4.3). There is no subscription (founder, 29 Dec 2026: no in-app purchases or
 * subscriptions for now): plants open by XP or harvests, or early with Sprout Credits, and stay open for good.
 */

import { getPlant, PLANTS, TIER_RULES, tierRule, type PlantId } from './plants.ts';
import { LEVELS, levelFor, plantSlots } from './progression.ts';

export interface Unlocks {
  xp: number;
  harvests: number;
  /** Plants unlocked for good (by XP, harvests or credits). */
  permanent: readonly PlantId[];
}

export type StartCheck =
  | { allowed: true; via: 'launch' | 'earned' }
  | { allowed: false; reason: 'locked'; freePath: string; creditCost: number };

/** Can this user start a NEW grow of this plant? */
export function canStartPlant(id: PlantId, u: Unlocks): StartCheck {
  const p = getPlant(id);
  if (p.tier === 0) return { allowed: true, via: 'launch' };
  if (u.permanent.includes(id) || meetsTier(p.tier, u.xp, u.harvests)) return { allowed: true, via: 'earned' };
  const r = tierRule(p.tier);
  const freePath = r.harvests ? `${r.xp.toLocaleString('en-IN')} XP or ${r.harvests} harvest${r.harvests > 1 ? 's' : ''}` : `${r.xp.toLocaleString('en-IN')} XP`;
  return { allowed: false, reason: 'locked', freePath, creditCost: r.credits };
}

export function meetsTier(tier: 1 | 2 | 3 | 4, xp: number, harvests: number): boolean {
  const r = tierRule(tier);
  return xp >= r.xp || (r.harvests !== null && harvests >= r.harvests);
}

/** Progress toward a tier's free unlock (PRD 4.3): XP, and harvests where the tier allows them. */
export function tierProgress(tier: 1 | 2 | 3 | 4, xp: number, harvests: number): {
  xp: { have: number; need: number };
  harvests: { have: number; need: number } | null;
  /** The closer of the two paths, 0 to 1. */
  ratio: number;
} {
  const r = tierRule(tier);
  const xpRatio = Math.min(1, xp / r.xp);
  const hRatio = r.harvests ? Math.min(1, harvests / r.harvests) : 0;
  return {
    xp: { have: Math.min(xp, r.xp), need: r.xp },
    harvests: r.harvests ? { have: Math.min(harvests, r.harvests), need: r.harvests } : null,
    ratio: Math.max(xpRatio, hRatio),
  };
}

/** Plants of a tier: an early unlock with credits opens the whole tier for good (PRD 10.2). */
export function tierPlants(tier: 1 | 2 | 3 | 4): PlantId[] {
  return PLANTS.filter((p) => p.tier === tier).map((p) => p.id);
}

export function canUnlockWithCredits(id: PlantId, u: Unlocks & { credits: number }): 'ok' | 'open' | 'launch' | 'credits' {
  const p = getPlant(id);
  if (p.tier === 0) return 'launch';
  if (canStartPlant(id, u).allowed) return 'open';
  return u.credits >= tierRule(p.tier).credits ? 'ok' : 'credits';
}

/**
 * What the next level opens for this grower (the Level sheet): the plant tiers its XP reaches that are not open
 * yet (by harvests or credits), and a new plant slot when its XP gives one. Null at the top level.
 */
export function nextLevelOpens(xp: number, harvests: number, permanent: readonly PlantId[] = []): { level: number; plants: PlantId[]; slot: number | null } | null {
  const safe = Math.max(0, Math.floor(xp));
  const now = levelFor(safe);
  const next = LEVELS.find((l) => l.n === now.n + 1);
  if (!next) return null;
  const plants: PlantId[] = [];
  for (const r of TIER_RULES) {
    if (r.xp > now.minXp && r.xp <= next.minXp && !meetsTier(r.tier, safe, harvests)) {
      for (const id of tierPlants(r.tier)) if (!permanent.includes(id)) plants.push(id);
    }
  }
  const before = plantSlots(safe, harvests);
  const after = plantSlots(next.minXp, harvests);
  return { level: next.n, plants, slot: after > before ? after : null };
}
