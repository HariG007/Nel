import { memo, useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { color as colors } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { useToast } from '../../state/prefs';
import { Icon, ROUND_BUTTON, useStill } from '../../ui';

const NATIVE = true;
const DOT = 7;

/**
 * Today's cheer goal in the Watch header (founder, 27 Dec 2026: the title stays in the bar like the other tabs, and
 * the watcher-streak nudge moves beside it, as the Garden carries its streak). A flame and one dot per grower to
 * cheer; a new cheer fills its dot with a small pop, and the flame lights once the goal is met. A tap says the whole
 * sentence; a screen reader hears it at once.
 */
export const CheerGoal = memo(function CheerGoal({ growers, target, done }: { growers: number; target: number; done: boolean }) {
  const t = useT();
  const still = useStill();
  const n = Math.max(1, Math.min(9, Math.floor(target)));
  const filled = Math.max(0, Math.min(n, Math.floor(growers)));
  const sentence = done ? t('watch.streakDone') : t('watch.streak', { count: filled, target: n });
  // The dot that just filled pops; the flame pops when the goal is met. Nothing moves on the first draw.
  const pop = useRef(new Animated.Value(1)).current;
  const flame = useRef(new Animated.Value(1)).current;
  const was = useRef({ filled, done });
  useEffect(() => {
    const before = was.current;
    was.current = { filled, done };
    if (still) return undefined;
    const runs: Animated.CompositeAnimation[] = [];
    if (filled > before.filled) {
      pop.setValue(0.4);
      runs.push(Animated.spring(pop, { toValue: 1, friction: 4, tension: 260, useNativeDriver: NATIVE }));
    }
    if (done && !before.done) {
      flame.setValue(0.6);
      runs.push(Animated.sequence([
        Animated.delay(120),
        Animated.spring(flame, { toValue: 1, friction: 3.5, tension: 220, useNativeDriver: NATIVE }),
      ]));
    }
    if (!runs.length) return undefined;
    const a = Animated.parallel(runs);
    a.start();
    return () => { a.stop(); pop.setValue(1); flame.setValue(1); };
  }, [filled, done, still, pop, flame]);
  return (
    <Pressable
      onPress={() => useToast.getState().show(sentence)}
      accessibilityRole="button"
      accessibilityLabel={sentence}
      hitSlop={4}
      testID="watch-goal"
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Animated.View style={{ transform: [{ scale: flame }] }}>
        <Icon name={done ? 'flame' : 'flame-outline'} size={20} tone={done ? 'accentText' : 'textMuted'} />
      </Animated.View>
      <View style={styles.dots} testID={done ? 'watch-goal-done' : `watch-goal-${filled}-of-${n}`}>
        {Array.from({ length: n }, (_, i) => (
          <Animated.View
            key={i}
            style={[styles.dot, i < filled && (done ? styles.dotDone : styles.dotOn), i === filled - 1 && { transform: [{ scale: pop }] }]}
          />
        ))}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  pill: {
    height: ROUND_BUTTON, borderRadius: ROUND_BUTTON / 2, paddingLeft: 10, paddingRight: 12, flexDirection: 'row',
    alignItems: 'center', gap: 6, backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.96 }] },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.accentText },
  dotDone: { backgroundColor: colors.accent },
});
