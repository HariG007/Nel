import { Fragment, memo, useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { Txt } from './Text';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';

/** Big number with a small raised unit and a round change chip (the "92% ↗" tiles from the references). */
export function StatTile({ label, sub, value, unit, delta, tone = 'plain' }: { label: string; sub?: string; value: string; unit?: string; delta?: { text?: string; up: boolean }; tone?: 'plain' | 'tinted' | 'today' }) {
  return (
    <Card tone={tone} style={styles.tile} accessibilityLabel={`${label} ${value} ${unit ?? ''}`}>
      <Txt variant="bodyStrong" numberOfLines={2}>{label}</Txt>
      {sub ? <Txt variant="small" tone="textMuted" numberOfLines={2}>{sub}</Txt> : null}
      <View style={styles.valueRow}>
        <View style={styles.valueLeft}>
          <Txt variant="h1">{value}</Txt>
          {unit ? <Txt variant="unit" tone="textMuted" style={styles.unit}>{unit}</Txt> : null}
        </View>
        {delta ? (
          <View style={[styles.deltaDot, { backgroundColor: delta.up ? colors.accentSoft : colors.warningSoft }]}>
            <Icon name={delta.up ? 'arrow-up-outline' : 'arrow-down-outline'} size={14} tone={delta.up ? 'accentText' : 'warningText'} />
          </View>
        ) : null}
      </View>
      {delta?.text ? <Txt variant="caption" tone={delta.up ? 'accentText' : 'warningText'}>{delta.text}</Txt> : null}
    </Card>
  );
}

export interface StripStat {
  /** Stable key; the label is used when absent. */
  key?: string;
  icon?: IconName;
  value: string;
  label: string;
  tone?: 'accent' | 'warning';
  testID?: string;
}

/**
 * A row of numbers in ONE card (founder, 30 Dec 2026): equal cells split by a faint rule that stops short of the
 * edges, instead of a tile per number. `surface="card"` is a white card on the page; `"inset"` is the soft fill
 * used inside a card that is already white. Each cell is read as "label: value". Numbers shrink to fit one line
 * rather than wrap, and labels wrap to two lines at most, so Large text and Tamil or Kannada never push it wider.
 */
export const StatStrip = memo(function StatStrip({ stats, surface = 'card', testID }: { stats: StripStat[]; surface?: 'card' | 'inset'; testID?: string }) {
  if (!stats.length) return null;
  return (
    <View style={[styles.statStrip, surface === 'card' ? styles.statCard : styles.statInset]} testID={testID}>
      {stats.map((s, i) => (
        <Fragment key={s.key ?? s.label}>
          {i > 0 ? <View style={styles.statRule} /> : null}
          <View style={styles.statCell} accessible accessibilityLabel={`${s.label}: ${s.value}`} testID={s.testID}>
            {s.icon ? <Icon name={s.icon} size={18} tone={s.tone === 'warning' ? 'warningText' : 'accentText'} /> : null}
            <Txt variant="bodyStrong" align="center" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.statNum}>{s.value}</Txt>
            <Txt variant="caption" tone="textMuted" align="center" numberOfLines={2}>{s.label}</Txt>
          </View>
        </Fragment>
      ))}
    </View>
  );
});

export function ProgressBar({ value, label, tone = 'accent' }: { value: number; label?: string; tone?: 'accent' | 'dark' }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }} style={styles.track}>
      <View style={[styles.fill, { width: `${v * 100}%`, backgroundColor: tone === 'accent' ? colors.accent : colors.primary }]} />
    </View>
  );
}

/** Waveform bar chart for streak history and insights. Empty days are short grey bars; the last bar is today. */
export function StreakBars({ values, max, label }: { values: readonly number[]; max?: number; label: string }) {
  const top = Math.max(1, max ?? Math.max(1, ...values));
  return (
    <View accessibilityLabel={label} accessible style={styles.bars}>
      {values.map((v, i) => {
        const h = v <= 0 ? 6 : 10 + (v / top) * 58;
        const today = i === values.length - 1;
        return <View key={i} style={[styles.bar, { height: h, backgroundColor: v <= 0 ? colors.border : today ? colors.accent : colors.primary }]} />;
      })}
    </View>
  );
}

/** Day timeline from the AquaCrop reference: tap a tick to choose a day. */
export function DayScrubber({ total, selected, today, onSelect }: { total: number; selected: number; today?: number; onSelect: (day: number) => void }) {
  const days = Array.from({ length: Math.max(1, total) }, (_, i) => i + 1);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrub}>
      {days.map((d) => {
        const on = d === selected;
        const future = today !== undefined && d > today;
        return (
          <Pressable
            key={d}
            disabled={future}
            accessibilityRole="button"
            accessibilityLabel={`Day ${d}`}
            accessibilityState={{ selected: on, disabled: future }}
            onPress={() => onSelect(d)}
            style={styles.tickHit}
          >
            <View style={[styles.tick, { height: on ? 28 : d % 5 === 0 ? 18 : 12, backgroundColor: on ? colors.primary : future ? colors.border : colors.textFaint }]} />
            <Txt variant="caption" tone={on ? 'text' : 'textFaint'}>{on || d === 1 || d % 5 === 0 ? String(d) : ' '}</Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export type DayDot = 'pass' | 'soft' | 'review' | 'missed' | 'frozen' | 'paused' | 'today' | 'upcoming' | 'not_tracked';

/**
 * The plant's days as a row of dots (S21): green filled for a counted snap, green ring for a soft pass, amber
 * for review, grey cross for missed, snowflake for a freeze, plane for a pause, dashed for today, faint for
 * upcoming and days before the plant joined. Each dot also says its state in words for screen readers.
 */
export function DayStrip({ days, selected, onSelect, labelFor }: {
  days: Array<{ day: number; dot: DayDot }>; selected: number; onSelect: (day: number) => void; labelFor: (day: number, dot: DayDot) => string;
}) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    const i = days.findIndex((d) => d.day === selected);
    if (i > 4) ref.current?.scrollTo({ x: (i - 3) * 44, animated: false });
  }, []); // only when first shown: the grower's own scrolling wins after that
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {days.map(({ day, dot }) => {
        const on = day === selected;
        const off = dot === 'upcoming' || dot === 'not_tracked';
        return (
          <Pressable
            key={day}
            onPress={() => onSelect(day)}
            disabled={dot === 'upcoming'}
            accessibilityRole="button"
            accessibilityLabel={labelFor(day, dot)}
            accessibilityState={{ selected: on, disabled: dot === 'upcoming' }}
            style={[styles.dayHit, on && styles.dayOn]}
          >
            <View style={[styles.dot, DOT[dot]]}>
              {dot === 'missed' ? <Icon name="close" size={14} tone="textMuted" /> : null}
              {dot === 'frozen' ? <Icon name="snow" size={14} tone="accentText" /> : null}
              {dot === 'paused' ? <Icon name="airplane" size={14} tone="textMuted" /> : null}
              {dot === 'pass' ? <Icon name="checkmark" size={14} tone="textOnAccent" /> : null}
              {dot === 'review' ? <Icon name="time-outline" size={14} tone="warningText" /> : null}
            </View>
            <Txt variant="caption" tone={on ? 'text' : off ? 'textFaint' : 'textMuted'}>{String(day)}</Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const DOT = StyleSheet.create({
  pass: { backgroundColor: colors.accent, borderColor: colors.accent },
  soft: { backgroundColor: colors.surface, borderColor: colors.accent, borderWidth: 2 },
  review: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  missed: { backgroundColor: colors.bg, borderColor: colors.borderStrong },
  frozen: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  paused: { backgroundColor: colors.bg, borderColor: colors.border },
  today: { backgroundColor: colors.surface, borderColor: colors.text, borderStyle: 'dashed', borderWidth: 2 },
  upcoming: { backgroundColor: colors.bg, borderColor: colors.border, opacity: 0.6 },
  not_tracked: { backgroundColor: colors.bg, borderColor: colors.border, opacity: 0.4 },
});

const styles = StyleSheet.create({
  statStrip: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 12, paddingHorizontal: 2, borderRadius: 20, borderCurve: 'continuous' },
  statCard: { backgroundColor: colors.surface },
  statInset: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, paddingVertical: 10 },
  statCell: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4 },
  statRule: { width: 1, marginVertical: 6, backgroundColor: colors.border },
  statNum: { fontVariant: ['tabular-nums'] },
  strip: { gap: 4, paddingVertical: 4 },
  dayHit: { width: 40, alignItems: 'center', gap: 4, paddingVertical: 6, borderRadius: radius.sm },
  dayOn: { backgroundColor: colors.surface },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, minWidth: 140, gap: 4 },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: space.xs },
  valueLeft: { flexDirection: 'row', alignItems: 'flex-start', gap: 2 },
  unit: { marginTop: 4 },
  deltaDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill },
  bars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 80 },
  bar: { width: 8, borderRadius: 4 },
  scrub: { gap: 2, paddingVertical: space.xs, alignItems: 'flex-end' },
  tickHit: { width: 24, minHeight: 48, alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  tick: { width: 2, borderRadius: 1 },
});
