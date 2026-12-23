import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { cropWeeks, doneRuns, istDayKey, plantRun, type DayEntry, type MessageKey } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { shortDay, weekdayHeader } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { Accordion, CropCalendar, Txt, type CalDay, type WeekState } from '../../ui';

/** A day's outcome as the week strips and the calendar draw it. */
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
 * A plant's days (S21 your plant page, S14 someone's): the crop as a calendar, one circle per day, snapped days
 * joined by a soft band, today ringed in black. No photos here (the snaps sit under the plant at the top). A tap on a
 * past day says how it went, its stage and the plant's line; the footer gives the days in a row and Day N of M.
 */
export function DayTimeline({ days, start, bare = false }: { days: DayEntry[]; name?: string; start: number; photosHidden?: boolean; bare?: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const today = istDayKey(new Date());
  const [picked, setPicked] = useState<number>(start);

  const { weeks, runs } = useMemo(() => {
    const raw = cropWeeks(days);
    return {
      runs: raw.map((row) => doneRuns(row)),
      weeks: raw.map((row) => row.map((d): CalDay | null => {
        if (!d) return null;
        const base = DAY_STATE[d.outcome];
        const isToday = d.date === today;
        const state: WeekState = isToday ? (base === 'done' || base === 'soft' ? 'todayDone' : base === 'today' || base === 'upcoming' ? 'today' : base) : base;
        return {
          day: d.day,
          state,
          disabled: d.outcome === 'upcoming' && !isToday,
          a11y: `${isToday ? `${t('in.today')}, ` : ''}${t('common.day', { n: d.day })}, ${shortDay(d.date, locale)}: ${t(`hub.dot.${DOT_KEY[d.outcome]}` as MessageKey)}`,
        };
      })),
    };
  }, [days, today, locale, t]);

  const d = days.find((x) => x.day === picked) ?? null;
  const { run, progress } = useDaySummary(days, start);

  return (
    <CropCalendar
      weekdays={weekdayHeader(locale)}
      weeks={weeks}
      runs={runs}
      selected={d ? d.day : null}
      onSelect={setPicked}
      label={t('pp.days')}
      run={run}
      progress={progress}
      bare={bare}
      detail={d ? (
        <View style={styles.detail} accessible accessibilityLiveRegion="polite">
          <Txt variant="smallStrong">{`${t('common.day', { n: d.day })} · ${shortDay(d.date, locale)} · ${t(`hub.dot.${DOT_KEY[d.outcome]}` as MessageKey)}${d.stage ? ` · ${t(`stage.${d.stage}` as MessageKey)}` : ''}`}</Txt>
          {d.caption ? <Txt variant="small" tone="textMuted" numberOfLines={2}>{`“${d.caption}”`}</Txt> : null}
        </View>
      ) : undefined}
    />
  );
}

const styles = StyleSheet.create({
  detail: { gap: 2 },
});

/** This crop's days in a row and Day N of M, in words: the calendar's footer, and the summary of its accordion. */
export function useDaySummary(days: DayEntry[], start: number): { run: string; progress: string } {
  const t = useT();
  const today = istDayKey(new Date());
  const n = plantRun(days, today);
  const total = days.length;
  const current = days.find((x) => x.date === today)?.day ?? start;
  return {
    run: n === 1 ? t('hub.run.one') : t('hub.run.many', { n }),
    progress: t('home.dayOf', { n: Math.min(current, total), total }),
  };
}

/**
 * Day by day as a section that folds away (founder, 23 Dec 2026): closed, it still says the run and Day N of M;
 * open, the calendar. One remembered state for every plant page, yours and other growers'.
 */
export function DaysAccordion({ days, start, title }: { days: DayEntry[]; start: number; title: string }) {
  const { run, progress } = useDaySummary(days, start);
  return (
    <Accordion id="days" icon="calendar-outline" title={title} summary={days.length ? `${run} · ${progress}` : undefined} testID="acc-days">
      {days.length ? <DayTimeline days={days} start={start} bare /> : null}
    </Accordion>
  );
}
