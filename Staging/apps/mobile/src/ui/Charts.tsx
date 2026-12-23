import { memo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { color as colors, radius, shadow, space, type DayMark } from '@nel/shared';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const PANEL: SmoothSpec = { radius: radius.lg, fill: colors.surface };

/**
 * Quiet charts for My insights (S57): one idea per card, numbers first, a small picture under them.
 * No axes, no gridlines, no chart library; each chart carries its meaning in words for screen readers.
 */

/** A card: a small label, one big value with its unit, an optional side note, then the picture. */
export function StatPanel({ label, value, unit, side, children, testID }: {
  label: string; value?: string; unit?: string; side?: ReactNode; children?: ReactNode; testID?: string;
}) {
  return (
    <View style={styles.panel} testID={testID}>
      <SmoothFill {...PANEL} />
      <Txt variant="smallStrong" tone="textMuted">{label}</Txt>
      {value !== undefined ? (
        <View style={styles.heroRow}>
          <View style={styles.hero}>
            <Txt variant="h1" style={styles.num}>{value}</Txt>
            {unit ? <Txt variant="unit" tone="textMuted">{unit}</Txt> : null}
          </View>
          {side ? <View style={styles.side}>{side}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A soft line in a panel when a section has nothing yet: what will fill it. */
export function PanelNote({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.note}>
      <Icon name={icon} size={16} tone="textFaint" />
      <Txt variant="small" tone="textMuted" style={styles.flex}>{text}</Txt>
    </View>
  );
}

/** A thin rule between two parts of one panel. */
export function PanelRule() {
  return <View style={styles.rule} />;
}

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => { const n = Math.round(e.nativeEvent.layout.width); if (n !== w) setW(n); }];
}

/**
 * A small trend line with a faint fill and a dot on the latest value. `invert` puts lower numbers higher (a rank).
 * Fewer than three points is not a trend, so it draws nothing.
 */
export const Spark = memo(function Spark({ values, height = 36, invert = false, label, tone = 'accent' }: {
  values: readonly number[]; height?: number; invert?: boolean; label: string; tone?: 'accent' | 'ink';
}) {
  const [w, onLayout] = useWidth();
  const id = `sp${Math.abs(values.reduce((h, v) => (h * 31 + Math.round(v)) | 0, 7))}`;
  if (values.length < 3) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const pad = 4;
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * Math.max(0, w - pad * 2);
    const r = (v - lo) / span;
    const y = pad + (invert ? r : 1 - r) * (height - pad * 2);
    return [x, y] as const;
  });
  // A gentle curve: each segment eases through the midpoint.
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const area = `${d} L${pts.at(-1)![0]},${height} L${pts[0]![0]},${height} Z`;
  const stroke = tone === 'accent' ? colors.accentText : colors.text;
  const last = pts.at(-1)!;
  return (
    <View onLayout={onLayout} style={{ height }} accessible accessibilityRole="image" accessibilityLabel={label}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.accent} stopOpacity={0.18} />
              <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill={`url(#${id})`} />
          <Path d={d} stroke={stroke} strokeWidth={1.75} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={last[0]} cy={last[1]} r={3.5} fill={colors.surface} stroke={stroke} strokeWidth={1.75} />
        </Svg>
      ) : null}
    </View>
  );
});

/** Seven slim bars, Monday first; the busiest day is green, the rest ink at low contrast. */
export const DayBars = memo(function DayBars({ values, labels, label, height = 56 }: {
  values: readonly number[]; labels: readonly string[]; label: string; height?: number;
}) {
  const top = Math.max(1, ...values);
  const best = values.indexOf(Math.max(...values));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.dayBars}>
      {values.map((v, i) => (
        <View key={i} style={styles.dayCol}>
          <View style={[styles.dayTrack, { height }]}>
            <View style={[styles.dayFill, { height: v > 0 ? Math.max(4, (v / top) * height) : 3, backgroundColor: v <= 0 ? colors.border : i === best ? colors.accent : colors.borderStrong }]} />
          </View>
          <Txt variant="caption" tone={i === best ? 'accentText' : 'textFaint'}>{labels[i]}</Txt>
        </View>
      ))}
    </View>
  );
});

const CELL: Record<DayMark, object> = {
  counted: { backgroundColor: colors.accent },
  frozen: { backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent },
  paused: { backgroundColor: colors.border },
  missed: { borderWidth: 1, borderColor: colors.borderStrong },
  none: { backgroundColor: colors.surfaceMuted },
  future: {},
};

/**
 * The streak calendar: weeks as columns, Monday on top, the current week on the right. Cells fill the width.
 * Today gets a thin ring; days after today are left empty.
 */
export const DayGrid = memo(function DayGrid({ weeks, todayIndex, label }: { weeks: readonly DayMark[][]; todayIndex: number; label: string }) {
  const [w, onLayout] = useWidth();
  const n = weeks.length;
  const gap = 4;
  // Square cells as large as fit (at most 24), then the columns spread so the grid spans the card edge to edge.
  const size = w > 0 ? Math.min(24, Math.floor((w - gap * (n - 1)) / n)) : 0;
  const colGap = n > 1 ? (w - size * n) / (n - 1) : 0;
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label}>
      {size > 0 ? (
        <View style={[styles.grid, { columnGap: colGap }]}>
          {weeks.map((col, c) => (
            <View key={c} style={{ gap }}>
              {col.map((m, r) => {
                const today = c === weeks.length - 1 && r === todayIndex;
                return <View key={r} style={[{ width: size, height: size, borderRadius: Math.round(size / 3.5) }, CELL[m], today && styles.todayRing]} />;
              })}
            </View>
          ))}
        </View>
      ) : <View style={{ height: 7 * 22 }} />}
    </View>
  );
});

/** The calendar's key, in one quiet line. */
export function DayLegend({ items }: { items: ReadonlyArray<{ mark: Exclude<DayMark, 'none' | 'future'>; label: string }> }) {
  return (
    <View style={styles.key} importantForAccessibility="no-hide-descendants">
      {items.map((it) => (
        <View key={it.mark} style={styles.keyItem}>
          <View style={[styles.keyDot, CELL[it.mark]]} />
          <Txt variant="caption" tone="textMuted">{it.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/**
 * One harvest against the plant's guide window: a faint ruler, a soft band for the window, a dot for the days it
 * took. `scale` is [first, last] day shared by every row on the card, so the rows line up.
 */
export function PaceBar({ name, days, min, max, scale, late, value, label }: {
  name: string; days: number; min: number; max: number; scale: readonly [number, number]; late: boolean; value: string; label: string;
}) {
  const [w, onLayout] = useWidth();
  const [lo, hi] = scale;
  const x = (n: number) => ((Math.max(lo, Math.min(n, hi)) - lo) / Math.max(1, hi - lo)) * w;
  return (
    <View style={styles.paceRow} accessible accessibilityLabel={label}>
      <Txt variant="small" numberOfLines={1} style={styles.paceName}>{name}</Txt>
      <View style={styles.paceTrack} onLayout={onLayout}>
        {w > 0 ? (
          <>
            <View style={styles.paceRuler} />
            <View style={[styles.paceBand, { left: x(min), width: Math.max(4, x(max) - x(min)) }]} />
            <View style={[styles.paceDot, { left: x(days) - 5, backgroundColor: late ? colors.surface : colors.accent, borderColor: late ? colors.textMuted : colors.accent }]} />
          </>
        ) : null}
      </View>
      <Txt variant="smallStrong" tone={late ? 'textMuted' : 'text'} style={styles.paceValue}>{value}</Txt>
    </View>
  );
}

/** A labelled share bar (feeding comparison): name, a bar, and its value. The leader is green. */
export function ShareBar({ name, sub, ratio, value, lead, label }: { name: string; sub: string; ratio: number; value: string; lead: boolean; label: string }) {
  const r = Math.max(0, Math.min(1, ratio));
  return (
    <View style={styles.share} accessible accessibilityLabel={label}>
      <View style={styles.shareHead}>
        <View style={styles.shareName}>
          <Txt variant="smallStrong">{name}</Txt>
          <Txt variant="small" tone="textFaint" numberOfLines={1} style={styles.flex}>{sub}</Txt>
        </View>
        <Txt variant="smallStrong" tone={lead ? 'accentText' : 'textMuted'}>{value}</Txt>
      </View>
      <View style={styles.shareTrack}>
        <View style={[styles.shareFill, { width: `${Math.max(4, r * 100)}%`, backgroundColor: lead ? colors.accent : colors.borderStrong }]} />
      </View>
    </View>
  );
}

/** Two small numbers side by side, each with its own line (XP and credits). */
export function MiniStats({ children }: { children: ReactNode }) {
  return <View style={styles.minis}>{children}</View>;
}

export function MiniStat({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <View style={styles.mini}>
      <Txt variant="caption" tone="textMuted">{label}</Txt>
      <Txt variant="h2" style={styles.num}>{value}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { ...smoothBox(PANEL), padding: space.md + 4, gap: space.sm, ...shadow.card },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: -2 },
  hero: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  num: { fontVariant: ['tabular-nums'] },
  side: { alignItems: 'flex-end', paddingBottom: 4 },
  note: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 2 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 2 },
  dayBars: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dayTrack: { width: '100%', maxWidth: 22, justifyContent: 'flex-end' },
  dayFill: { width: '100%', borderRadius: 5 },
  grid: { flexDirection: 'row' },
  todayRing: { borderWidth: 1.5, borderColor: colors.text },
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, rowGap: 4 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  keyDot: { width: 9, height: 9, borderRadius: 3 },
  paceRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 28 },
  paceName: { width: 92 },
  paceTrack: { flex: 1, height: 10, justifyContent: 'center' },
  paceRuler: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: 1, backgroundColor: colors.surfaceMuted },
  paceBand: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: colors.accentSoft },
  paceDot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  paceValue: { width: 36, textAlign: 'right', fontVariant: ['tabular-nums'] },
  share: { gap: 6 },
  shareHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  shareName: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  shareTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  shareFill: { height: 6, borderRadius: 3 },
  minis: { flexDirection: 'row', gap: space.lg },
  mini: { flex: 1, gap: 2 },
});
