import type { ImageSourcePropType } from 'react-native';
import { readsIn, type LearnItem, type LearnKind, type Locale, type MessageKey } from '@nel/shared';
import { photos, plantPhoto } from '../../lib/photos';
import type { IconName } from '../../ui';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export const KIND_ICON: Record<LearnKind, IconName> = {
  video: 'play-circle-outline', field_tip: 'bulb-outline', interview: 'chat-outline', myth: 'help-outline', seasonal: 'partly-sunny-outline',
};

/** "Video · 2 min". */
export function kicker(it: Pick<LearnItem, 'kind' | 'minutes'>, t: T): string {
  return `${t(`lh.kind.${it.kind}` as MessageKey)} · ${t('lh.minutes', { n: it.minutes })}`;
}

/** Only when it differs from the app language: "In Kannada, with subtitles" or "In Tamil". */
export function langLine(it: Pick<LearnItem, 'language' | 'subtitles' | 'kind'>, locale: Locale, t: T): string | undefined {
  const r = readsIn(it, locale);
  if (r === 'spoken') return undefined;
  const lang = t(`lh.lang.${it.language}` as MessageKey);
  return r === 'subtitled' && (it.kind === 'video' || it.kind === 'interview') ? t('lh.inSub', { lang }) : t('lh.in', { lang });
}

export function learnPhoto(it: Pick<LearnItem, 'plantIds' | 'kind'>): ImageSourcePropType {
  const p = it.plantIds[0];
  if (p) return plantPhoto(p);
  return it.kind === 'seasonal' ? photos.balcony2 : it.kind === 'myth' ? photos.micro2 : photos.balcony1;
}

export function isVideo(it: Pick<LearnItem, 'kind'>): boolean {
  return it.kind === 'video' || it.kind === 'interview';
}
