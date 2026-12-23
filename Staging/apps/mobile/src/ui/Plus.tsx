import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

/*
 * Sprout+ (S56; founder, 24 Dec 2026). After a pricing reference (one calm card per plan, a soft light rising from its
 * foot, a short checklist) and Strava's subscribe page (one headline price per month, what is billed under it, a
 * Today / later timeline of the trial, a plain Free and paid comparison). Built from small parts so each says one
 * thing: the intro with its four benefits, the billing switch, the plan card, the timeline and the trust line.
 */

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const TILE: SmoothSpec = { radius: 17, fill: colors.surface };

/** The page's opening: a small tag, the headline, one line, and four benefits as icons with a word or two each. */
export const PlusIntro = memo(function PlusIntro({ tag, title, body, features }: {
  tag?: string;
  title: string;
  body: string;
  features: ReadonlyArray<{ icon: IconName; label: string }>;
}) {
  const still = useStill();
  const rise = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return undefined;
    const a = Animated.timing(rise, { toValue: 1, duration: 420, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [still, rise]);
  return (
    <Animated.View style={[styles.intro, { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      <View accessible accessibilityRole="header" accessibilityLabel={[tag, title, body].filter(Boolean).join('. ')} style={styles.introWords}>
        {tag ? (
          <View style={styles.tag}>
            <Icon name="sparkles" size={14} tone="accentText" />
            <Txt variant="smallStrong" tone="accentText">{tag}</Txt>
          </View>
        ) : null}
        <Txt variant="h1" align="center">{title}</Txt>
        <Txt tone="textMuted" align="center">{body}</Txt>
      </View>
      <View style={styles.features}>
        {features.map((f) => (
          <View key={f.label} style={styles.feature} accessible accessibilityLabel={f.label}>
            <View style={styles.tile}>
              <SmoothFill {...TILE} />
              <Icon name={f.icon} size={24} tone="accentText" />
            </View>
            <Txt variant="caption" tone="textMuted" align="center" numberOfLines={2}>{f.label}</Txt>
          </View>
        ))}
      </View>
    </Animated.View>
  );
});

/**
 * Monthly or yearly: a two-way switch read as a pair of radio buttons; a white pill glides under the chosen one on
 * the native thread (it jumps in Lite mode or with Reduce Motion). The yearly saving rides along as a small tag.
 */
export function BillingSwitch<K extends string>({ label, options, value, onChange }: {
  label: string;
  options: ReadonlyArray<{ key: K; label: string; tag?: string }>;
  value: K;
  onChange: (k: K) => void;
}) {
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const seg = w > 0 ? (w - SW_PAD * 2) / options.length : 0;
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  useEffect(() => {
    if (seg <= 0) return undefined;
    const to = index * seg;
    if (still || !placed.current) { x.setValue(to); placed.current = true; return undefined; }
    const a = Animated.spring(x, { toValue: to, damping: 22, stiffness: 260, mass: 1, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [index, seg, still, x]);
  return (
    <View style={styles.switch} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {seg > 0 ? <Animated.View style={[styles.thumb, { width: seg, transform: [{ translateX: x }] }]} /> : null}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => { if (!on) { selectFeedback(lite); onChange(o.key); } }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={o.tag ? `${o.label}, ${o.tag}` : o.label}
            hitSlop={4}
            style={styles.option}
            testID={`billing-${o.key}`}
          >
            <Txt variant="bodyStrong" tone={on ? 'text' : 'textMuted'} numberOfLines={1}>{o.label}</Txt>
            {o.tag ? <View style={styles.save}><Txt variant="caption" tone="accentText" numberOfLines={1}>{o.tag}</Txt></View> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const SW_PAD = 4;

/**
 * One plan, as a calm card: Sprout+'s sprout, the plan's name and one line, the price per month large with what is
 * billed under it, then the checklist. A quiet last line is a promise, not a feature (points are never sold). A soft
 * green light rises from the card's foot. The price block is a live region, so a switch of plan is read out.
 */
export const PlusPlanCard = memo(function PlusPlanCard({ mark, name, body, price, per, billed, items, testID = 'plus-plan' }: {
  mark: ImageSourcePropType;
  name: string;
  body?: string;
  /** The headline price ("₹33"), its unit ("/ month") and what is charged ("₹399 billed once a year"); all or none. */
  price?: string;
  per?: string;
  billed?: string;
  items: ReadonlyArray<{ text: string; quiet?: boolean }>;
  testID?: string;
}) {
  return (
    <View style={styles.card} testID={testID}>
      <SmoothFill {...CARD} />
      <View style={styles.glow} pointerEvents="none">
        <LinearGradient colors={[colors.plusGlowClear, colors.plusGlow]} locations={[0, 1]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      </View>
      <View style={styles.markTile}>
        <Image source={mark} style={styles.mark} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <Txt variant="h2" align="center">{name}</Txt>
      {body ? <Txt variant="small" tone="textMuted" align="center" style={styles.cardBody}>{body}</Txt> : null}
      {price ? (
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={[price, per, billed].filter(Boolean).join(' ')} style={styles.priceBlock} testID="plus-price">
          <View style={styles.priceRow}>
            <Txt variant="price">{price}</Txt>
            {per ? <Txt variant="unit" tone="textMuted">{per}</Txt> : null}
          </View>
          {billed ? <Txt variant="small" tone="textMuted" align="center">{billed}</Txt> : null}
        </View>
      ) : null}
      <View style={styles.rule} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LinearGradient colors={[colors.plusGlowClear, colors.borderStrong]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.ruleLine} />
        <View style={styles.diamond} />
        <LinearGradient colors={[colors.borderStrong, colors.plusGlowClear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.ruleLine} />
      </View>
      <View style={styles.items}>
        {items.map((it) => (
          <View key={it.text} style={styles.item}>
            <View style={[styles.check, it.quiet && styles.checkQuiet]}>
              <Icon name={it.quiet ? 'shield-checkmark' : 'checkmark'} size={12} tone={it.quiet ? 'textMuted' : 'textOnPrimary'} />
            </View>
            <Txt variant={it.quiet ? 'small' : 'bodyStrong'} tone={it.quiet ? 'textMuted' : 'text'} style={styles.flex}>{it.text}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
});

/** What happens when, before any button (PRD 22.8): Today, then the day money is taken, then how to cancel. */
export const PlusTimeline = memo(function PlusTimeline({ label, steps, foot }: {
  label: string;
  steps: ReadonlyArray<{ icon: IconName; title: string; body: string }>;
  foot: string;
}) {
  return (
    <View style={styles.timeline} accessibilityLabel={label} testID="plus-timeline">
      {steps.map((s, i) => (
        <View key={s.title} style={styles.step} accessible accessibilityLabel={`${s.title}. ${s.body}`}>
          <View style={styles.stepRail}>
            <View style={styles.stepDot}><Icon name={s.icon} size={14} tone="accentText" /></View>
            {i < steps.length - 1 ? <View style={styles.stepLine} /> : null}
          </View>
          <View style={[styles.flex, i < steps.length - 1 && styles.stepGap]}>
            <Txt variant="bodyStrong">{s.title}</Txt>
            <Txt variant="small" tone="textMuted">{s.body}</Txt>
          </View>
        </View>
      ))}
      <Txt variant="small" tone="textMuted" style={styles.timelineFoot}>{foot}</Txt>
    </View>
  );
});

/** A quiet line of reassurance under the buttons: who takes the money, and what we never keep. */
export const TrustRow = memo(function TrustRow({ items }: { items: ReadonlyArray<{ icon: IconName; label: string }> }) {
  return (
    <View style={styles.trust}>
      {items.map((it) => (
        <View key={it.label} style={styles.trustItem}>
          <Icon name={it.icon} size={14} tone="accentText" />
          <Txt variant="caption" tone="textMuted">{it.label}</Txt>
        </View>
      ))}
    </View>
  );
});

/** Free and Sprout+ side by side, a row per benefit; the last row (points and rank) reads the same for both. */
export const PlusCompare = memo(function PlusCompare({ head, rows }: {
  head: { free: string; plus: string };
  rows: ReadonlyArray<{ label: string; free: string; plus: string; same?: boolean }>;
}) {
  return (
    <View style={styles.compare} testID="plus-compare">
      <View style={styles.cRow}>
        <View style={styles.cLabel} />
        <Txt variant="smallStrong" tone="textMuted" style={styles.cCell}>{head.free}</Txt>
        <Txt variant="smallStrong" tone="accentText" style={styles.cCell}>{head.plus}</Txt>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={[styles.cRow, styles.cLine]} accessible accessibilityLabel={`${r.label}. ${head.free}: ${r.free}. ${head.plus}: ${r.plus}`}>
          <Txt variant="smallStrong" style={styles.cLabel}>{r.label}</Txt>
          <Txt variant="small" tone="textMuted" style={styles.cCell}>{r.free}</Txt>
          <Txt variant="small" tone={r.same ? 'textMuted' : 'accentText'} style={styles.cCell}>{r.plus}</Txt>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { gap: space.lg },
  introWords: { alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm },
  tag: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 11, borderRadius: radius.pill, marginBottom: 4,
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  features: { flexDirection: 'row', justifyContent: 'space-between' },
  feature: { flex: 1, alignItems: 'center', gap: space.xs, paddingHorizontal: 2 },
  tile: { ...smoothBox(TILE), width: 52, height: 52, alignItems: 'center', justifyContent: 'center', ...shadow.card },
  switch: { flexDirection: 'row', height: 48, padding: SW_PAD, borderRadius: radius.pill, backgroundColor: colors.plusSwitch, marginHorizontal: space.lg },
  thumb: { position: 'absolute', top: SW_PAD, bottom: SW_PAD, left: SW_PAD, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.card },
  option: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  save: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 7, backgroundColor: colors.accentSoft },
  card: { ...smoothBox(CARD), overflow: 'hidden', paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.lg - 2, ...shadow.card },
  glow: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '58%' },
  markTile: { alignSelf: 'center', width: 64, height: 64, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', marginBottom: space.sm },
  mark: { width: 44, height: 60, marginBottom: -4 },
  cardBody: { marginTop: 4, paddingHorizontal: space.sm },
  priceBlock: { marginTop: space.md, alignItems: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.md, marginBottom: space.sm },
  ruleLine: { flex: 1, height: 1 },
  diamond: { width: 7, height: 7, borderRadius: 1.5, backgroundColor: colors.accent, transform: [{ rotate: '45deg' }] },
  items: { gap: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  check: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  checkQuiet: { backgroundColor: colors.surfaceMuted },
  timeline: { paddingHorizontal: space.xxs },
  step: { flexDirection: 'row', gap: space.sm },
  stepRail: { alignItems: 'center', width: 26 },
  stepDot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.accent, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepLine: { flex: 1, width: 1.5, backgroundColor: colors.borderStrong, marginVertical: 3 },
  stepGap: { paddingBottom: space.md },
  timelineFoot: { marginTop: space.sm },
  trust: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.md, rowGap: 6 },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  compare: { paddingTop: space.xs },
  cRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  cLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cLabel: { flex: 1.1 },
  cCell: { flex: 1 },
});
