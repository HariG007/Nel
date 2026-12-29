import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { color as colors, radius, space, type StreakCalDay, type StreakDayState, type StreakMonth } from '@nel/shared';
import { Icon } from './Icon';
import { StreakIcon } from './StreakIcon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const DOT = 36;

/*
 * The streak as a month (founder, 27 Dec 2026, after the Cult reference), in the crop calendar's language: weekday
 * letters, one row per week, a circle per day. A snapped day carries the lit flame in a warm ring; a Freeze day the ice
 * flame; a pause day the water drop; a missed day its date on a soft grey; today a black ring; days to come faint.
 * Days that kept the streak join on a warm band. The arrows move a month, to the first snap's month and no further than
 * this one. Days are not tappable (founder, 27 Dec 2026): a screen reader still reads each day and how it went. The
 * totals close the card.
 */
export const StreakCalendar = memo(function StreakCalendar({ head, month, title, weekdays, onPrev, onNext, prevLabel, nextLabel, dayLabel, totals, label }: {
  /** What heads the card above the month (the streak page puts the streak there: founder's pick "One card"). */
  head?: ReactNode;
  month: StreakMonth;
  title: string;
  weekdays: string[];
  onPrev: () => void;
  onNext: () => void;
  prevLabel: string;
  nextLabel: string;
  dayLabel: (d: StreakCalDay) => string;
  totals: Array<{ key: string; label: string; value: number }>;
  label: string;
}) {
  return (
    <View style={styles.card} testID="streak-calendar">
      <SmoothFill {...CARD} />
      {head ? <View style={styles.top}>{head}</View> : null}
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
                  <View
                    accessible
                    accessibilityLabel={dayLabel(d)}
                    style={[styles.dot, DAY[d.state], d.today && d.state !== 'today' ? styles.todayRing : null]}
                    testID={`streak-day-${d.day}`}
                  >
                    <DayMark d={d} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ))}
      </View>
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

function DayMark({ d }: { d: StreakCalDay }) {
  if (d.state === 'done') return <StreakIcon state="lit" size={22} live={false} bare />;
  if (d.state === 'frozen') return <StreakIcon state="frozen" size={19} live={false} bare />;
  // Repaired with videos (founder, 29 Dec 2026): it kept the streak, so it shows the play mark in the band.
  if (d.state === 'repaired') return <Icon name="play-circle-outline" size={18} tone="accentText" />;
  if (d.state === 'paused') return <StreakIcon state="paused" size={18} live={false} bare />;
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
  repaired: { backgroundColor: colors.accentSoft },
  paused: { backgroundColor: colors.surface },
  missed: { backgroundColor: colors.surfaceMuted },
  today: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.text },
  future: {},
  before: {},
});

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), padding: space.md, gap: space.sm },
  top: { paddingBottom: space.sm, marginBottom: space.xxs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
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
  todayRing: { borderWidth: 2, borderColor: colors.text },
  totals: { flexDirection: 'row', gap: space.xs, paddingTop: space.xxs },
  total: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
});
