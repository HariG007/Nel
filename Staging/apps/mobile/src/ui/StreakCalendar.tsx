import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { color as colors, radius, space, type StreakCalDay, type StreakDayState, type StreakMonth } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { Icon } from './Icon';
import { StreakIcon } from './StreakIcon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const DOT = 36;
const SMALL = 32;

/*
 * The streak as a month (founder, 27 Dec 2026, after the Cult reference), in the crop calendar's language: weekday
 * letters, one row per week, a circle per day. A snapped day carries the lit flame in a warm ring; a Freeze day the ice
 * flame; a pause day the water drop; a missed day its date on a soft grey; today a black ring; days to come faint.
 * Days that kept the streak join on a warm band. The arrows move a month, to the first snap's month and no further than
 * this one. A tap on a day says how it went, under the grid. The totals close the card.
 */
export const StreakCalendar = memo(function StreakCalendar({ month, title, weekdays, onPrev, onNext, prevLabel, nextLabel, dayLabel, selected, onSelect, detail, totals, label }: {
  month: StreakMonth;
  title: string;
  weekdays: string[];
  onPrev: () => void;
  onNext: () => void;
  prevLabel: string;
  nextLabel: string;
  dayLabel: (d: StreakCalDay) => string;
  selected: string | null;
  onSelect: (day: string) => void;
  detail?: ReactNode;
  totals: Array<{ key: string; label: string; value: number }>;
  label: string;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.card} testID="streak-calendar">
      <SmoothFill {...CARD} />
      <View style={styles.head}>
        <Txt variant="h2" style={styles.flex} numberOfLines={1} accessibilityRole="header" testID="streak-month">{title}</Txt>
        <NavButton icon="chevron-back" label={prevLabel} onPress={onPrev} disabled={!month.prev} testID="streak-prev" />
        <NavButton icon="chevron-forward" label={nextLabel} onPress={onNext} disabled={!month.next} testID="streak-next" />
      </View>
      <View accessibilityLabel={label}>
        <View style={styles.row}>
          {weekdays.map((w, i) => (
            <View key={i} style={styles.cell}><Txt variant="smallStrong" tone="textMuted" fixed numberOfLines={1}>{w}</Txt></View>
          ))}
        </View>
        {month.weeks.map((row, r) => (
          <View key={`${month.month}-${r}`} style={styles.week}>
            {(month.runs[r] ?? []).map(([a, b]) => (
              <View key={`${a}-${b}`} pointerEvents="none" style={[styles.band, { left: `${(a * 100) / 7}%` as `${number}%`, width: `${((b - a + 1) * 100) / 7}%` as `${number}%` }]} />
            ))}
            {row.map((d, i) => (
              <View key={i} style={styles.cell}>
                {d ? (
                  <Pressable
                    onPress={() => { if (d.day !== selected) { selectFeedback(lite); onSelect(d.day); } }}
                    disabled={d.state === 'future'}
                    hitSlop={3}
                    accessibilityRole="button"
                    accessibilityState={{ selected: d.day === selected, disabled: d.state === 'future' }}
                    aria-selected={d.day === selected}
                    accessibilityLabel={dayLabel(d)}
                    style={[styles.dot, DAY[d.state], d.today && d.state !== 'today' ? styles.todayRing : null, d.day === selected && styles.picked]}
                    testID={`streak-day-${d.day}`}
                  >
                    <DayMark d={d} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ))}
      </View>
      {detail ? <View style={styles.detail} accessibilityLiveRegion="polite">{detail}</View> : null}
      <View style={styles.totals}>
        {totals.map((x) => (
          <View key={x.key} style={styles.total} accessible accessibilityLabel={`${x.value} ${x.label}`} testID={`streak-total-${x.key}`}>
            <Txt variant="h3" fixed numberOfLines={1}>{String(x.value)}</Txt>
            <Txt variant="caption" tone="textMuted" numberOfLines={1}>{x.label}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
});

/** This week, Monday to Sunday: the same marks, smaller, for the streak's hero card. */
export const StreakWeek = memo(function StreakWeek({ days, runs, weekdays, dayLabel, label }: {
  days: StreakCalDay[]; runs: Array<[number, number]>; weekdays: string[]; dayLabel: (d: StreakCalDay) => string; label: string;
}) {
  return (
    <View accessibilityLabel={label} testID="streak-week">
      <View style={styles.row}>
        {weekdays.map((w, i) => (
          <View key={i} style={styles.cell}><Txt variant="caption" tone="textMuted" fixed numberOfLines={1}>{w}</Txt></View>
        ))}
      </View>
      <View style={styles.weekSmall}>
        {runs.map(([a, b]) => (
          <View key={`${a}-${b}`} pointerEvents="none" style={[styles.bandSmall, { left: `${(a * 100) / 7}%` as `${number}%`, width: `${((b - a + 1) * 100) / 7}%` as `${number}%` }]} />
        ))}
        {days.map((d) => (
          <View key={d.day} style={styles.cell}>
            <View style={[styles.dotSmall, DAY[d.state], d.today && d.state !== 'today' ? styles.todayRing : null]} accessible accessibilityLabel={dayLabel(d)}>
              <DayMark d={d} small />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
});

function DayMark({ d, small = false }: { d: StreakCalDay; small?: boolean }) {
  const k = small ? 0.85 : 1;
  if (d.state === 'done') return <StreakIcon state="lit" size={Math.round(20 * k)} live={false} />;
  if (d.state === 'frozen') return <StreakIcon state="frozen" size={Math.round(19 * k)} live={false} />;
  if (d.state === 'paused') return <StreakIcon state="paused" size={Math.round(18 * k)} live={false} />;
  const tone = d.state === 'today' ? 'text' : d.state === 'missed' ? 'textMuted' : 'textFaint';
  return <Txt variant="smallStrong" tone={tone} fixed numberOfLines={1}>{String(d.date)}</Txt>;
}

function NavButton({ icon, label, onPress, disabled, testID }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void; disabled: boolean; testID: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.nav, pressed && styles.navPressed, disabled && styles.navOff]}
      testID={testID}
    >
      <Icon name={icon} size={18} tone={disabled ? 'textFaint' : 'text'} />
    </Pressable>
  );
}

const DAY: Record<StreakDayState, ViewStyle> = StyleSheet.create({
  done: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.fireMid },
  frozen: { backgroundColor: colors.iceSoft },
  paused: { backgroundColor: colors.surface },
  missed: { backgroundColor: colors.surfaceMuted },
  today: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.text },
  future: {},
  before: {},
});

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), padding: space.md, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingBottom: 2 },
  flex: { flex: 1, minWidth: 0 },
  nav: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  navPressed: { transform: [{ scale: 0.94 }] },
  navOff: { opacity: 0.45 },
  row: { flexDirection: 'row', paddingBottom: 2 },
  week: { flexDirection: 'row', height: DOT + 10, alignItems: 'center' },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minWidth: 0 },
  band: { position: 'absolute', top: 3, bottom: 3, borderRadius: (DOT + 4) / 2, backgroundColor: colors.fireBand },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center' },
  weekSmall: { flexDirection: 'row', height: SMALL + 8, alignItems: 'center' },
  bandSmall: { position: 'absolute', top: 2, bottom: 2, borderRadius: (SMALL + 4) / 2, backgroundColor: colors.fireBand },
  dotSmall: { width: SMALL, height: SMALL, borderRadius: SMALL / 2, alignItems: 'center', justifyContent: 'center' },
  todayRing: { borderWidth: 2, borderColor: colors.text },
  picked: { transform: [{ scale: 1.1 }] },
  detail: { paddingHorizontal: 2, gap: 2 },
  totals: { flexDirection: 'row', gap: space.xs, paddingTop: space.xxs },
  total: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
});
