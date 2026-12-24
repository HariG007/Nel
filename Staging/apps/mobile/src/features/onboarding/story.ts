import { cityName, getPlant, type Locale, type MessageKey, type PlantId } from '@nel/shared';
import type { StoryPick } from '../../state/session';

type T = (key: MessageKey, params?: Record<string, string | number>) => string;

/**
 * Say hello's words (founder, 25 Dec 2026): what was tapped, written out in the app language. "Who I am" takes the
 * city when there is one ("Student in Bengaluru"), "Why I grow" is the tapped reason, and "What I'm growing" is the
 * picked plants, so the profile has a real story without anyone typing a word.
 */
export function storyText(t: T, locale: Locale, pick: StoryPick | null, city: string | null, picks: readonly PlantId[] | null): { who?: string; why?: string; what?: string } {
  const out: { who?: string; why?: string; what?: string } = {};
  if (pick?.who) {
    const who = t(`onb.story.who.${pick.who}` as MessageKey);
    out.who = city ? t('onb.story.whoIn', { who, city: cityName(city, locale) }) : who;
  }
  if (pick?.why) out.why = `${t(`onb.story.why.${pick.why}` as MessageKey)}.`;
  if (picks?.length) out.what = picks.map((id) => getPlant(id).name[locale]).join(', ');
  return out;
}
