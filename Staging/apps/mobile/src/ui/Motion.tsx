import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { usePrefs } from '../state/prefs';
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
