/**
 * Harvest (PRD 5.4, 7.10, 7.11; S23, S40). Pure rules on server time (IST): when a plant may be harvested, how to
 * cut and store it (draft until the expert signs off), the glow-up frames, the "How I used it" caption check, the
 * next-plant suggestion and the share text. Rewards come from progression and credits.
 */
import type { PlantId } from './plants.ts';
import { getPlant } from './plants.ts';
import type { DayKey } from './time.ts';
import type { Stage } from '../services/types.ts';

export type HarvestAmount = 'little' | 'bowl' | 'lots';
export const HARVEST_AMOUNTS: readonly HarvestAmount[] = ['little', 'bowl', 'lots'];

export type HarvestGate = 'ok' | 'too_early' | 'ended' | 'paused' | 'snap_first';

/**
 * Whether the grower can tap Harvest now. Harvest opens on the plant's earliest harvest day, with no penalty
 * (PRD 16.5), never while paused, and needs today's counted snap as the final photo (PRD 5.4).
 */
export function harvestGate(g: { plantId: PlantId; status: string; day: number; lastSnapOn: DayKey | null }, today: DayKey): HarvestGate {
  if (g.status === 'harvested' || g.status === 'failed') return 'ended';
  if (g.status === 'paused') return 'paused';
  if (g.day < getPlant(g.plantId).cycle.min) return 'too_early';
  if (g.lastSnapOn !== today) return 'snap_first';
  return 'ok';
}

export type HarvestGroup = 'microgreens' | 'sprouts' | 'leafy' | 'pudina' | 'onion';

export function harvestGroup(plantId: PlantId): HarvestGroup {
  if (plantId === 'moong') return 'sprouts';
  if (plantId === 'pudina') return 'pudina';
  if (plantId === 'onion') return 'onion';
  if (plantId === 'coriander' || plantId === 'palak' || plantId === 'keerai') return 'leafy';
  return 'microgreens';
}

/** How to store and how soon to eat, per group (draft for the expert). How to cut comes from the plant guide. */
export const STORE_TIPS: Readonly<Record<HarvestGroup, { cut: string | null; store: string; eat: string }>> = {
  microgreens: {
    cut: 'Cut just above the soil with clean scissors.',
    store: 'Rinse, shake dry and keep in a box lined with a paper towel in the fridge.',
    eat: 'Best within 3 to 5 days.',
  },
  sprouts: {
    cut: 'Nothing to cut: rinse once more and drain well.',
    store: 'Keep in a covered box in the fridge.',
    eat: 'Within 2 days. Throw away if they smell sour or feel slimy.',
  },
  leafy: {
    cut: null,
    store: 'Wrap in a damp cloth or paper towel and keep in the fridge.',
    eat: 'Best within 3 to 4 days.',
  },
  pudina: {
    cut: null,
    store: 'Stand the stems in a glass of water in the fridge, loosely covered.',
    eat: 'Best within a week.',
  },
  onion: {
    cut: null,
    store: 'Wrap the greens in paper and keep them in the fridge.',
    eat: 'Best within a week.',
  },
};

/** Cut, store and eat lines for a plant: the guide's own harvest line first, then the group's tips. */
export function harvestTips(plantId: PlantId): { cut: string; store: string; eat: string } {
  const g = STORE_TIPS[harvestGroup(plantId)];
  const guide = getPlant(plantId).guide?.harvest ?? null;
  const cut = [guide, g.cut].filter(Boolean).join(' ');
  return { cut: cut || 'Cut with clean scissors.', store: g.store, eat: g.eat };
}

export interface ReelDay { day: number; photoUrl: string | null; caption: string | null; stage: Stage | null }

/** The glow-up shows at most this many days. */
export const REEL_MAX = 12;

/** Evenly spaced days for the glow-up, always keeping the first and the last (the harvest day). */
export function reelFrames(days: readonly ReelDay[], max = REEL_MAX): ReelDay[] {
  const sorted = [...days].sort((a, b) => a.day - b.day);
  if (sorted.length <= max) return sorted;
  const out: ReelDay[] = [];
  for (let i = 0; i < max; i++) {
    const at = Math.round((i * (sorted.length - 1)) / (max - 1));
    const d = sorted[at];
    if (d && out[out.length - 1] !== d) out.push(d);
  }
  return out;
}

export const DISH_CAPTION_MAX = 80;
export type DishCaptionCheck = 'ok' | 'empty' | 'too_long' | 'contact';

/**
 * "How I used it" (PRD 7.11): one line about the dish. No phone numbers, links or handles, since the caption is
 * public to watchers.
 */
export function checkDishCaption(text: string): DishCaptionCheck {
  const t = text.trim();
  if (!t) return 'empty';
  if (t.length > DISH_CAPTION_MAX) return 'too_long';
  if (/(\d[\s-]?){7,}/.test(t) || /https?:|www\.|\.com\b|\.in\b|@\w/i.test(t)) return 'contact';
  return 'ok';
}

/** A one-tap next plant after harvest: a launch plant that suits someone who just grew this one (draft). */
export const NEXT_PLANT: Readonly<Partial<Record<PlantId, PlantId>>> = {
  mustard: 'radish', radish: 'methi', methi: 'sunflower', sunflower: 'mustard', moong: 'methi',
  onion: 'coriander', coriander: 'palak', palak: 'keerai', keerai: 'coriander', pudina: 'coriander',
};

export function nextPlantAfter(plantId: PlantId): PlantId {
  return NEXT_PLANT[plantId] ?? 'mustard';
}

/**
 * The text that goes with a shared glow-up (PRD 7.10): plant, days and streak, the grower's nickname only if
 * they chose to show it, and the invite link. Never a location, distance or phone number.
 */
export function shareText(x: { plantName: string; days: number; streak: number; nickname: string | null; link: string }): string {
  const who = x.nickname ? `${x.nickname} grew` : 'I grew';
  const streak = x.streak > 1 ? ` with a ${x.streak}-day streak` : '';
  return `${who} ${x.plantName} in ${x.days} days${streak} on Nel. Grow yours: ${x.link}`;
}
