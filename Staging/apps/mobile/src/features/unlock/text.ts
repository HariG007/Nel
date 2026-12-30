import { getPlant, tierPlants, tierRule, type CatalogEntry, type Locale, type MessageKey } from '@nel/shared';

type T = (key: MessageKey, params?: Record<string, string | number>) => string;
const n = (v: number) => v.toLocaleString('en-IN');

/** "500 XP or your first harvest", "1,500 XP or 3 harvests", "3,000 XP" (PRD 4.3), in the app language. */
export function unlockPath(t: T, tier: 1 | 2 | 3 | 4): string {
  const r = tierRule(tier);
  if (r.harvests === null) return t('unlock.path.xp', { xp: n(r.xp) });
  if (r.harvests === 1) return t('unlock.path.xpFirst', { xp: n(r.xp) });
  return t('unlock.path.xpHarvests', { xp: n(r.xp), count: r.harvests });
}

/** "240 of 500 XP · 0 of 3 harvests": the grower's progress on the free path. */
export function unlockProgress(t: T, u: NonNullable<CatalogEntry['unlock']>): string {
  const xp = t('unlock.have.xp', { have: n(u.xp.have), need: n(u.xp.need) });
  return u.harvests ? `${xp} · ${t('unlock.have.harvests', { have: u.harvests.have, need: u.harvests.need })}` : xp;
}

/** The two plants a tier opens, by name: an early unlock with credits opens the whole tier (PRD 10.2). */
export function tierNames(tier: 1 | 2 | 3 | 4, locale: Locale): { a: string; b: string } {
  const [a = '', b = ''] = tierPlants(tier).map((id) => getPlant(id).name[locale]);
  return { a, b };
}

/** "180 XP to go, or" / "180 XP or 1 harvest to go, or": what is left on the free way in, leading to the credits button. */
export function unlockLeft(t: T, u: NonNullable<CatalogEntry['unlock']>): string {
  const xp = n(Math.max(0, u.xp.need - u.xp.have));
  if (!u.harvests) return t('unlock.left.xp', { xp });
  const h = Math.max(0, u.harvests.need - u.harvests.have);
  return h === 1 ? t('unlock.left.xpHarvest', { xp }) : t('unlock.left.xpHarvests', { xp, count: h });
}
