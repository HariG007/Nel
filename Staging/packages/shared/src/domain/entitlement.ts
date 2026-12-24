/** Sprout+ subscription states and who may start which plant (PRD 4.3, 22.8). */

import { getPlant, PLANTS, TIER_RULES, tierRule, type PlantId } from './plants.ts';
import { LEVELS, levelFor, plantSlots } from './progression.ts';
import { addDays, type DayKey } from './time.ts';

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
  if (canStartPlant(id, { ...u, sub: 'free' }).allowed) return 'open';
  return u.credits >= tierRule(p.tier).credits ? 'ok' : 'credits';
}

/** Sprout+ plans to test (PRD 22.8.1): prices, trial and benefits are hypotheses until the founder fixes them. */
export const PLUS_PLANS = [
  { id: 'monthly', price: 49, period: 'month' },
  { id: 'yearly', price: 399, period: 'year' },
] as const;
export type PlusPlanId = (typeof PLUS_PLANS)[number]['id'];
export const PLUS_TRIAL_DAYS = 7;
export const PLUS_DRAFT = true;

/**
 * What the Sprout+ page says about one plan before any button (PRD 22.8; founder, 24 Dec 2026), worked out once
 * here so the numbers on the card, the timeline and the button can never disagree.
 *
 * - `perMonth`: the headline price per month in whole rupees (the yearly plan rounds ₹399 / 12 to ₹33).
 * - `billed`: what is charged each time, and `period`.
 * - `trial`: only a first subscription gets the free days (a returning grower pays today).
 * - `chargeOn`: the IST day the first charge happens (today without a trial); `renewsOn`: the next renewal after it.
 * - `savePct`: how much the yearly plan saves against twelve months, for the switch's tag (0 on monthly).
 */
export interface PlusOffer {
  plan: PlusPlanId;
  perMonth: number;
  billed: number;
  period: 'month' | 'year';
  trial: boolean;
  trialDays: number;
  chargeOn: DayKey;
  renewsOn: DayKey;
  savePct: number;
}

/** The yearly plan's saving against paying monthly for a year, in whole percent, never below 0. */
export function yearlySavePct(): number {
  const m = PLUS_PLANS.find((p) => p.id === 'monthly')!;
  const y = PLUS_PLANS.find((p) => p.id === 'yearly')!;
  return Math.max(0, Math.round((1 - y.price / (m.price * 12)) * 100));
}

export function plusOffer(plan: PlusPlanId, sub: SubState, today: DayKey): PlusOffer {
  const p = PLUS_PLANS.find((x) => x.id === plan) ?? PLUS_PLANS[0];
  const trial = sub === 'free';
  const chargeOn = trial ? addDays(today, PLUS_TRIAL_DAYS) : today;
  const days = p.period === 'year' ? 365 : 30;
  return {
    plan: p.id,
    perMonth: p.period === 'year' ? Math.round(p.price / 12) : p.price,
    billed: p.price,
    period: p.period,
    trial,
    trialDays: trial ? PLUS_TRIAL_DAYS : 0,
    chargeOn,
    renewsOn: addDays(chargeOn, days),
    savePct: p.period === 'year' ? yearlySavePct() : 0,
  };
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
