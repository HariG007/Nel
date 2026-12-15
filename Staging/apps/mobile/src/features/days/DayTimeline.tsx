import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type DayEntry, type MessageKey } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { DayStrip, Icon, Txt, type DayDot } from '../../ui';

export const DOT: Record<DayEntry['outcome'], DayDot> = {
  pass: 'pass', soft_pass: 'soft', review: 'review', rejected: 'missed', queued: 'review', missed: 'missed', frozen: 'frozen',
  paused: 'paused', upcoming: 'upcoming', today: 'today', not_tracked: 'not_tracked',
};

/**
 * A plant's days (S21 your plant hub, S14 someone's plant page): the dot strip and the picked day's snap, its voice
 * and the stage the grower tapped. `photosHidden` shows no pictures; data saver loads a picture only when tapped.
 */
export function DayTimeline({ days, name, start, photosHidden }: { days: DayEntry[]; name: string; start: number; photosHidden?: boolean }) {
  const t = useT();
  const [picked, setPicked] = useState(start);
  const stripDays = useMemo(() => days.map((d) => ({ day: d.day, dot: DOT[d.outcome] })), [days]);
  const day = days.find((d) => d.day === picked) ?? null;
  return (
    <>
      <DayStrip
        days={stripDays}
        selected={picked}
        onSelect={setPicked}
        labelFor={(d, dot) => `${t('common.day', { n: d })}: ${t(`hub.dot.${dot}` as MessageKey)}`}
      />
      {day ? <DayDetail key={day.day} d={day} name={name} photosHidden={photosHidden} /> : null}
    </>
  );
}

/** The picked day: its snap, the plant's voice that day, and the stage the grower tapped. */
export function DayDetail({ d, name, photosHidden }: { d: DayEntry; name: string; photosHidden?: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const [load, setLoad] = useState(false);
  const photo = d.photoUrl && !lite && !photosHidden ? d.photoUrl : null;
  const label = `${t('common.day', { n: d.day })}, ${shortDay(d.date, locale)}. ${t(`hub.dot.${DOT[d.outcome]}` as MessageKey)}. ${d.caption ?? ''}`;
  return (
    <View style={styles.dayCard}>
      {photo && (!dataSaver || load) ? <Image source={{ uri: photo }} style={styles.dayPhoto} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      {photo && dataSaver && !load ? (
        <Pressable onPress={() => setLoad(true)} accessibilityRole="button" accessibilityLabel={t('pp.tapToLoad')} style={[styles.dayPhoto, styles.load]}>
          <Icon name="image-outline" size={20} tone="textMuted" />
        </Pressable>
      ) : null}
      <View style={styles.flex} accessible accessibilityLabel={label}>
        <Txt variant="bodyStrong">{`${t('common.day', { n: d.day })} · ${shortDay(d.date, locale)}`}</Txt>
        <Txt variant="small" tone="textMuted">{t(`hub.dot.${DOT[d.outcome]}` as MessageKey)}{d.stage ? ` · ${t(`stage.${d.stage}` as MessageKey)}` : ''}</Txt>
        {d.caption ? <Txt variant="small">{`“${d.caption}” ${name}`}</Txt> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  dayCard: { flexDirection: 'row', gap: space.sm, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, padding: space.sm },
  dayPhoto: { width: 64, height: 64, borderRadius: radius.sm },
  load: { backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
