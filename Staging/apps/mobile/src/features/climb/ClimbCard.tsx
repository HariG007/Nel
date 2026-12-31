import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { color as colors, radius, shadow, space, type SemanticColor } from '@nel/shared';
import { Icon, Txt, useStill, type IconName } from '../../ui';

/**
 * The card under the climb (founder's pick C, 1 Jan 2027): one line with what a level gives and one with how far it
 * is, a small mark on the right (the ring to the next level, a tick, a lock), and a notch that points up at the step
 * it describes. The notch glides to a new step when one is tapped; the words change with it.
 */

export type CardMark = { kind: 'ring'; progress: number; label: string } | { kind: 'done' } | { kind: 'here' } | { kind: 'locked' };
export type CardIcon = 'credits' | 'plants' | 'slot' | 'flag';

const ICON: Record<CardIcon, { name: IconName; bg: SemanticColor; ink: SemanticColor }> = {
  credits: { name: 'wallet-outline', bg: 'goldSoft', ink: 'goldInk' },
  plants: { name: 'leaf', bg: 'accentSoft', ink: 'accentText' },
  slot: { name: 'add', bg: 'accentSoft', ink: 'accentText' },
  flag: { name: 'flag-outline', bg: 'bg', ink: 'textMuted' },
};
const NOTCH = 16;
const RING = 40;

export const ClimbCard = memo(function ClimbCard({ icon, title, sub, mark, notchX, summary }: {
  icon: CardIcon;
  title: string;
  sub: string;
  mark: CardMark;
  /** The notch's centre, from the card's left edge (null until the scene has measured). */
  notchX: number | null;
  summary: string;
}) {
  const still = useStill();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const target = notchX === null || !w ? null : Math.max(radius.lg, Math.min(w - radius.lg, notchX)) - NOTCH / 2;
  useEffect(() => {
    if (target === null) return;
    if (still || !placed.current) { x.setValue(target); placed.current = true; return; }
    const a = Animated.spring(x, { toValue: target, tension: 170, friction: 20, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [target, still, x]);
  const look = ICON[icon];
  return (
    <View style={styles.wrap} onLayout={onLayout} accessible accessibilityLabel={summary} testID="climb-card">
      {target !== null ? <Animated.View style={[styles.notch, { transform: [{ translateX: x }, { rotate: '45deg' }] }]} /> : null}
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors[look.bg] }]}><Icon name={look.name} size={18} tone={look.ink} /></View>
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={2}>{title}</Txt>
          <Txt variant="caption" tone="textMuted" numberOfLines={2}>{sub}</Txt>
        </View>
        <Mark mark={mark} />
      </View>
    </View>
  );
});

function Mark({ mark }: { mark: CardMark }) {
  if (mark.kind === 'ring') {
    const r = (RING - 4) / 2; const c = 2 * Math.PI * r; const p = Math.max(0, Math.min(1, mark.progress));
    return (
      <View style={styles.ring}>
        <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
          <Circle cx={RING / 2} cy={RING / 2} r={r} fill="none" stroke={colors.border} strokeWidth={4} />
          <Circle cx={RING / 2} cy={RING / 2} r={r} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(c * p).toFixed(1)} ${c.toFixed(1)}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
        </Svg>
        <Txt variant="caption" fixed style={styles.ringText}>{mark.label}</Txt>
      </View>
    );
  }
  const look: { name: IconName; bg: SemanticColor; ink: SemanticColor } = mark.kind === 'done'
    ? { name: 'checkmark', bg: 'accentSoft', ink: 'accentText' }
    : mark.kind === 'here' ? { name: 'location', bg: 'accentSoft', ink: 'accentText' } : { name: 'lock-closed', bg: 'bg', ink: 'textFaint' };
  return <View style={[styles.dot, { backgroundColor: colors[look.bg] }]}><Icon name={look.name} size={16} tone={look.ink} /></View>;
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface, borderRadius: radius.group, paddingHorizontal: space.md, paddingVertical: 14, ...shadow.card },
  notch: { position: 'absolute', top: -NOTCH / 2 + 1, left: 0, width: NOTCH, height: NOTCH, borderRadius: 3, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringText: { fontSize: 10, lineHeight: 12, fontVariant: ['tabular-nums'] },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
