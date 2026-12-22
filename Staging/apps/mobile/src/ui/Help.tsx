import { memo, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, space } from '@nel/shared';
import { Icon } from './Icon';
import { Txt } from './Text';
import { useStill } from './Motion';

/**
 * One question in Help: tap to open the answer under it, tap again to close. The chevron turns (still in Lite mode
 * and with Reduce Motion); the answer appears in place without animating its height. Rows share a quiet card and a
 * hairline, like the rest of the app's lists.
 */
export const FaqItem = memo(function FaqItem({ q, a, open, onToggle, first, testID }: {
  q: string; a: string; open: boolean; onToggle: () => void; first: boolean; testID?: string;
}) {
  const still = useStill();
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    if (still) { turn.setValue(open ? 1 : 0); return; }
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: 180, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [open, still, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <View style={[styles.item, !first && styles.rule]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={q}
        testID={testID}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Txt variant="bodyStrong" style={styles.flex}>{q}</Txt>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Icon name="chevron-down" size={20} tone="textMuted" />
        </Animated.View>
      </Pressable>
      {open ? <Txt tone="textMuted" style={styles.answer}>{a}</Txt> : null}
    </View>
  );
});

export function FaqCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden' },
  item: { paddingHorizontal: 14 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingVertical: 12 },
  pressed: { opacity: 0.7 },
  answer: { paddingBottom: 14, paddingRight: space.lg },
});
