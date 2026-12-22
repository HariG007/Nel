import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, shadow, space, type WalletWeek } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { selectFeedback } from '../lib/haptics';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { Logo } from './Logo';
import { CARD } from './walletGeometry';

/*
 * The Sprout Credits wallet (S48), drawn like a real bank card: a Magic Green face with a security rosette and an
 * embossed leaf (scripts/build-wallet.py), a gold seed chip, the balance large, the holder's nickname and the
 * month they joined in small caps. It lifts in on a spring, the balance counts up, a band of light sweeps it once,
 * and it tilts toward your finger. A balance below zero shows the muted face. Lite mode and Reduce Motion: still.
 */

const IMG = {
  face: require('../../assets/wallet/card.jpg'),
  muted: require('../../assets/wallet/card-muted.jpg'),
  chip: require('../../assets/wallet/chip.png'),
  sheen: require('../../assets/wallet/sheen.png'),
};

const ASPECT = CARD.width / CARD.height;
const OUT = Easing.bezier(0.23, 1, 0.32, 1);
const MINUS = '−';

export function formatCredits(n: number): string {
  const abs = Math.abs(Math.round(n));
  const s = abs >= 1000 ? `${Math.floor(abs / 1000)},${String(abs % 1000).padStart(3, '0')}` : String(abs);
  return n < 0 ? `${MINUS}${s}` : s;
}

export function CreditCard({ balance, holder, since, negative, label, unit, sinceLabel, pausedLabel, accessibilityLabel }: {
  /** Null while loading: the card shows with a soft placeholder where the number goes. */
  balance: number | null;
  holder: string;
  /** "12/26": the month they joined. */
  since: string;
  negative: boolean;
  label: string;
  unit: string;
  sinceLabel: string;
  pausedLabel: string;
  accessibilityLabel: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const [w, setW] = useState(0);
  const h = w / ASPECT;
  const k = w / CARD.width;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const sweep = useRef(new Animated.Value(still ? 1 : 0)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (still) return;
    const a = Animated.parallel([
      Animated.spring(enter, { toValue: 1, tension: 70, friction: 11, useNativeDriver: true }),
      Animated.sequence([Animated.delay(380), Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.bezier(0.45, 0, 0.2, 1), useNativeDriver: true })]),
    ]);
    a.start();
    return () => a.stop();
  }, [still, enter, sweep]);

  const toward = (x: number, y: number) => {
    if (!w) return;
    tx.setValue(Math.max(-1, Math.min(1, (x / w) * 2 - 1)));
    ty.setValue(Math.max(-1, Math.min(1, (y / h) * 2 - 1)));
  };
  const release = () => {
    Animated.parallel([
      Animated.spring(tx, { toValue: 0, tension: 110, friction: 9, useNativeDriver: true }),
      Animated.spring(ty, { toValue: 0, tension: 110, friction: 9, useNativeDriver: true }),
    ]).start();
  };

  const sheenW = w * 2;
  const sheenX = Animated.add(
    sweep.interpolate({ inputRange: [0, 1], outputRange: [-sheenW, w * 0.15] }),
    tx.interpolate({ inputRange: [-1, 1], outputRange: [-w * 0.35, w * 0.35] }),
  );
  const pad = 20 * k;

  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={styles.slot}>
      {w > 0 ? (
        <Animated.View
          style={[styles.lift, {
            width: w, height: h,
            opacity: enter.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [
              { perspective: 900 },
              { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) },
              { rotateX: Animated.add(enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }), ty.interpolate({ inputRange: [-1, 1], outputRange: [6, -6] })).interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
              { rotateY: tx.interpolate({ inputRange: [-1, 1], outputRange: ['-7deg', '7deg'] }) },
            ],
          }]}
          onStartShouldSetResponder={() => !still}
          onResponderGrant={(e) => toward(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          onResponderMove={(e) => toward(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          onResponderRelease={release}
          onResponderTerminate={release}
          onResponderTerminationRequest={() => true}
          accessible
          accessibilityRole="summary"
          accessibilityLabel={accessibilityLabel}
          testID="credit-card"
        >
          <View style={[styles.face, { width: w, height: h, borderRadius: 18 * k }]}>
            <Image source={negative ? IMG.muted : IMG.face} style={{ position: 'absolute', width: w, height: h }} resizeMode="cover" />
            {!still ? <Animated.Image source={IMG.sheen} style={{ position: 'absolute', top: 0, left: 0, width: sheenW, height: h, transform: [{ translateX: sheenX }] }} /> : null}
            <View style={[StyleSheet.absoluteFill, { padding: pad }]}>
              <View style={styles.top}>
                <Txt variant="caption" tone="cardInkMuted" fixed style={styles.caps} numberOfLines={1}>{label}</Txt>
                <Logo height={22 * k} variant="wordmark" mono={negative ? colors.cardInkMuted : colors.cardInk} />
              </View>
              <Image source={IMG.chip} style={{ width: CARD.chipWidth * k, height: CARD.chipHeight * k, marginTop: 10 * k }} />
              <View style={styles.balance}>
                {balance === null ? (
                  <View style={[styles.placeholder, { width: 120 * k, height: 34 * k, borderRadius: 8 * k }]} />
                ) : (
                  <>
                    <Roll value={balance} run={!still} size={Math.round(40 * k)} />
                    <Txt variant="unit" tone="cardInkMuted" fixed style={{ marginBottom: 6 * k }}>{unit}</Txt>
                  </>
                )}
                {negative ? (
                  <View style={styles.paused}>
                    <Txt variant="caption" tone="cardInk" fixed>{pausedLabel}</Txt>
                  </View>
                ) : null}
              </View>
              <View style={styles.bottom}>
                <Txt variant="smallStrong" tone="cardInk" fixed numberOfLines={1} style={[styles.caps, styles.flex]}>{holder.toUpperCase()}</Txt>
                <View style={styles.since}>
                  <Txt variant="caption" tone="cardInkMuted" fixed style={styles.capsSmall} numberOfLines={1}>{sinceLabel}</Txt>
                  <Txt variant="smallStrong" tone="cardInk" fixed style={styles.caps}>{since}</Txt>
                </View>
              </View>
            </View>
          </View>
        </Animated.View>
      ) : (
        <View style={{ aspectRatio: ASPECT }} />
      )}
    </View>
  );
}

/** The balance counts up to its value (only whole-number changes re-render). */
function Roll({ value, run, size }: { value: number; run: boolean; size: number }) {
  const [shown, setShown] = useState(run ? 0 : value);
  const v = useRef(new Animated.Value(0)).current;
  const from = useRef(run ? 0 : value);
  useEffect(() => {
    if (!run) { setShown(value); return; }
    const start = from.current;
    from.current = value;
    if (start === value) { setShown(value); return; }
    v.setValue(0);
    let last = start;
    const id = v.addListener(({ value: p }) => {
      const n = Math.round(start + (value - start) * p);
      if (n !== last) { last = n; setShown(n); }
    });
    Animated.timing(v, { toValue: 1, duration: Math.min(900, 380 + Math.abs(value - start) * 4), delay: start === 0 ? 260 : 0, easing: OUT, useNativeDriver: false }).start(() => setShown(value));
    return () => { v.removeListener(id); v.stopAnimation(); };
  }, [value, run, v]);
  return (
    <Txt variant="hero" tone="cardInk" fixed style={{ fontSize: size, lineHeight: Math.round(size * 1.12), letterSpacing: -1 }}>{formatCredits(shown)}</Txt>
  );
}

/**
 * The pocket the card sits in: credits in and out this month, two even halves joined under the card's lower edge.
 */
export function CardPocket({ inLabel, inValue, outLabel, outValue, caption }: { inLabel: string; inValue: string; outLabel: string; outValue: string; caption: string }) {
  return (
    <View style={styles.pocket}>
      <View style={styles.half2} accessible accessibilityLabel={`${caption}, ${inLabel} ${inValue}`}>
        <View style={styles.pocketHead}>
          <View style={[styles.legend, styles.legendIn]} />
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{inLabel}</Txt>
        </View>
        <Txt variant="h3" tone="accentText" numberOfLines={1}>{inValue}</Txt>
      </View>
      <View style={styles.divider} />
      <View style={styles.half2} accessible accessibilityLabel={`${caption}, ${outLabel} ${outValue}`}>
        <View style={styles.pocketHead}>
          <View style={[styles.legend, styles.legendOut]} />
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{outLabel}</Txt>
        </View>
        <Txt variant="h3" numberOfLines={1}>{outValue}</Txt>
      </View>
    </View>
  );
}

/**
 * The last 8 weeks: credits in rise above the line (green), credits out hang below it (black). Tap a week to read
 * it; the chosen week stays strong and the rest soften. Bars grow from the line once, one after another.
 */
export const WeekBars = memo(function WeekBars({ weeks, labels, selected, onSelect, weekA11y }: {
  weeks: readonly WalletWeek[];
  /** Per week: the day the week starts, and its month when it differs from the week before (or for the first). */
  labels: ReadonlyArray<{ day: string; month: string | null }>;
  selected: number;
  onSelect: (i: number) => void;
  weekA11y: (i: number) => string;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const grow = useRef(weeks.map(() => new Animated.Value(still ? 1 : 0))).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.stagger(55, grow.map((g) => Animated.timing(g, { toValue: 1, duration: 520, easing: OUT, useNativeDriver: true })));
    a.start();
    return () => a.stop();
  }, [still, grow]);
  const max = Math.max(1, ...weeks.map((wk) => Math.max(wk.earned, wk.spent)));
  const HALF = 46;
  return (
    <View style={styles.chart}>
      <View style={[styles.bars, { height: HALF * 2 + 1 }]}>
        <View style={[styles.axis, { top: HALF }]} />
        {weeks.map((wk, i) => {
          const up = wk.earned > 0 ? Math.max(3, (wk.earned / max) * (HALF - 2)) : 0;
          const down = wk.spent > 0 ? Math.max(3, (wk.spent / max) * (HALF - 2)) : 0;
          const on = i === selected;
          return (
            <Pressable
              key={wk.start}
              style={[styles.col, on && styles.colOn]}
              onPress={() => { if (!on) { selectFeedback(lite); onSelect(i); } }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={weekA11y(i)}
              hitSlop={{ top: 6, bottom: 30 }}
            >
              <View style={[styles.half, { height: HALF, justifyContent: 'flex-end' }]}>
                {up ? <Animated.View style={[styles.bar, styles.barIn, { height: up, opacity: on ? 1 : 0.38, transformOrigin: 'bottom', transform: [{ scaleY: grow[i] ?? 1 }] }]} /> : <View style={styles.tick} />}
              </View>
              <View style={{ height: 1 }} />
              <View style={[styles.half, { height: HALF }]}>
                {down ? <Animated.View style={[styles.bar, styles.barOut, { height: down, opacity: on ? 1 : 0.3, transformOrigin: 'top', transform: [{ scaleY: grow[i] ?? 1 }] }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.labels} pointerEvents="none">
        {labels.map((l, i) => (
          <View key={i} style={styles.label}>
            <Txt variant="caption" tone={i === selected ? 'text' : 'textFaint'} align="center" numberOfLines={1} fixed>{l.day}</Txt>
            <Txt variant="caption" tone="textFaint" align="center" numberOfLines={1} fixed>{l.month ?? ' '}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
});

export interface ActivityLine { key: string; icon: IconName; title: string; amount: string; tone: 'accentText' | 'text' | 'danger'; soft: boolean }

/**
 * One day of history: a quiet settings-style card with the day printed small at its top, then the entries
 * (icon, what it was, the amount) with hairlines between them. Days sit close together.
 */
export const ActivityCard = memo(function ActivityCard({ day, lines }: { day: string; lines: readonly ActivityLine[] }) {
  return (
    <View style={styles.dayCard}>
      <Txt variant="caption" tone="textMuted" accessibilityRole="header" style={styles.dayLabel}>{day}</Txt>
      {lines.map((l, i) => (
        <View key={l.key} style={styles.lineRow} accessible accessibilityLabel={`${l.title}, ${l.amount}`}>
          <View style={[styles.lineIcon, l.soft ? styles.lineIconIn : styles.lineIconOut]}>
            <Icon name={l.icon} size={16} tone={l.soft ? 'accentText' : 'text'} />
          </View>
          <View style={[styles.lineBody, i > 0 && styles.lineRule]}>
            <Txt variant="body" numberOfLines={2} style={styles.flex}>{l.title}</Txt>
            <Txt variant="bodyStrong" tone={l.tone}>{l.amount}</Txt>
          </View>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  slot: { alignSelf: 'stretch', zIndex: 1 },
  lift: { borderRadius: 18, ...shadow.cardLift },
  face: { overflow: 'hidden', borderCurve: 'continuous' },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  caps: { letterSpacing: 1.4 },
  capsSmall: { letterSpacing: 1.1, fontSize: 8, lineHeight: 10 },
  balance: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 6, flexWrap: 'wrap' },
  placeholder: { backgroundColor: colors.cardPlaceholder, marginBottom: 6 },
  paused: { marginLeft: 'auto', marginBottom: 8, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.cardPlaceholder },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: 4 },
  since: { alignItems: 'flex-end' },
  flex: { flex: 1 },
  chart: { gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  axis: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  col: { flex: 1, alignItems: 'center', borderRadius: 10 },
  colOn: { backgroundColor: colors.surfaceMuted },
  half: { alignSelf: 'stretch', alignItems: 'center' },
  bar: { width: '62%', maxWidth: 22, borderRadius: 5 },
  barIn: { backgroundColor: colors.accent },
  barOut: { backgroundColor: colors.walletSpent },
  tick: { width: '62%', maxWidth: 22, height: 2, borderRadius: 1, backgroundColor: colors.border },
  labels: { flexDirection: 'row', gap: 8 },
  label: { flex: 1, alignItems: 'center' },
  pocket: {
    flexDirection: 'row', alignItems: 'stretch', marginTop: -30, paddingTop: 30 + 14, paddingBottom: 14, paddingHorizontal: 18,
    backgroundColor: colors.surface, borderRadius: 22, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  half2: { flex: 1, gap: 2, alignItems: 'center' },
  pocketHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong, marginVertical: 2 },
  legend: { width: 8, height: 8, borderRadius: 4 },
  legendIn: { backgroundColor: colors.accent },
  legendOut: { backgroundColor: colors.walletSpent },
  dayCard: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2, overflow: 'hidden' },
  dayLabel: { paddingBottom: 2, letterSpacing: 0.2 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lineIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  lineIconIn: { backgroundColor: colors.accentSoft },
  lineIconOut: { backgroundColor: colors.surfaceMuted },
  lineBody: { flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  lineRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
