import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { color as colors } from '@nel/shared';
import { useAppActive } from '../lib/live';
import { Icon } from './Icon';
import { useStill } from './Motion';

const NATIVE = Platform.OS !== 'web';
const SWEEP_MS = 760, REST_MS = 3400;

/**
 * The green tick (founder, 24 Dec 2026): shown when a grower has confirmed both a phone number and an email. A
 * band of light sweeps across it every few seconds while the screen is in front; still in Lite mode and with
 * Reduce motion. Tapping it explains what it means (never the details themselves).
 */
export const VerifiedSeal = memo(function VerifiedSeal({ size = 20, label, onPress, testID }: { size?: number; label: string; onPress?: () => void; testID?: string }) {
  const still = useStill();
  const active = useAppActive();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const sweep = useRef(new Animated.Value(0)).current;
  const shine = !still && active && focused;

  useEffect(() => {
    if (!shine) { sweep.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(420),
      Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: NATIVE }),
      Animated.delay(REST_MS),
      Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: NATIVE }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [shine, sweep]);

  const inner = size * 0.72;
  const band = (
    <View pointerEvents="none" style={[styles.clip, { width: inner, height: inner, borderRadius: inner / 2, top: (size - inner) / 2, left: (size - inner) / 2 }]}>
      <Animated.View
        style={[styles.band, {
          width: inner * 0.5,
          height: inner * 1.6,
          top: -inner * 0.3,
          transform: [
            { translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-inner * 0.7, inner * 1.2] }) },
            { rotate: '22deg' },
          ],
        }]}
      >
        <LinearGradient colors={[colors.shimmerClear, colors.shimmer, colors.shimmerClear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
  const seal = (
    <View style={{ width: size, height: size }}>
      <Icon name="verified" size={size} tone="accent" />
      {shine ? band : null}
    </View>
  );
  if (!onPress) {
    return <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label}>{seal}</View>;
  }
  return (
    <Pressable testID={testID} onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => pressed && styles.pressed}>
      {seal}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  clip: { position: 'absolute', overflow: 'hidden' },
  band: { position: 'absolute', left: 0 },
  pressed: { opacity: 0.7 },
});
