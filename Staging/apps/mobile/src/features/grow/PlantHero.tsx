import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { getPlant, recentSnaps, space, type DayEntry, type PlantId } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { plantArt, plantPhoto } from '../../lib/photos';
import { usePrefs } from '../../state/prefs';
import { HeroStats, PlantHeading, PlantStage, StageThumbs, type HeroStat, type StagePage, type StageThumb } from '../../ui';

/**
 * The top of a plant page (yours, S21, or someone's, S14): the name and one line, then a carousel that opens on the
 * plant's illustration and swipes through the latest real snaps (newest first), the thumbnails under it (they follow
 * the swipe, and a tap jumps there), and four numbers in one row. The illustration carries no Day tag: it is not a
 * picture of that day. Lite mode and hidden photos keep only the illustration (local, so it costs no data); data
 * saver loads a snap only once its page is reached.
 */
export function PlantHero({ plantId, title, subtitle, status, stats, days, photosHidden, testID }: {
  plantId: PlantId; title: string; subtitle: string; status?: ReactNode; stats: HeroStat[]; days: DayEntry[];
  photosHidden?: boolean; testID?: string;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const name = getPlant(plantId).name[locale];
  const showSnaps = !lite && !photosHidden;
  const snaps = useMemo(() => (showSnaps ? recentSnaps(days, 6) : []), [days, showSnaps]);

  const pages: StagePage[] = useMemo(() => [
    { key: 'art', kind: 'art' },
    ...snaps.map((d): StagePage => {
      const key = `d${d.day}`;
      const label = t('hub.thumbDay', { n: d.day, date: shortDay(d.date, locale) });
      return {
        key,
        kind: 'photo',
        // Data saver: no picture until its page is reached.
        source: dataSaver && !seen.has(key) ? null : d.photoUrl ? { uri: d.photoUrl } : plantPhoto(plantId),
        label,
        tag: `${t('common.day', { n: d.day })} · ${shortDay(d.date, locale)}`,
      };
    }),
  ], [snaps, dataSaver, seen, plantId, locale, t]);

  const thumbs: StageThumb[] = pages.map((p): StageThumb => p.kind === 'art'
    ? { key: 'art', source: null, art: plantArt(plantId, 'thumb'), label: '', a11y: t('hub.thumbArt', { plant: name }) }
    : { key: p.key, source: p.source, label: p.key.slice(1), a11y: p.label });

  const at = Math.min(index, pages.length - 1);
  const go = useCallback((i: number) => {
    setIndex(i);
    const key = pages[i]?.key;
    if (key && key !== 'art') setSeen((s) => (s.has(key) ? s : new Set(s).add(key)));
  }, [pages]);

  return (
    <View style={styles.hero} testID={testID}>
      <PlantHeading title={title} subtitle={subtitle} status={status} />
      <PlantStage
        pages={pages}
        index={at}
        onIndex={go}
        art={plantArt(plantId)}
        artLabel={t('hub.art', { plant: name })}
        label={t('hub.thumbs')}
      />
      <StageThumbs items={thumbs} selected={pages[at]?.key ?? 'art'} onSelect={(key) => go(Math.max(0, pages.findIndex((p) => p.key === key)))} label={t('hub.thumbs')} />
      <HeroStats stats={stats} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.md },
});
