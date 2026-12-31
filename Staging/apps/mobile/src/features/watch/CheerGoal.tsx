import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color as colors } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { useToast } from '../../state/prefs';
import { Icon, ROUND_BUTTON, useStill } from '../../ui';

const NATIVE = true;
const SIZE = ROUND_BUTTON;
const STROKE = 3;
const R = SIZE / 2 - STROKE / 2 - 3;
/** The gap between two arcs, in degrees; none when there is only one. */
const GAP = 14;

function arc(from: number, to: number): string {
  const c = SIZE / 2;
  const a0 = ((from - 90) * Math.PI) / 180;
  const a1 = ((to - 90) * Math.PI) / 180;
  const large = to - from > 180 ? 1 : 0;
  return `M ${c + R * Math.cos(a0)} ${c + R * Math.sin(a0)} A ${R} ${R} 0 ${large} 1 ${c + R * Math.cos(a1)} ${c + R * Math.sin(a1)}`;
}

/**
 * Today's cheer goal in the Watch header (founder, 31 Dec 2026: "Heart in a ring", the size of the other round
 * buttons). A white circle like its neighbours, a heart in the middle and one arc per grower to cheer around it: an
 * arc turns green as each cheer lands, with a small pop, and when the goal is met the heart fills and the ring turns
 * Magic Green. A tap says the whole sentence; a screen reader hears it at once. Lite mode and Reduce Motion: no pop.
 */
export const CheerGoal = memo(function CheerGoal({ growers, target, done }: { growers: number; target: number; done: boolean }) {
  const t = useT();
  const still = useStill();
  const n = Math.max(1, Math.min(9, Math.floor(Number.isFinite(target) ? target : 1)));
  const filled = Math.max(0, Math.min(n, Math.floor(Number.isFinite(growers) ? growers : 0)));
  const sentence = done ? t('watch.streakDone') : t('watch.streak', { count: filled, target: n });
  const arcs = useMemo(() => {
    const step = 360 / n;
    const gap = n > 1 ? GAP : 0;
    return Array.from({ length: n }, (_, i) => arc(i * step + gap / 2, Math.min(i * step + step - gap / 2, i * step + 359.9)));
  }, [n]);
  // The ring pops when an arc fills; the heart pops when the goal is met. Nothing moves on the first draw.
  const pop = useRef(new Animated.Value(1)).current;
  const heart = useRef(new Animated.Value(1)).current;
  const was = useRef({ filled, done });
  useEffect(() => {
    const before = was.current;
    was.current = { filled, done };
    if (still) return undefined;
    const runs: Animated.CompositeAnimation[] = [];
    if (filled > before.filled) {
      pop.setValue(0.9);
      runs.push(Animated.spring(pop, { toValue: 1, friction: 5, tension: 280, useNativeDriver: NATIVE }));
    }
    if (done && !before.done) {
      heart.setValue(0.6);
      runs.push(Animated.sequence([
        Animated.delay(100),
        Animated.spring(heart, { toValue: 1, friction: 3.5, tension: 220, useNativeDriver: NATIVE }),
      ]));
    }
    if (!runs.length) return undefined;
    const a = Animated.parallel(runs);
    a.start();
    return () => { a.stop(); pop.setValue(1); heart.setValue(1); };
  }, [filled, done, still, pop, heart]);
  return (
    <Pressable
      onPress={() => useToast.getState().show(sentence)}
      accessibilityRole="button"
      accessibilityLabel={sentence}
      hitSlop={4}
      testID="watch-goal"
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Animated.View style={[styles.ring, { transform: [{ scale: pop }] }]} testID={done ? 'watch-goal-done' : `watch-goal-${filled}-of-${n}`}>
        <Svg width={SIZE} height={SIZE}>
          {arcs.map((d, i) => (
            <Path
              key={i}
              d={d}
              stroke={i < filled ? (done ? colors.accent : colors.accentText) : colors.border}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
            />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View style={{ transform: [{ scale: heart }] }}>
        <Icon name={done ? 'heart' : 'heart-outline'} size={20} tone={done ? 'accent' : 'text'} />
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  round: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.96 }] },
  ring: { position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE },
});
