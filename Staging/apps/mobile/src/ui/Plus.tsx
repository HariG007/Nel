import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { useStill } from './Motion';
import { Icon } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** Plan choices and the nudge card, with smooth corners. */
const PLAN: SmoothSpec = { radius: radius.md, fill: colors.surface, stroke: colors.border, strokeWidth: 1.5 };
const PLAN_ON: SmoothSpec = { ...PLAN, stroke: colors.accent };
const NUDGE: SmoothSpec = { radius: radius.lg, fill: colors.surface };

/*
 * Sprout+ (S56): a calm premium hero, deep green with a soft gold glow and one sweep of light, and the two plans as
 * cards to choose between. No timers, no pressure: the words do the work.
 */

const IMG = {
  sheen: require('../../assets/wallet/sheen.png'),
};

export function PlusHero({ title, body, badge }: { title: string; body: string; badge?: string }) {
  const still = useStill();
  const sweep = useRef(new Animated.Value(still ? 1 : 0)).current;
  const rise = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.parallel([
      Animated.spring(rise, { toValue: 1, tension: 80, friction: 12, useNativeDriver: true }),
      Animated.sequence([Animated.delay(450), Animated.timing(sweep, { toValue: 1, duration: 1300, easing: Easing.bezier(0.45, 0, 0.2, 1), useNativeDriver: true })]),
    ]);
    a.start();
    return () => a.stop();
  }, [still, sweep, rise]);
  return (
    <Animated.View
      style={[styles.heroLift, {
        opacity: rise,
        transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
      }]}
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${title}. ${body}${badge ? `. ${badge}` : ''}`}
    >
      <View style={styles.hero}>
        <LinearGradient colors={[colors.plusMid, colors.plusDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={[colors.plusGold, colors.plusGoldClear]} start={{ x: 1, y: 0 }} end={{ x: 0.35, y: 0.75 }} style={StyleSheet.absoluteFill} />
        {!still ? (
          <Animated.Image
            source={IMG.sheen}
            style={[styles.sheen, { opacity: 0.55, transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-720, 260] }) }] }]}
          />
        ) : null}
        <View style={styles.heroBody}>
          <View style={styles.heroTop}>
            <View style={styles.mark}><Icon name="sparkles" size={18} tone="gold" /></View>
            {badge ? <View style={styles.badge}><Txt variant="smallStrong" tone="goldSoft">{badge}</Txt></View> : null}
          </View>
          <Txt variant="h1" tone="plusInk">{title}</Txt>
          <Txt tone="plusInkMuted">{body}</Txt>
        </View>
      </View>
    </Animated.View>
  );
}

/** One plan to choose: the name, the price, a quiet note under it, and a saving tag where there is one. */
export function PlanCard({ name, price, note, tag, selected, onPress }: { name: string; price: string; note?: string; tag?: string; selected: boolean; onPress: () => void }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable
      onPress={() => { if (!selected) { selectFeedback(lite); onPress(); } }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={[name, price, note, tag].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.plan, selected ? styles.planOn : null, pressed && styles.pressed]}
    >
      <SmoothFill {...(selected ? PLAN_ON : PLAN)} />
      <View style={styles.planHead}>
        <Txt variant="smallStrong" tone={selected ? 'text' : 'textMuted'} style={styles.flex}>{name}</Txt>
        <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <Icon name="checkmark" size={14} tone="textOnAccent" /> : null}</View>
      </View>
      <Txt variant="h2">{price}</Txt>
      {note ? <Txt variant="small" tone="textMuted">{note}</Txt> : <Txt variant="small"> </Txt>}
      {tag ? <View style={styles.tag}><Txt variant="caption" tone="accentText">{tag}</Txt></View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heroLift: { borderRadius: radius.lg, ...shadow.card },
  hero: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', minHeight: 184 },
  sheen: { position: 'absolute', top: 0, bottom: 0, width: 720 },
  heroBody: { padding: space.lg, gap: space.xs },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  mark: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.plusBadge },
  badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.plusBadge },
  plan: { ...smoothBox(PLAN), flex: 1, gap: 2, padding: space.md },
  planOn: { ...shadow.raised },
  pressed: { opacity: 0.9 },
  planHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  tag: { position: 'absolute', top: -10, right: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
});

/**
 * The weekly Sprout+ card on the Garden home (PRD 22.8.2): one quiet row, never a pop-up. The whole row opens the
 * plans; the small cross puts it away for the week.
 */
export function PlusNudge({ title, body, action, closeLabel, onPress, onClose }: {
  title: string; body: string; action: string; closeLabel: string; onPress: () => void; onClose: () => void;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={nudge.card} testID="plus-nudge">
      <SmoothFill {...NUDGE} />
      <Pressable
        onPress={() => { selectFeedback(lite); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${body} ${action}`}
        style={({ pressed }) => [nudge.main, { opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={nudge.mark}><Icon name="sparkles" size={16} tone="plusInk" /></View>
        <View style={nudge.text}>
          <Txt variant="smallStrong">{title}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{body}</Txt>
          <Txt variant="smallStrong" tone="accentText">{action}</Txt>
        </View>
      </Pressable>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} hitSlop={10} style={nudge.close}>
        <Icon name="close" size={16} tone="textFaint" />
      </Pressable>
    </View>
  );
}

const nudge = StyleSheet.create({
  card: { ...smoothBox(NUDGE), flexDirection: 'row', alignItems: 'flex-start', ...shadow.card },
  main: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md },
  mark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.plusMid },
  text: { flex: 1, gap: 2 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginRight: 4 },
});
