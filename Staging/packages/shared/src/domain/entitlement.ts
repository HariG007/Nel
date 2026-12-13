/** Sprout+ subscription states and who may start which plant (PRD 4.3, 22.8). */

import { getPlant, tierRule, type PlantId } from './plants.ts';

export type SubState = 'free' | 'trial' | 'active' | 'grace' | 'hold' | 'expired' | 'pending' | 'refunded' | 'billing_unavailable';

/** Benefits are on only while trial, active or grace (Google Play still retrying). */
export function hasSproutPlus(s: SubState): boolean {
  return s === 'trial' || s === 'active' || s === 'grace';
}

export interface Unlocks {
  xp: number;
  harvests: number;
  /** Plants unlocked for good (by XP, harvests or credits). Never removed when a subscription ends. */
  permanent: readonly PlantId[];
  sub: SubState;
}

export type StartCheck =
  | { allowed: true; via: 'launch' | 'earned' | 'sprout_plus' }
  | { allowed: false; reason: 'locked'; freePath: string; creditCost: number };

/** Can this user start a NEW grow of this plant? A grow already started is never stopped by a lapse. */
export function canStartPlant(id: PlantId, u: Unlocks): StartCheck {
  const p = getPlant(id);
  if (p.tier === 0) return { allowed: true, via: 'launch' };
  if (u.permanent.includes(id) || meetsTier(p.tier, u.xp, u.harvests)) return { allowed: true, via: 'earned' };
  if (hasSproutPlus(u.sub)) return { allowed: true, via: 'sprout_plus' };
  const r = tierRule(p.tier);
  const freePath = r.harvests ? `${r.xp.toLocaleString('en-IN')} XP or ${r.harvests} harvest${r.harvests > 1 ? 's' : ''}` : `${r.xp.toLocaleString('en-IN')} XP`;
  return { allowed: false, reason: 'locked', freePath, creditCost: r.credits };
}

export function meetsTier(tier: 1 | 2 | 3 | 4, xp: number, harvests: number): boolean {
  const r = tierRule(tier);
  return xp >= r.xp || (r.harvests !== null && harvests >= r.harvests);
}

/** Features gated by Sprout+. Points, XP, rank and prizes are never gated (PRD 22.8 fairness rules). */
export type Feature = 'insights' | 'board_advanced' | 'hd_reels' | 'extra_freezes' | 'themes';

export function canUse(_f: Feature, sub: SubState): boolean {
  return hasSproutPlus(sub);
}

/** One message and one next step per state (PRD 22.8.4). */
export function subStatusCopy(s: SubState): { title: string; body: string; cta: string } | null {
  switch (s) {
    case 'free': return null;
    case 'trial': return { title: 'Free trial on', body: 'Renews at the plan price unless you cancel in Google Play.', cta: 'Manage in Google Play' };
    case 'active': return { title: 'Sprout+ is active', body: 'Thank you for growing with us.', cta: 'Manage in Google Play' };
    case 'grace': return { title: 'Payment failed', body: 'Benefits stay on while Google Play retries. Update your payment method.', cta: 'Update payment method' };
    case 'hold': return { title: 'Account on hold', body: 'Fix the payment in Google Play to restore Sprout+.', cta: 'Fix payment' };
    case 'expired': return { title: 'Sprout+ ended', body: 'Plants you started keep growing. Plants you unlocked with XP stay open.', cta: 'Subscribe again' };
    case 'refunded': return { title: 'Refund processed', body: 'Sprout+ benefits are off. Plants you started continue. No points or XP were changed.', cta: 'See plans' };
    case 'pending': return { title: 'Waiting for Google Play', body: 'You are not charged twice. Access starts when Google Play confirms.', cta: 'Check status' };
    case 'billing_unavailable': return { title: 'Billing is not available on this phone', body: 'Everything free still works.', cta: 'See help' };
  }
}
