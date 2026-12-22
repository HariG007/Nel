/**
 * Plant SOS and save-the-streak rescue (PRD 7.3, 7.4). Pure rules on IST server time; the server applies the same.
 *
 * SOS: a grower asks for help with one plant. Followers who opted in and the Plant Medic board see the card;
 * helpers send one tip each from an approved list (no free text at launch, so no medical or chemical advice
 * slips in). The grower marks a tip Helped: the helper earns XP and credits, and 3 helped tips make a Plant Medic.
 * The app may suggest asking (mold, a vitality drop, two missed days); it never posts for the grower.
 */
import type { Symptom } from './doctor.ts';
import { IST_OFFSET_MIN } from './time.ts';

export const SOS_OPEN_HOURS = 72;
/** After an SOS closes, a new one for the same plant waits this long (no repeat alarms). */
export const SOS_COOLDOWN_HOURS = 24;
export const SOS_TIP_XP = 5;
export const PLANT_MEDIC_TIPS = 3;
/** The vitality drop over the last two snaps that makes the app suggest asking. */
export const SOS_VITALITY_DROP = 20;

/** The approved tips (PRD 7.4). Each is short, safe and reviewed; wording lives in the app's languages. */
export const SOS_TIPS = [
  'water_below', 'let_dry', 'more_light', 'air_flow', 'remove_bad', 'rinse_twice', 'shade_noon', 'check_holes',
  'wash_leaves', 'give_time', 'fresh_start',
] as const;
export type SosTip = (typeof SOS_TIPS)[number];

/** Which tips fit what the grower sees, most useful first. Unknown or "not sure" gets the general list. */
const FOR: Partial<Record<Symptom, readonly SosTip[]>> = {
  fuzz: ['air_flow', 'let_dry', 'remove_bad', 'fresh_start'],
  yellow: ['more_light', 'let_dry', 'check_holes', 'give_time'],
  leggy: ['more_light', 'give_time'],
  wilting: ['water_below', 'shade_noon', 'check_holes'],
  not_sprouting: ['give_time', 'water_below', 'fresh_start'],
  smell: ['rinse_twice', 'air_flow', 'remove_bad', 'fresh_start'],
  slimy: ['rinse_twice', 'let_dry', 'check_holes', 'fresh_start'],
  bugs: ['wash_leaves', 'air_flow', 'remove_bad'],
  holes: ['wash_leaves', 'remove_bad'],
  lines: ['remove_bad', 'wash_leaves'],
  stem: ['remove_bad', 'give_time'],
  brown_tips: ['shade_noon', 'water_below'],
  flowering: ['shade_noon', 'give_time'],
  hulls: ['give_time', 'air_flow'],
};
const GENERAL: readonly SosTip[] = ['more_light', 'water_below', 'let_dry', 'air_flow', 'give_time'];

export function tipsFor(symptom: Symptom | null): readonly SosTip[] {
  return (symptom && FOR[symptom]) || GENERAL;
}

export type SosTrigger = 'asked' | 'mold' | 'vitality' | 'missed';

/** Whether the app should offer "Ask the community?" on a plant (the grower still decides). */
export function sosSuggestion(x: {
  status: string; openSos: boolean; lastProblem: Symptom | null; vitality: readonly number[]; missedDays: number;
}): Exclude<SosTrigger, 'asked'> | null {
  if (x.openSos || x.status === 'harvested' || x.status === 'failed' || x.status === 'paused') return null;
  if (x.lastProblem === 'fuzz' || x.lastProblem === 'smell' || x.lastProblem === 'slimy') return 'mold';
  const v = x.vitality.slice(-3);
  if (v.length >= 2 && v[0]! - v[v.length - 1]! >= SOS_VITALITY_DROP) return 'vitality';
  if (x.missedDays >= 2) return 'missed';
  return null;
}

export type SosAsk = { ok: true } | { ok: false; reason: 'ended' | 'open' | 'cooldown' | 'paused' };

/** One open SOS per plant, a quiet day after the last one closed, never for an ended or paused crop. */
export function canAskSos(x: { status: string; open: { closesAt: string } | null; lastClosedAt: string | null }, now: Date): SosAsk {
  if (x.status === 'harvested' || x.status === 'failed') return { ok: false, reason: 'ended' };
  if (x.status === 'paused') return { ok: false, reason: 'paused' };
  if (x.open && new Date(x.open.closesAt).getTime() > now.getTime()) return { ok: false, reason: 'open' };
  if (x.lastClosedAt && now.getTime() - new Date(x.lastClosedAt).getTime() < SOS_COOLDOWN_HOURS * 3_600_000) return { ok: false, reason: 'cooldown' };
  return { ok: true };
}

export function sosClosesAt(openedAt: Date): Date {
  return new Date(openedAt.getTime() + SOS_OPEN_HOURS * 3_600_000);
}

export type TipCheck = { ok: true } | { ok: false; reason: 'own' | 'sent' | 'closed' | 'blocked' | 'not_approved' };

/** A helper sends one approved tip per SOS, never on their own plant, never across a block. */
export function canSendTip(x: { own: boolean; alreadySent: boolean; open: boolean; blocked: boolean; tip: string; symptom: Symptom | null }): TipCheck {
  if (x.own) return { ok: false, reason: 'own' };
  if (x.blocked) return { ok: false, reason: 'blocked' };
  if (!x.open) return { ok: false, reason: 'closed' };
  if (x.alreadySent) return { ok: false, reason: 'sent' };
  if (!(SOS_TIPS as readonly string[]).includes(x.tip)) return { ok: false, reason: 'not_approved' };
  return { ok: true };
}

/** Board order: unanswered first, then the fewest tips, then the newest. */
export function medicOrder<T extends { tipCount: number; openedAt: string }>(cards: readonly T[]): T[] {
  return [...cards].sort((a, b) => (a.tipCount === 0 ? 0 : 1) - (b.tipCount === 0 ? 0 : 1) || a.tipCount - b.tipCount || b.openedAt.localeCompare(a.openedAt));
}

// ---------------------------------------------------------------- Save-the-streak rescue (PRD 7.3)

export const RESCUE_MIN_STREAK = 5;
/** 9 pm IST: 3 hours before midnight, the same hour a streak shows as at risk. */
export const RESCUE_FROM_HOUR = 21;

/** Whether followers should see "Streak at risk: gift a Freeze" for this grower now. */
export function rescueAsk(x: { optedIn: boolean; streak: number; freezes: number; snappedToday: boolean }, now: Date): boolean {
  const istHour = new Date(now.getTime() + IST_OFFSET_MIN * 60_000).getUTCHours();
  return x.optedIn && x.streak >= RESCUE_MIN_STREAK && x.freezes === 0 && !x.snappedToday && istHour >= RESCUE_FROM_HOUR;
}
