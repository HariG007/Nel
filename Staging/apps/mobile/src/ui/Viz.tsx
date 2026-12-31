import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Pattern, Polygon, Rect, Stop } from 'react-native-svg';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { useStill } from './Motion';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** Chart cards and KPI tiles, with smooth corners. */
const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const CARD_GREEN: SmoothSpec = { radius: radius.lg, fill: colors.plusMid };

/*
 * Data visualisation for My insights (S57). One family of charts on Nel's tokens: soft green bars with the chosen
 * one in Magic Green, hatched tracks, dashed reference lines, dark tooltips. Every chart can be tapped to read a
 * value, speaks its meaning to screen readers, and draws still in Lite mode and with Reduce Motion.
 * Drawn with react-native-svg; text is the app's own Txt laid over the drawing, so it scales and localises.
 */

const AnimatedRect = Animated.createAnimatedComponent(Rect);

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => { const n = Math.round(e.nativeEvent.layout.width); setW((o) => (o === n ? o : n)); }];
}

/** 0 → 1 once when the data changes (charts grow in); still at 1 in Lite mode. */
function useGrow(key: string): Animated.Value {
  const still = useStill();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { v.setValue(1); return; }
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: 620, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [key, still, v]);
  return v;
}

/**
 * The tapped point of a chart. It belongs to the data it was picked from: when the data changes (another range),
 * it goes back to the chart's default, and it can never point past the end of the series, even for one frame.
 */
function useSelect(initial: number | null, count: number, dataKey: string) {
  const lite = usePrefs((s) => s.lite);
  const [picked, setPicked] = useState<{ key: string; i: number | null } | null>(null);
  const raw = picked && picked.key === dataKey ? picked.i : initial;
  const sel = raw !== null && raw >= 0 && raw < count ? raw : null;
  return [sel, (i: number | null) => { selectFeedback(lite); setPicked({ key: dataKey, i }); }] as const;
}

// ── Cards ─────────────────────────────────────────────────────────────────────────────────────────────────

/** A chart card: icon and title on the left, a quiet note on the right ("7 days", "each dot = 1 snap"), then the body. */
export function VizCard({ icon, title, meta, children, testID, tone = 'plain' }: {
  icon?: IconName; title: string; meta?: string; children: ReactNode; testID?: string; tone?: 'plain' | 'green';
}) {
  const green = tone === 'green';
  return (
    <View style={styles.card} testID={testID}>
      <SmoothFill {...(green ? CARD_GREEN : CARD)} />
      <View style={styles.cardHead}>
        {icon ? <Icon name={icon} size={16} tone={green ? 'plusInk' : 'textMuted'} /> : null}
        <Txt variant="smallStrong" tone={green ? 'plusInk' : 'text'} style={styles.flex} numberOfLines={1}>{title}</Txt>
        {meta ? <Txt variant="caption" tone={green ? 'plusInkMuted' : 'textFaint'} numberOfLines={1}>{meta}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

/** "+12% vs last 30 days": green when up, red when down; nothing to compare with shows the words only. */
export function DeltaChip({ pct, vs, invert = false, onDark = false, unit = '%' }: { pct: number | null; vs: string; invert?: boolean; onDark?: boolean; unit?: string }) {
  const good = pct !== null && (invert ? pct < 0 : pct > 0);
  const bad = pct !== null && (invert ? pct > 0 : pct < 0);
  return (
    <View style={styles.delta}>
      {pct !== null && pct !== 0 ? (
        <View style={[styles.deltaDot, { backgroundColor: good ? colors.accent : bad ? colors.danger : colors.textFaint }]}>
          <Icon name={pct > 0 ? 'arrow-up-outline' : 'arrow-down-outline'} size={11} tone="textOnPrimary" />
        </View>
      ) : null}
      {pct !== null ? (
        <Txt variant="caption" tone={onDark ? 'plusInk' : good ? 'accentText' : bad ? 'danger' : 'textMuted'}>{`${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}${unit}`}</Txt>
      ) : null}
      <Txt variant="caption" tone={onDark ? 'plusInkMuted' : 'textFaint'} numberOfLines={1}>{vs}</Txt>
    </View>
  );
}

/** A headline number card (2 × 2 grid): label, big value, change, and a small chart. */
export function KpiCard({ icon, label, value, unit, delta, children, testID }: {
  icon: IconName; label: string; value: string; unit?: string; delta: ReactNode; children?: ReactNode; testID?: string;
}) {
  return (
    <View style={styles.kpi} testID={testID} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
      <SmoothFill {...CARD} />
      <View style={styles.cardHead}>
        <Icon name={icon} size={15} tone="textMuted" />
        <Txt variant="caption" tone="textMuted" numberOfLines={2} style={styles.flex}>{label}</Txt>
      </View>
      <View style={styles.kpiValue}>
        <Txt variant="h1" style={styles.num}>{value}</Txt>
        {unit ? <Txt variant="caption" tone="textMuted">{unit}</Txt> : null}
      </View>
      {delta}
      <View style={styles.kpiChart}>{children}</View>
    </View>
  );
}

export function KpiGrid({ children }: { children: ReactNode }) {
  return <View style={styles.kpiGrid}>{children}</View>;
}

/** A legend item: a dot, a word and an optional value. */
export function LegendItem({ color, label, value, dashed }: { color: string; label: string; value?: string; dashed?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, dashed ? { borderWidth: 1.5, borderColor: color, borderStyle: 'dashed', backgroundColor: 'transparent' } : { backgroundColor: color }]} />
      <Txt variant="caption" tone="textMuted">{label}</Txt>
      {value !== undefined ? <Txt variant="caption" style={styles.num}>{value}</Txt> : null}
    </View>
  );
}

export function Legend({ children }: { children: ReactNode }) {
  return <View style={styles.legend}>{children}</View>;
}

/** The dark pill that reads one value ("Thu · 5"). */
export function Tip({ text }: { text: string }) {
  return <View style={styles.tip} pointerEvents="none"><Txt variant="caption" tone="textOnPrimary" numberOfLines={1}>{text}</Txt></View>;
}

// ── The garden score gauge (ref: a tick-mark half circle) ─────────────────────────────────────────────────

const TICKS = 46;

/**
 * A half circle of fine ticks: filled ones run from soft green to Magic Green up to the score, the rest stay faint.
 * The number sits in the middle with its scale and change under it. Fills tick by tick when the score changes.
 */
export const TickGauge = memo(function TickGauge({ value, label, sub, children, segments, compact = false }: {
  value: number; label: string; sub: string; children?: ReactNode;
  /**
   * Coloured runs along the filled ticks, one per part of the score, in points that add up to `value`
   * (`scoreParts`). Without them the ticks run from soft green to Magic Green.
   */
  segments?: ReadonlyArray<{ points: number; color: string }>;
  /** A small gauge with no number inside, for a summary row; its number is shown beside it. */
  compact?: boolean;
}) {
  const [w, onLayout] = useWidth();
  const still = useStill();
  const count = compact ? 26 : TICKS;
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const target = Math.round((clamped / 100) * count);
  const [shown, setShown] = useState(still ? target : 0);
  const from = useRef(0);
  useEffect(() => {
    if (still) { setShown(target); from.current = target; return; }
    let raf = 0;
    const start = Date.now();
    const a = from.current;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / 700);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(a + (target - a) * e));
      if (t < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, still]);

  const size = compact ? 112 : Math.min(w, 300);
  const r = size / 2 - 4;
  const h = r + (compact ? 8 : 12);
  const cx = size / 2;
  const ticks = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = Math.PI - (i / (count - 1)) * Math.PI;
    const long = !compact && i % 5 === 0;
    const r1 = r * (compact ? 0.74 : long ? 0.76 : 0.8);
    return { x1: cx + Math.cos(a) * r1, y1: r + 6 - Math.sin(a) * r1, x2: cx + Math.cos(a) * r, y2: r + 6 - Math.sin(a) * r };
  }), [r, cx, count, compact]);
  // The colour of each filled tick: the part its share of the score falls in (tick i covers points around (i + ½) / count × 100).
  const tickColor = useMemo(() => {
    if (!segments?.length) return null;
    const ends: number[] = [];
    let run = 0;
    for (const sgm of segments) { run += Math.max(0, sgm.points); ends.push(run); }
    return Array.from({ length: count }, (_, i) => {
      const at = ((i + 0.5) / count) * 100;
      const k = ends.findIndex((e) => at <= e);
      return segments[k === -1 ? segments.length - 1 : k]!.color;
    });
  }, [segments, count]);
  const box = (
    <View style={{ width: size, height: h }}>
      <Svg width={size} height={h}>
        {ticks.map((t, i) => {
          const on = i < shown;
          const k = i / Math.max(1, target - 1);
          return (
            <Line
              key={i}
              {...t}
              stroke={on ? tickColor?.[i] ?? colors.accent : colors.border}
              strokeOpacity={on && !tickColor ? 0.35 + 0.65 * Math.min(1, k) : 1}
              strokeWidth={compact ? 3 : i % 5 === 0 ? 2.4 : 1.8}
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
      {compact ? null : (
        <View style={styles.gaugeCenter} pointerEvents="none">
          <Txt variant="hero" style={styles.num}>{String(value)}</Txt>
          <Txt variant="caption" tone="textMuted">{sub}</Txt>
        </View>
      )}
    </View>
  );
  if (compact) return <View accessible accessibilityRole="image" accessibilityLabel={`${label}: ${value} ${sub}`}>{box}</View>;
  return (
    <View onLayout={onLayout} style={styles.gaugeWrap} accessible accessibilityRole="image" accessibilityLabel={`${label}: ${value} ${sub}`}>
      {size > 0 ? box : <View style={{ height: 160 }} />}
      {children}
    </View>
  );
});

// ── Dot matrix columns (ref: "Emails sent") ───────────────────────────────────────────────────────────────

/** Columns of dots: filled up to each value, faint above. For counts per day or per hour. */
export const DotColumns = memo(function DotColumns({ values, rows, label, height, highlight }: {
  values: readonly number[]; rows?: number; label: string; height?: number; highlight?: number | null;
}) {
  const [w, onLayout] = useWidth();
  const top = Math.max(1, ...values);
  const n = rows ?? Math.min(7, Math.max(3, Math.ceil(top)));
  const H = height ?? n * 7;
  const colW = values.length ? w / values.length : 0;
  const dot = Math.max(2.2, Math.min(3.2, (H / n) * 0.32));
  return (
    <View onLayout={onLayout} style={{ height: H }} accessible accessibilityRole="image" accessibilityLabel={label}>
      {w > 0 ? (
        <Svg width={w} height={H}>
          {values.map((v, c) => {
            const filled = Math.round((v / top) * n);
            const x = colW * c + colW / 2;
            return Array.from({ length: n }, (_, r) => {
              const on = r < filled;
              const y = H - (H / n) * r - H / n / 2;
              const hot = highlight === c;
              return <Circle key={`${c}-${r}`} cx={x} cy={y} r={dot} fill={on ? (hot ? colors.accent : colors.accentText) : colors.chartEmpty} opacity={on && highlight !== undefined && highlight !== null && !hot ? 0.45 : 1} />;
            });
          })}
        </Svg>
      ) : null}
    </View>
  );
});

// ── Bars with a hatched track (ref: "Workload · hours") ──────────────────────────────────────────────────────

/**
 * Columns over hatched tracks; the chosen one is Magic Green with a dark tip above it, the rest soft green.
 * A dashed line marks the average. Tap a column to read it. Starts on the highest.
 */
export const BarChart = memo(function BarChart({ values, labels, tip, avgLabel, label, height = 132, selected, onSelect }: {
  /** A null is a day with no value yet (a day still to come): its track stays empty and cannot be picked. */
  values: ReadonlyArray<number | null>; labels: readonly string[]; tip: (i: number) => string; avgLabel?: string; label: string; height?: number;
  /** Controlled: the picked bar is owned by the screen (a week strip above can pick it too). */
  selected?: number | null; onSelect?: (i: number) => void;
}) {
  const [w, onLayout] = useWidth();
  const nums = values.map((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : null));
  const known = nums.filter((v): v is number => v !== null);
  const top = Math.max(1, ...known);
  let best: number | null = null;
  for (let i = 0; i < nums.length; i++) {
    const v = nums[i];
    if (v !== null && v !== undefined && (best === null || v >= (nums[best] ?? -1))) best = i;
  }
  const dataKey = nums.join(',');
  const [own, selectOwn] = useSelect(best, nums.length, dataKey);
  const lite = usePrefs((st) => st.lite);
  const pickedRaw = onSelect ? (selected ?? null) : own;
  const sel = pickedRaw !== null && pickedRaw >= 0 && pickedRaw < nums.length && nums[pickedRaw] !== null ? pickedRaw : null;
  const select = (i: number) => {
    if (nums[i] === null) return;
    if (onSelect) { selectFeedback(lite); onSelect(i); } else selectOwn(i);
  };
  const grow = useGrow(dataKey);
  const n = nums.length;
  const gap = n > 8 ? 6 : 10;
  const bw = n ? (w - gap * (n - 1)) / n : 0;
  const tipH = 26;
  const chartH = height - tipH;
  const y = (v: number) => tipH + chartH - (v / top) * chartH;
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  const pid = useMemo(() => `hatch${Math.round(Math.random() * 1e6)}`, []);
  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 ? (
          <>
            <View accessible accessibilityRole="image" accessibilityLabel={label}>
            <Svg width={w} height={height}>
              <Defs>
                <Pattern id={pid} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
                  <Line x1={0} y1={0} x2={0} y2={6} stroke={colors.chartHatch} strokeWidth={2.4} />
                </Pattern>
              </Defs>
              {nums.map((v, i) => {
                const x = i * (bw + gap);
                const h = v === null ? 0 : Math.max(4, (v / top) * chartH);
                return (
                  <G key={i}>
                    <Rect x={x} y={tipH} width={bw} height={chartH} rx={Math.min(10, bw / 2.4)} fill={colors.surfaceMuted} />
                    <Rect x={x} y={tipH} width={bw} height={chartH} rx={Math.min(10, bw / 2.4)} fill={`url(#${pid})`} />
                    {v === null ? null : <AnimatedRect
                      x={x}
                      width={bw}
                      rx={Math.min(10, bw / 2.4)}
                      y={grow.interpolate({ inputRange: [0, 1], outputRange: [tipH + chartH, tipH + chartH - h] })}
                      height={grow.interpolate({ inputRange: [0, 1], outputRange: [0, h] })}
                      fill={i === sel ? colors.accent : colors.chartFill}
                    />}
                  </G>
                );
              })}
              {avg > 0 ? <Line x1={0} x2={w} y1={y(avg)} y2={y(avg)} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="3 4" /> : null}
            </Svg>
            </View>
            {sel !== null && nums[sel] !== null ? (
              <View style={[styles.tipAt, { left: Math.max(0, Math.min(w - 120, sel * (bw + gap) + bw / 2 - 60)), top: Math.max(0, tipH + chartH - Math.max(4, (nums[sel]! / top) * chartH) - tipH - 2) }]} pointerEvents="none">
                <Tip text={tip(sel)} />
              </View>
            ) : null}
            {avgLabel && avg > 0 ? <Txt variant="caption" tone="textMuted" style={[styles.avg, { top: Math.max(0, y(avg) - 16) }]}>{avgLabel}</Txt> : null}
            <View style={[StyleSheet.absoluteFill, styles.hitRow, { gap }]}>
              {nums.map((v, i) => (
                <Pressable key={i} style={styles.flex} disabled={v === null} onPress={() => select(i)} accessibilityRole="button" accessibilityLabel={tip(i)} accessibilityState={{ selected: i === sel, disabled: v === null }} aria-selected={i === sel} aria-disabled={v === null} />
              ))}
            </View>
          </>
        ) : null}
      </View>
      <View style={[styles.axis, { gap }]}>
        {labels.map((l, i) => (
          <Txt key={i} variant="caption" tone={i === sel ? 'text' : 'textFaint'} align="center" style={styles.flex} numberOfLines={1}>{l}</Txt>
        ))}
      </View>
    </View>
  );
});

// ── Dots over time with a threshold (ref: "Health score by scan") ─────────────────────────────────────────────

export const DotPlot = memo(function DotPlot({ points, threshold, tip, startLabel, endLabel, thresholdLabel, label, height = 120 }: {
  points: ReadonlyArray<{ value: number }>; threshold: number; tip: (i: number) => string; startLabel: string; endLabel: string;
  thresholdLabel: string; label: string; height?: number;
}) {
  const [w, onLayout] = useWidth();
  const [sel, select] = useSelect(null, points.length, points.map((p) => p.value).join(','));
  const lo = Math.min(30, ...points.map((p) => p.value)) - 5;
  const hi = 100;
  const pad = 8;
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const x = (i: number) => (points.length <= 1 ? w / 2 : pad + (i / (points.length - 1)) * (w - pad * 2));
  const tone = (v: number) => (v < threshold ? colors.danger : v < threshold + 15 ? colors.warning : colors.accent);
  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 ? (
          <>
            <View accessible accessibilityRole="image" accessibilityLabel={label}>
            <Svg width={w} height={height}>
              <Line x1={0} x2={w} y1={y(threshold)} y2={y(threshold)} stroke={colors.danger} strokeOpacity={0.5} strokeWidth={1} strokeDasharray="3 4" />
              {sel !== null ? <Line x1={x(sel)} x2={x(sel)} y1={0} y2={height} stroke={colors.chartGrid} strokeWidth={1} /> : null}
              {points.map((p, i) => (
                <Circle key={i} cx={x(i)} cy={y(p.value)} r={i === sel ? 5.5 : 4} fill={tone(p.value)} stroke={i === sel ? colors.surface : 'none'} strokeWidth={2} />
              ))}
            </Svg>
            </View>
            <Txt variant="caption" tone="danger" style={[styles.thLabel, { top: y(threshold) + 2 }]}>{thresholdLabel}</Txt>
            {sel !== null ? (
              <View style={[styles.tipAt, { left: Math.max(0, Math.min(w - 150, x(sel) - 75)), top: Math.max(0, y(points[sel]!.value) - 32) }]} pointerEvents="none"><Tip text={tip(sel)} /></View>
            ) : null}
            <View style={[StyleSheet.absoluteFill, styles.hitRow]}>
              {points.map((_, i) => (
                <Pressable key={i} style={styles.flex} onPress={() => select(sel === i ? null : i)} accessibilityRole="button" accessibilityLabel={tip(i)} />
              ))}
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.axisEnds}>
        <Txt variant="caption" tone="textFaint">{startLabel}</Txt>
        <Txt variant="caption" tone="textFaint">{endLabel}</Txt>
      </View>
    </View>
  );
});

// ── Radar (ref: "Nutrient balance") ───────────────────────────────────────────────────────────────────────

/** Six habits on one 0–100 scale: you as a filled shape, the target as a dashed ring, faint rings for scale. */
export const Radar = memo(function Radar({ axes, target, label, size = 236 }: {
  axes: ReadonlyArray<{ label: string; value: number }>; target: number; label: string; size?: number;
}) {
  const [sel, select] = useSelect(null, axes.length, axes.map((a) => a.value).join(','));
  const grow = useGrow(axes.map((a) => a.value).join(','));
  const [k, setK] = useState(1);
  useEffect(() => {
    const id = grow.addListener(({ value }) => setK(value));
    return () => grow.removeListener(id);
  }, [grow]);
  const n = axes.length;
  const c = size / 2;
  const R = size / 2 - 34;
  const at = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r] as const;
  };
  const ring = (f: number) => axes.map((_, i) => at(i, R * f).join(',')).join(' ');
  const you = axes.map((a, i) => at(i, R * (Math.max(4, a.value) / 100) * k).join(',')).join(' ');
  return (
    <View style={[styles.radar, { width: size, height: size }]}>
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size}>
        {[0.25, 0.5, 0.75, 1].map((f) => <Polygon key={f} points={ring(f)} fill="none" stroke={colors.chartGrid} strokeWidth={1} />)}
        {axes.map((_, i) => { const [x, y] = at(i, R); return <Line key={i} x1={c} y1={c} x2={x} y2={y} stroke={colors.chartGrid} strokeWidth={1} />; })}
        <Polygon points={you} fill={colors.accent} fillOpacity={0.28} stroke={colors.accentText} strokeWidth={1.75} strokeLinejoin="round" />
        <Polygon points={ring(target / 100)} fill="none" stroke={colors.text} strokeWidth={1.25} strokeDasharray="4 4" strokeOpacity={0.7} />
        {axes.map((a, i) => { const [x, y] = at(i, R * (Math.max(4, a.value) / 100) * k); return <Circle key={i} cx={x} cy={y} r={i === sel ? 4.5 : 3} fill={i === sel ? colors.accent : colors.accentText} />; })}
      </Svg>
      </View>
      {axes.map((a, i) => {
        const [x, y] = at(i, R + 20);
        return (
          <Pressable
            key={i}
            onPress={() => select(sel === i ? null : i)}
            accessibilityRole="button"
            accessibilityLabel={`${a.label} ${a.value}`}
            style={[styles.radarLabel, { left: x - 44, top: y - 16 }]}
          >
            <Txt variant="caption" tone={sel === i ? 'text' : 'textMuted'} align="center" numberOfLines={1}>{a.label}</Txt>
            <Txt variant="caption" tone={a.value >= target ? 'accentText' : 'text'} align="center" style={styles.num}>{String(a.value)}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
});

// ── Two smooth lines (ref: "Moisture & temperature") ──────────────────────────────────────────────────────────

function smooth(pts: ReadonlyArray<readonly [number, number]>): string {
  if (!pts.length) return '';
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

/** Each line on its own scale (they measure different things); tap to read both on one day. */
export const DualLine = memo(function DualLine({ series, xLabels, tip, label, height = 128 }: {
  series: ReadonlyArray<{ values: readonly number[]; color: string }>; xLabels: readonly string[]; tip: (i: number) => string; label: string; height?: number;
}) {
  const [w, onLayout] = useWidth();
  const n = Math.min(...series.map((x) => x.values.length));
  const [sel, select] = useSelect(n ? n - 1 : null, n, series.map((x) => x.values.join(',')).join('|'));
  const pad = 8;
  const x = (i: number) => (n <= 1 ? w / 2 : pad + (i / (n - 1)) * (w - pad * 2));
  const lines = series.map((s) => {
    const lo = Math.min(...s.values), hi = Math.max(...s.values);
    const span = hi - lo || 1;
    // Each line keeps to its own band, so two scales never fight for the same space.
    const pts = s.values.map((v, i) => [x(i), pad + 14 + (1 - (v - lo) / span) * (height - pad * 2 - 28)] as const);
    return { pts, color: s.color };
  });
  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 && n > 1 ? (
          <>
            <View accessible accessibilityRole="image" accessibilityLabel={label}>
            <Svg width={w} height={height}>
              {[0.25, 0.5, 0.75].map((f) => <Line key={f} x1={0} x2={w} y1={height * f} y2={height * f} stroke={colors.chartGrid} strokeWidth={1} />)}
              {sel !== null ? <Line x1={x(sel)} x2={x(sel)} y1={0} y2={height} stroke={colors.textFaint} strokeWidth={1} strokeDasharray="2 3" /> : null}
              {lines.map((l, k) => <Path key={k} d={smooth(l.pts)} stroke={l.color} strokeWidth={2} fill="none" strokeLinecap="round" />)}
              {sel !== null ? lines.map((l, k) => <Circle key={k} cx={l.pts[sel]![0]} cy={l.pts[sel]![1]} r={4} fill={colors.surface} stroke={l.color} strokeWidth={2} />) : null}
            </Svg>
            </View>
            {sel !== null ? (
              <View style={[styles.tipAt, { left: Math.max(0, Math.min(w - 170, x(sel) - 85)), top: 0 }]} pointerEvents="none"><Tip text={tip(sel)} /></View>
            ) : null}
            <View style={[StyleSheet.absoluteFill, styles.hitRow]}>
              {Array.from({ length: n }, (_, i) => (
                <Pressable key={i} style={styles.flex} onPress={() => select(i)} accessibilityRole="button" accessibilityLabel={tip(i)} />
              ))}
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.axisEnds}>
        {xLabels.map((l, i) => <Txt key={i} variant="caption" tone="textFaint">{l}</Txt>)}
      </View>
    </View>
  );
});

// ── Earned up, spent down (ref: "Pipeline activity") ──────────────────────────────────────────────────────────

export const MirrorBars = memo(function MirrorBars({ up, down, labels, tip, label, height = 132 }: {
  up: readonly number[]; down: readonly number[]; labels: readonly string[]; tip: (i: number) => string; label: string; height?: number;
}) {
  const [w, onLayout] = useWidth();
  const n = Math.min(up.length, down.length);
  const [sel, select] = useSelect(null, n, `${up.join(',')}|${down.join(',')}`);
  const grow = useGrow([...up, ...down].join(','));
  const top = Math.max(1, ...up, ...down);
  const half = (height - 2) / 2;
  const gap = 8;
  const bw = n ? Math.min(18, (w - gap * (n - 1)) / n) : 0;
  const step = n > 1 ? (w - bw) / (n - 1) : 0;
  return (
    <View>
      {/* Room for the tip is kept, so tapping a week never moves the chart. */}
      <View style={styles.mirrorTip}>{sel !== null ? <Tip text={tip(sel)} /> : null}</View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 ? (
          <>
            <View accessible accessibilityRole="image" accessibilityLabel={label}>
            <Svg width={w} height={height}>
              <Line x1={0} x2={w} y1={half + 1} y2={half + 1} stroke={colors.chartGrid} strokeWidth={1} />
              {up.map((v, i) => {
                const hu = v > 0 ? Math.max(3, (v / top) * (half - 2)) : 0;
                const hd = down[i]! > 0 ? Math.max(3, (down[i]! / top) * (half - 2)) : 0;
                const x = i * step;
                const dim = sel !== null && sel !== i ? 0.4 : 1;
                return (
                  <G key={i} opacity={dim}>
                    <AnimatedRect x={x} width={bw} rx={bw / 2.5} fill={colors.accent}
                      y={grow.interpolate({ inputRange: [0, 1], outputRange: [half, half - hu] })}
                      height={grow.interpolate({ inputRange: [0, 1], outputRange: [0, hu] })} />
                    <AnimatedRect x={x} width={bw} rx={bw / 2.5} fill={colors.chartDeep} y={half + 2}
                      height={grow.interpolate({ inputRange: [0, 1], outputRange: [0, hd] })} />
                  </G>
                );
              })}
            </Svg>
            </View>
            <View style={[StyleSheet.absoluteFill, styles.hitRow]}>
              {up.map((_, i) => <Pressable key={i} style={styles.flex} onPress={() => select(i)} accessibilityRole="button" accessibilityLabel={tip(i)} />)}
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.axisEnds}>
        {labels.map((l, i) => <Txt key={i} variant="caption" tone="textFaint">{l}</Txt>)}
      </View>
    </View>
  );
});

// ── One bar in parts (ref: "Reply rate") ─────────────────────────────────────────────────────────────────

export function SegmentBar({ parts, label }: { parts: ReadonlyArray<{ label: string; pct: number; color: string }>; label: string }) {
  const shown = parts.filter((p) => p.pct > 0);
  return (
    <View style={styles.segWrap} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={styles.segPcts}>
        {shown.map((p, i) => (
          <View key={i} style={{ flex: Math.max(p.pct, 8) }}>
            <Txt variant="caption" style={styles.num} numberOfLines={1}>{`${p.pct}%`}</Txt>
          </View>
        ))}
      </View>
      <View style={styles.segBar}>
        {shown.map((p, i) => <View key={i} style={[styles.seg, { flex: Math.max(p.pct, 8), backgroundColor: p.color }]} />)}
      </View>
      <Legend>{parts.map((p, i) => <LegendItem key={i} color={p.color} label={p.label} />)}</Legend>
    </View>
  );
}

// ── Dotted progress rows (ref: "Open roles") ───────────────────────────────────────────────────────────────

export function DotProgress({ value, total, dots = 16, tone = 'accent' }: { value: number; total: number; dots?: number; tone?: 'accent' | 'ink' }) {
  const on = total > 0 ? Math.round((Math.min(value, total) / total) * dots) : 0;
  return (
    <View style={styles.dotRow}>
      {Array.from({ length: dots }, (_, i) => (
        <View key={i} style={[styles.pdot, { backgroundColor: i < on ? (tone === 'accent' ? colors.accent : colors.text) : colors.chartEmpty }]} />
      ))}
    </View>
  );
}

export function ProgressRow({ name, tag, value, total, pctText, onPress, a11y }: {
  name: string; tag?: ReactNode; value: number; total: number; pctText: string; onPress?: () => void; a11y: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={a11y} style={({ pressed }) => [styles.prow, pressed && { opacity: 0.7 }]}>
      <View style={styles.prowName}>
        <Txt variant="smallStrong" numberOfLines={1}>{name}</Txt>
        {tag}
      </View>
      <Txt variant="caption" tone="textMuted" style={styles.prowPct}>{pctText}</Txt>
      <DotProgress value={value} total={total} dots={12} />
      <Txt variant="caption" style={[styles.num, styles.prowFrac]}>{`${value}/${total}`}</Txt>
      {onPress ? <Icon name="chevron-forward" size={16} tone="textFaint" /> : <View style={{ width: 16 }} />}
    </Pressable>
  );
}

// ── A line with a dot per point (ref: "Shortlisted") ─────────────────────────────────────────────────────────

export const DotLine = memo(function DotLine({ values, labels, invert = false, tip, label, height = 92 }: {
  values: readonly number[]; labels: readonly string[]; invert?: boolean; tip: (i: number) => string; label: string; height?: number;
}) {
  const [w, onLayout] = useWidth();
  const [sel, select] = useSelect(values.length ? values.length - 1 : null, values.length, values.join(','));
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const pad = 10;
  const pts = values.map((v, i) => [
    values.length <= 1 ? w / 2 : pad + (i / (values.length - 1)) * (w - pad * 2),
    pad + ((invert ? v - lo : hi - v) / span) * (height - pad * 2 - 18) + 18,
  ] as const);
  const gid = useMemo(() => `dl${Math.round(Math.random() * 1e6)}`, []);
  if (values.length < 2) return null;
  const d = smooth(pts);
  return (
    <View>
      <View onLayout={onLayout} style={{ height }}>
        {w > 0 ? (
          <>
            <View accessible accessibilityRole="image" accessibilityLabel={label}>
            <Svg width={w} height={height}>
              <Defs>
                <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.accent} stopOpacity={0.16} />
                  <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path d={`${d} L${pts.at(-1)![0]},${height} L${pts[0]![0]},${height} Z`} fill={`url(#${gid})`} />
              <Path d={d} stroke={colors.accentText} strokeWidth={2} fill="none" strokeLinecap="round" />
              {pts.map(([x, y], i) => (
                <Circle key={i} cx={x} cy={y} r={i === sel ? 5 : 3.5} fill={i === values.length - 1 || i === sel ? colors.text : colors.surface} stroke={colors.accentText} strokeWidth={i === values.length - 1 || i === sel ? 0 : 1.75} />
              ))}
            </Svg>
            </View>
            {sel !== null ? <View style={[styles.tipAt, { left: Math.max(0, Math.min(w - 110, pts[sel]![0] - 55)), top: Math.max(0, pts[sel]![1] - 34) }]} pointerEvents="none"><Tip text={tip(sel)} /></View> : null}
            <View style={[StyleSheet.absoluteFill, styles.hitRow]}>
              {values.map((_, i) => <Pressable key={i} style={styles.flex} onPress={() => select(i)} accessibilityRole="button" accessibilityLabel={tip(i)} />)}
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.axisEnds}>
        {labels.map((l, i) => <Txt key={i} variant="caption" tone={i === sel ? 'text' : 'textFaint'}>{l}</Txt>)}
      </View>
    </View>
  );
});

/** A tiny line for a headline card. */
export function MiniLine({ values, label }: { values: readonly number[]; label: string }) {
  const [w, onLayout] = useWidth();
  const H = 30;
  if (values.length < 2) return <View style={{ height: H }} />;
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => [3 + (i / (values.length - 1)) * (w - 6), 3 + (1 - (v - lo) / span) * (H - 6)] as const);
  return (
    <View onLayout={onLayout} style={{ height: H }} accessible accessibilityRole="image" accessibilityLabel={label}>
      {w > 0 ? (
        <Svg width={w} height={H}>
          <Path d={smooth(pts)} stroke={colors.accentText} strokeWidth={1.75} fill="none" strokeLinecap="round" />
          <Circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={3} fill={colors.text} />
        </Svg>
      ) : null}
    </View>
  );
}

/** Tiny bars for a headline card. */
export function MiniBars({ values, label }: { values: readonly number[]; label: string }) {
  const top = Math.max(1, ...values);
  return (
    <View style={styles.miniBars} accessible accessibilityRole="image" accessibilityLabel={label}>
      {values.map((v, i) => (
        <View key={i} style={[styles.miniBar, { height: Math.max(3, (v / top) * 28), backgroundColor: i === values.length - 1 ? colors.accent : colors.chartFill }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  card: { ...smoothBox(CARD), padding: space.md + 2, gap: space.sm, ...shadow.card },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  deltaDot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  kpi: { ...smoothBox(CARD), flexBasis: '47%', flexGrow: 1, padding: space.md, gap: 6, ...shadow.card },
  kpiValue: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 },
  kpiChart: { marginTop: 4, minHeight: 30, justifyContent: 'flex-end' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  tip: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primary },
  tipAt: { position: 'absolute', width: 120, alignItems: 'center' },
  avg: { position: 'absolute', right: 0 },
  hitRow: { flexDirection: 'row' },
  axis: { flexDirection: 'row', marginTop: 6 },
  axisEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  thLabel: { position: 'absolute', left: 0 },
  gaugeWrap: { alignItems: 'center', gap: space.sm },
  gaugeCenter: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  radar: { alignSelf: 'center' },
  radarLabel: { position: 'absolute', width: 88, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  mirrorTip: { alignItems: 'flex-start', minHeight: 24, marginBottom: 6 },
  segWrap: { gap: 6 },
  segPcts: { flexDirection: 'row', gap: 3 },
  segBar: { flexDirection: 'row', gap: 3, height: 10 },
  seg: { borderRadius: 5 },
  dotRow: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  pdot: { width: 5, height: 5, borderRadius: 2.5 },
  prow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  prowName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  prowPct: { width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] },
  prowFrac: { width: 38, textAlign: 'right' },
  miniBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 30 },
  miniBar: { flex: 1, borderRadius: 2 },
});
