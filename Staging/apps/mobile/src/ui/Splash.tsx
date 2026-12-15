import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { color as colors } from '@nel/shared';

const DROPS = 6;
const NATIVE = Platform.OS !== 'web';

/**
 * Mist It's water splash (PRD 6.3, 8.4): a few drops burst out of the sticker once, in half a second. Plays when
 * `play` turns true; nothing at all in Lite mode or with Reduce Motion (the parent passes `still`).
 */
export function Splash({ play, still, size = 44 }: { play: boolean; still: boolean; size?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const was = useRef(play);
  useEffect(() => {
    if (play && !was.current && !still) {
      t.setValue(0);
      Animated.timing(t, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    }
    was.current = play;
  }, [play, still, t]);
  if (still) return null;
  const reach = size * 0.62;
  return (
    <View pointerEvents="none" style={[styles.wrap, { width: size, height: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: DROPS }, (_, i) => {
        const a = (i / DROPS) * Math.PI * 2 - Math.PI / 2;
        return (
          <Animated.View
            key={i}
            style={[styles.drop, {
              opacity: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * reach] }) },
                { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * reach] }) },
                { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
              ],
            }]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  drop: { position: 'absolute', width: 6, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
