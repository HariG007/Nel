import { memo, useCallback, useState } from 'react';
import { Image, PixelRatio, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { color as colors, radius, shadow, space, type JournalEntry, type SnapDay } from '@nel/shared';
import { Icon, Txt } from '../../ui';
import { photoUri, thumbUri } from '../../lib/journalFs';

/**
 * My snaps' month (founder, 1 Jan 2027): a calendar card, Monday first, each snapped day showing its photo. Cells
 * are sized from the card's measured width and snapped to whole device pixels, so every column and row lines up
 * exactly on any phone. Only thumbnails (400 px, on this phone) are drawn here; a full photo loads only in the viewer.
 *
 * A missed day is a plain date, never a warning. A day recorded without its photo on this phone (a restore, a new
 * phone) shows a small phone mark. Several plants on one day show the first and a "+1".
 */

const GAP = 4;

export interface SnapCalendarProps {
  weeks: Array<Array<SnapDay | null>>;
  title: string;
  count: string;
  weekdays: readonly string[];
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onPick: (e: JournalEntry) => void;
  labels: { prev: string; next: string; day: (d: SnapDay) => string };
}

/** Where a snap's picture is on this phone: the thumbnail, else the full photo (after a restore), else nothing. */
export function snapThumb(e: JournalEntry): string | null {
  return thumbUri(e.thumb) ?? photoUri(e.file, e.thumb);
}

export const SnapCalendar = memo(function SnapCalendar(p: SnapCalendarProps) {
  const [w, setW] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    setW((was) => (Math.abs(was - next) < 0.5 ? was : next));
  }, []);
  // Seven equal cells in whole pixels; any spare pixels go to the sides, so the grid is centred to the pixel.
  const cell = w > 0 ? PixelRatio.roundToNearestPixel(Math.floor(((w - GAP * 6) / 7) * PixelRatio.get()) / PixelRatio.get()) : 0;
  const side = w > 0 ? PixelRatio.roundToNearestPixel((w - (cell * 7 + GAP * 6)) / 2) : 0;
  return (
    <View style={styles.card} testID="snaps-calendar">
      <View style={styles.head}>
        <Txt variant="h3" style={styles.flex} numberOfLines={1} accessibilityRole="header">{p.title}</Txt>
        <Txt variant="caption" tone="textMuted" fixed>{p.count}</Txt>
        <NavButton icon="chevron-back" label={p.labels.prev} disabled={!p.canPrev} onPress={p.onPrev} testID="snaps-prev" />
        <NavButton icon="chevron-forward" label={p.labels.next} disabled={!p.canNext} onPress={p.onNext} testID="snaps-next" />
      </View>
      <View onLayout={onLayout} style={{ paddingHorizontal: side }}>
        {cell > 0 ? (
          <>
            <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {p.weekdays.map((d, i) => (
                <View key={i} style={{ width: cell, alignItems: 'center' }}>
                  <Txt variant="caption" tone="textFaint" fixed numberOfLines={1}>{d}</Txt>
                </View>
              ))}
            </View>
            {p.weeks.map((week, r) => (
              <View key={r} style={[styles.row, styles.week]}>
                {week.map((d, i) => <Day key={d ? d.day : `e${r}-${i}`} d={d} size={cell} onPick={p.onPick} label={d ? p.labels.day(d) : ''} />)}
              </View>
            ))}
          </>
        ) : null}
      </View>
    </View>
  );
});

const Day = memo(function Day({ d, size, onPick, label }: { d: SnapDay | null; size: number; onPick: (e: JournalEntry) => void; label: string }) {
  const box = { width: size, height: size };
  if (!d) return <View style={box} />;
  const first = d.entries[0];
  if (!first) {
    return (
      <View style={[box, styles.center, d.today && styles.today]} accessible accessibilityLabel={label}>
        <Txt variant="small" tone={d.future ? 'textFaint' : 'textMuted'} fixed>{String(d.date)}</Txt>
      </View>
    );
  }
  const uri = snapThumb(first);
  const more = d.entries.length - 1;
  return (
    <Pressable
      onPress={() => onPick(first)}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`snap-day-${d.day}`}
      style={({ pressed }) => [box, styles.photoCell, d.today && styles.today, pressed && styles.pressed]}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.fill} resizeMode="cover" fadeDuration={0} />
      ) : (
        <View style={[styles.fill, styles.center, styles.missing]}><Icon name="phone-outline" size={14} tone="textFaint" /></View>
      )}
      {first.counted !== true ? <View style={[styles.fill, styles.veil]} /> : null}
      <Txt variant="caption" fixed tone={uri ? 'textOnPrimary' : 'textMuted'} style={[styles.date, uri ? styles.dateOnPhoto : null]}>{String(d.date)}</Txt>
      {more > 0 ? <View style={styles.more}><Txt variant="caption" fixed style={styles.moreText}>{`+${more}`}</Txt></View> : null}
    </Pressable>
  );
});

function NavButton({ icon, label, disabled, onPress, testID }: { icon: 'chevron-back' | 'chevron-forward'; label: string; disabled: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={6}
      testID={testID}
      style={({ pressed }) => [styles.nav, disabled && styles.navOff, pressed && styles.pressed]}
    >
      <Icon name={icon} size={18} tone={disabled ? 'textFaint' : 'text'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.group, padding: space.md, gap: space.sm, ...shadow.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 36 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  week: { marginTop: GAP },
  center: { alignItems: 'center', justifyContent: 'center' },
  photoCell: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.bg },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  missing: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, borderRadius: 10 },
  veil: { backgroundColor: colors.snapMutedVeil },
  today: { borderRadius: 10, borderWidth: 2, borderColor: colors.accent },
  date: { position: 'absolute', left: 4, top: 2, fontSize: 10, lineHeight: 13, fontWeight: '800' },
  dateOnPhoto: { textShadowColor: colors.photoTextShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  more: { position: 'absolute', right: 3, bottom: 3, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 4 },
  moreText: { fontSize: 9, lineHeight: 12, fontWeight: '800' },
  nav: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  navOff: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
});
