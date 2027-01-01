import { STRUGGLE_NAME, shownPerKg, type GrowDetail, type InsightTopic, type Locale, type MessageKey, type PlantInsights, type PriceTrend, type WeatherCondition } from '@nel/shared';
import { shortDay } from '../../lib/dates';
import type { IconName } from '../../ui';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export const INSIGHT_ICON: Record<InsightTopic, IconName> = {
  price: 'storefront-outline',
  weather: 'sunny-outline',
  pests: 'bug-outline',
  feeding: 'compost',
};

export const INSIGHT_TITLE: Record<InsightTopic, MessageKey> = {
  price: 'ins.price.title',
  weather: 'ins.weather.title',
  pests: 'ins.pests.title',
  feeding: 'ins.feed.title',
};

export function trendText(t: T, trend: PriceTrend, pct: number): string {
  return trend === 'steady' ? t('ins.trend.steady') : t(trend === 'up' ? 'ins.trend.up' : 'ins.trend.down', { pct: Math.abs(pct) });
}

/** ₹ per kg as people say it: whole rupees, or one decimal under ₹10. */
export function rupees(perKg: number): string {
  const v = shownPerKg(perKg); // the same rounding the price change is worked out from
  return v >= 10 ? String(v) : v.toFixed(1);
}

/** Lower-case the first letter of a title when it sits inside a sentence ("reported aphids"). */
/** The first letter in capitals, for a word that opens a short line ("Mold · 2 nearby"). Other scripts stay as they are. */
function capital(word: string): string {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

export function inSentence(title: string): string {
  return title ? title.charAt(0).toLowerCase() + title.slice(1) : title;
}

/**
 * The one line each card shows (PRD 4.5.1), or null when the topic has no data and its card is hidden.
 * Card order: price, weather, pests, feeding.
 */
export function insightLines(d: PlantInsights, t: T, plantName: string, _locale: Locale): Array<{ topic: InsightTopic; line: string }> {
  const out: Array<{ topic: InsightTopic; line: string }> = [];
  if (d.price) {
    const s = d.price.summary;
    out.push({ topic: 'price', line: t('ins.price.line', { price: rupees(s.perKg), place: d.price.place, trend: trendText(t, s.trend, s.changePct) }) });
  }
  const today = d.weather?.days[0];
  if (today) {
    out.push({ topic: 'weather', line: today.tip ? t('ins.weather.line', { temp: today.max, tip: inSentence(today.tip) }) : t('ins.weather.calm', { temp: today.max }) });
  }
  if (d.pests) {
    const p = d.pests;
    const firstReal = p.entries.find((e) => !e.harmless) ?? p.entries[0];
    const line = p.monthNote
      ?? (p.struggles && d.city ? t('ins.struggles', { n: p.struggles.reporters, plant: plantName, city: d.city, problem: STRUGGLE_NAME[p.struggles.problem] }) : null)
      ?? (firstReal ? t('ins.pests.watch', { problem: inSentence(firstReal.problem) }) : null);
    if (line) out.push({ topic: 'pests', line });
  }
  const f = d.feeding;
  const feedLine =
    f.state === 'not_needed' ? t('ins.feed.none')
    : f.state === 'in_water' ? t('ins.feed.water')
    : f.state === 'expert' ? t('ins.feed.expert')
    : f.state === 'choose' ? t('ins.feed.choose')
    : f.choice === 'natural' ? t('ins.feed.natural', { n: f.recipes.length })
    : t('ins.feed.artificial');
  out.push({ topic: 'feeding', line: feedLine });
  return out;
}

function trendShort(t: T, trend: PriceTrend, pct: number): string {
  return trend === 'steady' ? t('ins.short.steady') : t(trend === 'up' ? 'ins.short.up' : 'ins.short.down', { pct: Math.abs(pct) });
}

const WEATHER_SHORT: Record<WeatherCondition, MessageKey> = { hot: 'ins.short.hot', humid: 'ins.short.humid', cold: 'ins.short.cold' };

export interface InsightCardData {
  topic: InsightTopic;
  /** The full line: for screen readers, and what the sheet expands on. */
  line: string;
  /** What the card shows: a few words. */
  short: string;
  /** Something to act on: a plan to pick, a feed not logged yet, or pests reported near you. */
  nudge: boolean;
}

/** The cards on the plant page: a short line each, and a quiet dot where there is something to do. */
export function insightCards(d: PlantInsights, g: GrowDetail, t: T, plantName: string, locale: Locale): InsightCardData[] {
  return insightLines(d, t, plantName, locale).map(({ topic, line }) => {
    if (topic === 'price' && d.price) {
      const s = d.price.summary;
      return { topic, line, short: t('ins.short.price', { price: rupees(s.perKg), trend: trendShort(t, s.trend, s.changePct) }), nudge: false };
    }
    if (topic === 'weather' && d.weather?.days[0]) {
      const f = d.weather.days[0];
      return { topic, line, short: t('ins.short.weather', { temp: f.max, note: t(f.condition ? WEATHER_SHORT[f.condition] : 'ins.short.calm') }), nudge: false };
    }
    if (topic === 'pests' && d.pests) {
      const p = d.pests;
      const firstReal = p.entries.find((e) => !e.harmless) ?? p.entries[0];
      const short = p.struggles && d.city
        ? t('ins.short.struggles', { n: p.struggles.reporters, problem: capital(STRUGGLE_NAME[p.struggles.problem]) })
        : t('ins.short.watch', { problem: inSentence(firstReal?.problem ?? '') });
      return { topic, line, short, nudge: !!(p.monthNote || p.struggles) };
    }
    const f = d.feeding;
    const fed = g.feeding.lastFedOn;
    const plan = f.choice === 'natural' ? t('ins.short.natural') : t('ins.short.artificial');
    const short =
      f.state === 'not_needed' ? t('ins.short.none')
      : f.state === 'in_water' ? t('ins.short.water')
      : f.state === 'expert' ? t('ins.short.expert')
      : f.state === 'choose' ? t('ins.short.choose')
      : `${plan} · ${fed ? t('ins.short.fed', { date: shortDay(fed, locale) }) : t('ins.short.notFed')}`;
    return { topic, line, short, nudge: f.state === 'choose' || (f.state === 'plan' && !fed) };
  });
}
