import { Children, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Linking, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type Source } from '@nel/shared';
import { useT } from '../lib/i18n';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const CARD: SmoothSpec = { radius: radius.md, fill: colors.surface };

/**
 * Plant insights (PRD 4.5, S58): four compact cards on the plant page, each with one line to act on today.
 * A tap opens that topic's sheet. A topic without data has no card (the caller leaves it out).
 */
export function InsightGrid({ children }: { children: ReactNode }) {
  // Rows of two that share the taller card's height, so titles and lines line up across each row.
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={styles.grid}>
      {rows.map((r, i) => (
        <View key={i} style={styles.gridRow}>
          {r.map((c, j) => <View key={j} style={styles.cell}>{c}</View>)}
          {r.length === 1 ? <View style={styles.cell} /> : null}
        </View>
      ))}
    </View>
  );
}

export function InsightCard({ icon, title, line, onPress, a11yLabel, nudge }: {
  icon: IconName; title: string; line: string; onPress: () => void; a11yLabel: string; nudge?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable
      onPress={() => { tapFeedback('light', lite); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed && !lite ? 0.98 : 1 }] }]}
    >
      <SmoothFill {...CARD} />
      <View style={styles.head}>
        <View style={styles.iconWrap}><Icon name={icon} size={18} tone="accentText" /></View>
        {nudge ? <View style={styles.nudge} /> : null}
      </View>
      <Txt variant="smallStrong" numberOfLines={2}>{title}</Txt>
      <Txt variant="small" tone="textMuted" numberOfLines={1}>{line}</Txt>
    </Pressable>
  );
}

/** Four placeholder cards while insights load. */
export function InsightSkeleton() {
  const t = useT();
  return (
    <View style={styles.skelGrid} accessibilityRole="progressbar" accessibilityLabel={t('state.loading')}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.card, styles.skeleton, styles.skelCard]}>
          <SmoothFill {...CARD} />
          <View style={styles.skelDot} />
          <View style={styles.skelLine} />
          <View style={[styles.skelLine, styles.skelLong]} />
        </View>
      ))}
    </View>
  );
}

/**
 * A small line for up to four weekly values (the market price trend). Weeks without a report are skipped.
 * Drawn with plain views so it needs no chart library; Lite mode shows the numbers instead (the caller).
 */
export function TrendLine({ values, height = 72, label }: { values: Array<number | null>; height?: number; label: string }) {
  const [w, setW] = useState(0);
  const nums = values.filter((v): v is number => v !== null);
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const pad = 8;
  const span = hi - lo || 1;
  const pts = values.map((v, i) => (v === null ? null : {
    x: values.length > 1 ? pad + (i * (w - pad * 2)) / (values.length - 1) : w / 2,
    y: hi === lo ? height / 2 : pad + ((hi - v) * (height - pad * 2)) / span,
  }));
  const present = pts.filter((p): p is { x: number; y: number } => p !== null);
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={[styles.base, { top: height - pad }]} />
      {w > 0
        ? present.slice(1).map((b, i) => {
            const a = present[i];
            if (!a) return null;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.sqrt(dx * dx + dy * dy);
            return (
              <View
                key={`s${i}`}
                style={[styles.segment, { width: len, left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - 1, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }]}
              />
            );
          })
        : null}
      {w > 0
        ? present.map((p, i) => <View key={`d${i}`} style={[styles.dot, i === present.length - 1 && styles.dotNow, { left: p.x - 4, top: p.y - 4 }]} />)
        : null}
    </View>
  );
}

const BAR_MAX = 132;
const BAR_MIN = 6;

/**
 * Weekly prices as bars (market price, founder's pick): the value above each bar, the week under it, the newest in
 * Magic Green and the rest soft green. Bars start at zero so a small rise looks small. A week with no report keeps
 * its place with a dashed stub. The bars rise once, one after another, on the native driver; Lite mode and
 * Reduce Motion draw them in place.
 */
export function PriceBars({ values, labels, format, empty, label }: {
  values: ReadonlyArray<number | null>;
  labels: readonly string[];
  format: (v: number) => string;
  empty: string;
  label: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const hi = Math.max(0, ...values.filter((v): v is number => v !== null && Number.isFinite(v)));
  const grow = useMemo(() => values.map(() => new Animated.Value(lite ? 1 : 0)), [values, lite]);
  useEffect(() => {
    if (lite) return;
    let live = true;
    let run: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduced) => {
      if (!live) return;
      if (reduced) { grow.forEach((g) => g.setValue(1)); return; }
      run = Animated.stagger(70, grow.map((g) => Animated.timing(g, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true })));
      run.start();
    });
    return () => { live = false; run?.stop(); };
  }, [grow, lite]);
  const last = values.length - 1;
  return (
    <View style={styles.bars} accessible accessibilityRole="image" accessibilityLabel={label}>
      {values.map((v, i) => {
        const has = v !== null && Number.isFinite(v) && hi > 0;
        const h = has ? Math.max(BAR_MIN, Math.round(((v as number) / hi) * BAR_MAX)) : BAR_MIN;
        const g = grow[i];
        const now = i === last;
        const rise = g ? {
          opacity: g.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          transform: [{ translateY: g.interpolate({ inputRange: [0, 1], outputRange: [h / 2, 0] }) }, { scaleY: g.interpolate({ inputRange: [0, 1], outputRange: [0.001, 1] }) }],
        } : null;
        return (
          <View key={i} style={styles.barCol}>
            <Txt variant={now ? 'bodyStrong' : 'small'} tone={has ? (now ? 'text' : 'textMuted') : 'textFaint'} numberOfLines={1}>{has ? format(v as number) : empty}</Txt>
            <View style={[styles.barTrack, { height: BAR_MAX }]}>
              {has ? (
                <Animated.View style={[styles.bar, { height: h, backgroundColor: now ? colors.accent : colors.accentSoft }, rise]} />
              ) : (
                <View style={[styles.bar, styles.barEmpty, { height: BAR_MIN }]} />
              )}
            </View>
            <Txt variant="caption" tone={now ? 'text' : 'textFaint'} numberOfLines={1} align="center">{labels[i] ?? ''}</Txt>
          </View>
        );
      })}
    </View>
  );
}

/** The foot of every insight sheet: as-of date, the source with its link, and the Draft and sample notes. */
export function SourceFooter({ sources, asOf, draft, sample, notes, saved, inCard }: {
  sources: Source[]; asOf: string; draft?: boolean; sample?: string; notes?: readonly string[]; saved?: string | null; inCard?: boolean;
}) {
  const t = useT();
  // The small print on one line: our own notes, then expert review and sample data ("Sample data · Expert review pending").
  const small = [...(notes ?? []), ...(draft ? [t('ins.draftShort')] : []), ...(sample ? [sample] : [])].join(' · ');
  return (
    <View style={inCard ? styles.footerInCard : styles.footer}>
      {saved ? (
        <View style={styles.savedRow}>
          <Icon name="cloud-offline-outline" size={16} tone="warningText" />
          <Txt variant="small" tone="warningText" style={styles.flex}>{saved}</Txt>
        </View>
      ) : null}
      <Txt variant="small" tone="textMuted">{asOf}</Txt>
      {sources.map((s) =>
        s.url ? (
          <Pressable key={s.name} onPress={() => { Linking.openURL(s.url ?? '').catch(() => undefined); }} accessibilityRole="link" accessibilityLabel={`${t('ins.source')}: ${s.name}`} hitSlop={6}>
            <Txt variant="small" tone="accentText">{`${t('ins.source')}: ${s.name}`}</Txt>
          </Pressable>
        ) : (
          <Txt key={s.name} variant="small" tone="textMuted">{`${t('ins.source')}: ${s.name}`}</Txt>
        ),
      )}
      {small ? <Txt variant="small" tone="textFaint">{small}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  barCol: { flex: 1, alignItems: 'center', gap: space.xs },
  barTrack: { justifyContent: 'flex-end', alignItems: 'center', alignSelf: 'stretch' },
  bar: { width: 44, borderRadius: 12 },
  barEmpty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.surface, borderRadius: 3 },
  flex: { flex: 1 },
  grid: { gap: space.xs },
  skelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: { ...smoothBox(CARD), flex: 1, gap: 2, padding: 14 },
  gridRow: { flexDirection: 'row', gap: space.xs, alignItems: 'stretch' },
  cell: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 },
  iconWrap: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  nudge: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 4 },
  skelCard: { flexBasis: '48%', flexGrow: 1, flexShrink: 0 },
  skelDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceMuted, marginBottom: 4 },
  skeleton: { minHeight: 96, gap: 6 },
  skelLine: { height: 12, width: '55%', borderRadius: 6, backgroundColor: colors.surfaceMuted },
  skelLong: { width: '85%', height: 16 },
  base: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  segment: { position: 'absolute', height: 2, borderRadius: 1, backgroundColor: colors.accentText },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.accentText },
  dotNow: { backgroundColor: colors.accentText },
  footer: { gap: 4, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  footerInCard: { gap: 4 }, // a card already sets it apart: no rule above
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.warningSoft, borderRadius: radius.sm, padding: space.xs },
});
