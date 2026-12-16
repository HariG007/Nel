import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { color as colors, shadow } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Icon } from './Icon';
import { useSystemFlag } from '../lib/a11y';

/**
 * Small motion pieces shared by onboarding and the rest: a pop when something appears (a check, a digit), a
 * shake for a wrong answer, a staggered reveal and a one-time highlight glow. All of them are still in Lite
 * mode and with Reduce Motion, and none of them delays a tap.
 */

export function useStill(): boolean {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  return lite || reduceMotion;
}

/** Scales its child in with a small overshoot when it mounts (a check mark, a typed digit). */
export function Pop({ children, style, from = 0.4 }: { children: ReactNode; style?: StyleProp<ViewStyle>; from?: number }) {
  const still = useStill();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.spring(v, { toValue: 1, useNativeDriver: true, tension: 260, friction: 11 }).start();
  }, [still, v]);
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** A short horizontal shake each time `trigger` changes to a new truthy value (a wrong code). */
export function useShake(trigger: unknown): Animated.Value {
  const still = useStill();
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!trigger || still) return;
    x.setValue(0);
    const step = (to: number, d: number) => Animated.timing(x, { toValue: to, duration: d, easing: Easing.out(Easing.quad), useNativeDriver: true });
    Animated.sequence([step(-8, 50), step(7, 70), step(-5, 70), step(3, 60), step(0, 60)]).start();
  }, [trigger, still, x]);
  return x;
}

/** Fades and lifts its child in, after `delay` ms (for one item of a short list revealed in turn). */
export function Reveal({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const still = useStill();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [still, v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Pulses its child twice to draw the eye to the one thing to do next, then rests. */
export function Nudge({ children, delay = 900, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const still = useStill();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const beat = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 380, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    const a = Animated.sequence([Animated.delay(delay), beat, Animated.delay(220), beat]);
    a.start();
    return () => a.stop();
  }, [still, v, delay]);
  return <Animated.View style={[style, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }] }]}>{children}</Animated.View>;
}

/**
 * A soft green ring that glows once around its child and fades (the guide's key tips): it draws the eye the
 * first time, then the page is calm. `radius` matches the child's corners.
 */
export function GlowOnce({ children, delay = 500, radius = 24, style }: { children: ReactNode; delay?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const still = useStill();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [still, v, delay]);
  return (
    <Animated.View style={style}>
      {children}
      {still ? null : (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute', top: -3, left: -3, right: -3, bottom: -3, borderRadius: radius + 3, borderWidth: 2,
            borderColor: colors.accent, ...shadow.glow,
            opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) }],
          }}
        />
      )}
    </Animated.View>
  );
}

/**
 * A map pin that drops into place each time `playKey` changes (a new area chosen), squashes a little on landing,
 * sends one ring out across the ground, and shows a small lock: only the city is kept.
 */
export function PinDrop({ playKey, size = 40, lockLabel }: { playKey: string; size?: number; lockLabel: string }) {
  const still = useStill();
  const drop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const lock = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { drop.setValue(1); lock.setValue(1); return; }
    drop.setValue(0); ring.setValue(0); lock.setValue(0);
    const a = Animated.sequence([
      Animated.spring(drop, { toValue: 1, tension: 140, friction: 7, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(ring, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(lock, { toValue: 1, tension: 220, friction: 10, useNativeDriver: true }),
      ]),
    ]);
    a.start();
    return () => a.stop();
  }, [playKey, still, drop, ring, lock]);
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={lockLabel}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: colors.accent,
          opacity: ring.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.6, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }],
        }}
      />
      <Animated.View
        style={{
          width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
          opacity: drop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
            { scaleY: drop.interpolate({ inputRange: [0, 0.85, 1, 1.08], outputRange: [1, 1, 1, 0.9], extrapolate: 'clamp' }) },
          ],
        }}
      >
        <Icon name="location" size={size * 0.5} tone="textOnAccent" />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute', right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.surface,
          alignItems: 'center', justifyContent: 'center', ...shadow.raised,
          opacity: lock, transform: [{ scale: lock.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        }}
      >
        <Icon name="lock-closed" size={11} tone="text" />
      </Animated.View>
    </View>
  );
}
