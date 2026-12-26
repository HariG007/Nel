import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useFocusEffect } from 'expo-router';
import { color as colors, radius } from '@nel/shared';
import { useSystemFlag } from '../lib/a11y';
import { selectFeedback, successFeedback } from '../lib/haptics';
import { usePrefs } from '../state/prefs';
import { Button } from './Button';
import { Icon } from './Icon';
import { useStill } from './Motion';
import { Txt } from './Text';

/**
 * Swipe to confirm (founder, 24 Dec 2026): for a step that costs money later, such as starting a free trial, so it is
 * never taken by an accidental tap. Drag the round thumb to the right:
 *
 * - let go past half way and it runs on to the end and the action starts (with a success tick);
 * - let go before half way and it springs back to the start, carrying the speed of the finger.
 * Crossing the half-way mark either way gives a light tick, so the finger feels the point of no return.
 *
 * The label fades and, on the dark track, a green trail follows the thumb (the light track has none: founder, 26 Dec
 * 2026, nothing but the thumb moves). A tap on the track only nudges the thumb (a hint). While the
 * action runs the thumb waits at the end with a spinner; if it fails (`loading` goes back to false without leaving
 * the screen) the thumb returns, ready to try again. With a screen reader on it is an ordinary button, and its
 * accessibility action "activate" works anyway. Lite mode and Reduce Motion: no nudge, no spring (it jumps).
 */
export const SwipeButton = memo(function SwipeButton({ label, onComplete, loading = false, disabled = false, hint, thumb, tone = 'dark', testID = 'swipe-button' }: {
  label: string;
  /**
   * `dark`: black track, white thumb (the default). `light` (Glass & Ink, founder's pick C6, 26 Dec 2026): a page-colour
   * track with a hairline edge and a black thumb, for sitting inside a white card.
   */
  tone?: 'dark' | 'light';
  /** What the round thumb shows instead of the arrow (onboarding: the sprout). */
  thumb?: ReactNode;
  onComplete: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Read after the label by screen readers ("Swipe right to start"). */
  hint?: string;
  testID?: string;
}) {
  const reader = useSystemFlag('screenReader');
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const [w, setW] = useState(0);
  const max = Math.max(0, w - THUMB - PAD * 2);
  const x = useRef(new Animated.Value(0)).current;
  const at = useRef(0);          // the thumb's place now, mirrored for the gesture
  const passed = useRef(false);  // past half way, for the tick
  const done = useRef(false);    // let go past half way: waiting on the action
  const start = useRef(0);       // where the thumb was when the finger came down
  const run = useRef(onComplete);
  run.current = onComplete;

  // Coming back to the screen (Back from the next one): the button is new again, thumb home, label shown, ready
  // for another swipe. Instant, so it never plays a spring-back on arrival. Every screen that uses it gets this.
  useFocusEffect(useCallback(() => {
    x.stopAnimation();
    done.current = false;
    passed.current = false;
    at.current = 0;
    x.setValue(0);
  }, [x]));

  // A finished attempt that did not leave the screen (an error): bring the thumb home.
  const wasLoading = useRef(loading);
  useEffect(() => {
    if (wasLoading.current && !loading && done.current) {
      done.current = false;
      settle(0, 0);
    }
    wasLoading.current = loading;
  });

  const settle = (to: number, velocity: number) => {
    at.current = to;
    if (still) { x.setValue(to); return; }
    Animated.spring(x, { toValue: to, velocity, damping: 20, stiffness: 240, mass: 0.9, useNativeDriver: false, overshootClamping: to > 0 }).start();
  };

  const pan = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .enabled(!disabled && !reader)
    .activeOffsetX([-6, 6])
    .failOffsetY([-14, 14])
    .onBegin(() => { x.stopAnimation(); start.current = at.current; passed.current = at.current >= max / 2; })
    .onUpdate((e) => {
      if (done.current || max <= 0) return;
      const v = Math.min(max, Math.max(0, e.translationX + start.current));
      at.current = v;
      x.setValue(v);
      const over = v >= max / 2;
      if (over !== passed.current) { passed.current = over; selectFeedback(lite); }
    })
    .onEnd((e) => {
      if (done.current || max <= 0) return;
      const v = Math.min(max, Math.max(0, e.translationX + start.current));
      if (v >= max / 2) {
        done.current = true;
        settle(max, e.velocityX / 1000);
        successFeedback(lite);
        run.current();
      } else {
        settle(0, e.velocityX / 1000);
      }
    }), [disabled, reader, max, lite, x]);

  // A tap on the track shows which way to swipe: a short nudge of the thumb and back.
  const nudge = () => {
    if (still || done.current || disabled) return;
    selectFeedback(lite);
    at.current = 0;
    Animated.sequence([
      Animated.timing(x, { toValue: Math.min(max * 0.18, 36), duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.spring(x, { toValue: 0, damping: 14, stiffness: 220, mass: 0.8, useNativeDriver: false }),
    ]).start();
  };

  if (reader) {
    return <Button label={label} accessibilityHint={hint} variant="primary" size="lg" full loading={loading} disabled={disabled} onPress={onComplete} />;
  }

  const range = max > 0 ? max : 1;
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        onPress={nudge}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled, busy: loading }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate' && !disabled && !done.current) { done.current = true; settle(max, 0); run.current(); } }}
        style={[styles.track, tone === 'light' && styles.trackLight, disabled && styles.off]}
        testID={testID}
      >
        {/* The green trail behind the thumb: a full-width bar slid in from the left, clipped by the track. */}
        {tone === 'light' ? null : <Animated.View
          pointerEvents="none"
          style={[styles.trail, { width: w, opacity: x.interpolate({ inputRange: [0, 12], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateX: x.interpolate({ inputRange: [0, range], outputRange: [THUMB + PAD - w, THUMB + PAD - w + range], extrapolate: 'clamp' }) }] }]}
        />}
        <Animated.View pointerEvents="none" style={[styles.labelWrap, { opacity: x.interpolate({ inputRange: [0, range * 0.55], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
          <Txt variant="bodyStrong" tone={tone === 'light' ? 'text' : 'textOnPrimary'} numberOfLines={1}>{label}</Txt>
          <View style={styles.chevrons}>
            <Icon name="chevron-forward" size={16} tone={tone === 'light' ? 'accentText' : 'textOnPrimary'} />
          </View>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.thumb, tone === 'light' && styles.thumbLight, { transform: [{ translateX: x }] }]} testID={`${testID}-thumb`}>
          {loading ? <ActivityIndicator size="small" color={tone === 'light' ? colors.surface : colors.text} /> : thumb ?? <Icon name="arrow-forward" size={22} tone={tone === 'light' ? 'textOnPrimary' : 'text'} />}
        </Animated.View>
      </Pressable>
    </GestureDetector>
  );
});

const H = 60;
const PAD = 4;
const THUMB = H - PAD * 2;

const styles = StyleSheet.create({
  track: { height: H, borderRadius: radius.pill, backgroundColor: colors.primary, overflow: 'hidden', justifyContent: 'center' },
  off: { opacity: 0.5 },
  trail: { position: 'absolute', top: PAD, bottom: PAD, left: 0, borderRadius: radius.pill, backgroundColor: colors.accent },
  labelWrap: { position: 'absolute', left: THUMB + PAD * 2, right: PAD * 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  chevrons: { opacity: 0.6 },
  trackLight: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  thumbLight: { backgroundColor: colors.primary },
  thumb: { position: 'absolute', left: PAD, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
