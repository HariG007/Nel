import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { getPlant, recentSnaps, space, type DayEntry, type PlantId } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { plantArt, plantPhoto } from '../../lib/photos';
import { usePrefs } from '../../state/prefs';
import { HeroStats, PlantHeading, PlantStage, StageThumbs, type HeroStat, type StageThumb, type StageView } from '../../ui';

/**
 * The top of a plant page (yours, S21, or someone's, S14): the name and one line, the plant's illustration on its
 * podium, the latest real snaps as thumbnails, and four numbers in one row under them; a thumbnail shows that snap in the
 * illustration's place. Lite mode and hidden photos keep only the illustration (it is local, so it costs no data);
 * data saver shows a snap only once its thumbnail is tapped.
 */
export function PlantHero({ plantId, title, subtitle, status, stats, days, day, photosHidden, testID }: {
  plantId: PlantId; title: string; subtitle: string; status?: ReactNode; stats: HeroStat[]; days: DayEntry[]; day: number;
  photosHidden?: boolean; testID?: string;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const [picked, setPicked] = useState('art');
  const name = getPlant(plantId).name[locale];
  const showSnaps = !lite && !photosHidden;
  const snaps = useMemo(() => (showSnaps ? recentSnaps(days, 6) : []), [days, showSnaps]);
  const src = (d: DayEntry) => (d.photoUrl ? { uri: d.photoUrl } : plantPhoto(plantId));

  const thumbs: StageThumb[] = [
    { key: 'art', source: null, art: plantArt(plantId, 'thumb'), label: '', a11y: t('hub.thumbArt', { plant: name }) },
    ...snaps.map((d): StageThumb => ({
      key: `d${d.day}`,
      // Data saver: no picture until the grower asks for one (the stage then loads that one).
      source: dataSaver ? null : src(d),
      label: String(d.day),
      a11y: t('hub.thumbDay', { n: d.day, date: shortDay(d.date, locale) }),
    })),
  ];
  const pickedDay = picked === 'art' ? null : snaps.find((d) => `d${d.day}` === picked) ?? null;
  const view: StageView = pickedDay
    ? { kind: 'photo', source: src(pickedDay), label: t('hub.thumbDay', { n: pickedDay.day, date: shortDay(pickedDay.date, locale) }) }
    : { kind: 'art' };

  return (
    <View style={styles.hero} testID={testID}>
      <PlantHeading title={title} subtitle={subtitle} status={status} />
      <PlantStage
        art={plantArt(plantId)}
        artLabel={t('hub.art', { plant: name })}
        view={view}
        tag={t('common.day', { n: pickedDay ? pickedDay.day : day })}
      />
      <StageThumbs items={thumbs} selected={pickedDay ? picked : 'art'} onSelect={setPicked} label={t('hub.thumbs')} />
      <HeroStats stats={stats} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.md },
});
