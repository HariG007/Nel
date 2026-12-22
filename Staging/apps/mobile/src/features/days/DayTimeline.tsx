import { useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { space, type DayEntry, type MessageKey } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { DayCard, DayRail, type RailDay, type WeekState } from '../../ui';

/** A day's outcome as the rails and strips draw it. */
export const DAY_STATE: Record<DayEntry['outcome'], WeekState> = {
  pass: 'done', soft_pass: 'soft', review: 'review', queued: 'review', rejected: 'missed', missed: 'missed', frozen: 'frozen',
  paused: 'paused', upcoming: 'upcoming', today: 'today', not_tracked: 'upcoming',
};

/** The words for a day's outcome ("Snap counted", "Missed"…), shared by every day view. */
export const DOT_KEY: Record<DayEntry['outcome'], string> = {
  pass: 'pass', soft_pass: 'soft', review: 'review', queued: 'review', rejected: 'missed', missed: 'missed', frozen: 'frozen',
  paused: 'paused', upcoming: 'upcoming', today: 'today', not_tracked: 'not_tracked',
};

/**
 * A plant's days (S21 your plant hub, S14 someone's plant page): a rail of every day of the crop and the picked day
 * large below it, with its snap, how it went, the stage and the plant's line. `photosHidden` shows no pictures; data
 * saver loads a picture only when tapped; Lite mode shows none.
 */
export function DayTimeline({ days, name, start, photosHidden }: { days: DayEntry[]; name: string; start: number; photosHidden?: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const [picked, setPicked] = useState(start);
  const rail = useMemo((): RailDay[] => days.map((d) => ({
    day: d.day,
    label: String(d.day),
    sub: shortDay(d.date, locale),
    state: DAY_STATE[d.outcome],
    disabled: d.outcome === 'upcoming',
    a11y: `${t('common.day', { n: d.day })}, ${shortDay(d.date, locale)}: ${t(`hub.dot.${DOT_KEY[d.outcome]}` as MessageKey)}`,
  })), [days, locale, t]);
  const day = days.find((d) => d.day === picked) ?? null;
  return (
    <View style={styles.wrap}>
      <DayRail days={rail} selected={picked} onSelect={setPicked} label={t('pp.days')} />
      {day ? <DayDetail key={day.day} d={day} name={name} photosHidden={photosHidden} /> : null}
    </View>
  );
}

/** The picked day: its snap, the plant's voice that day, and the stage the grower tapped. */
export function DayDetail({ d, name, photosHidden }: { d: DayEntry; name: string; photosHidden?: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const [load, setLoad] = useState(false);
  const url = d.photoUrl && !lite && !photosHidden ? d.photoUrl : null;
  const title = `${t('common.day', { n: d.day })} · ${shortDay(d.date, locale)}`;
  return (
    <DayCard
      photo={url ? (dataSaver && !load ? 'tap' : { source: { uri: url }, label: `${name}, ${title}` }) : null}
      onLoad={() => setLoad(true)}
      loadLabel={t('pp.tapToLoad')}
      title={title}
      status={t(`hub.dot.${DOT_KEY[d.outcome]}` as MessageKey)}
      stage={d.stage ? t(`stage.${d.stage}` as MessageKey) : undefined}
      caption={d.caption ? `“${d.caption}”` : undefined}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
});
