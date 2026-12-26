import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { color as colors, text as scale, type TextVariant } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { useStill } from './Motion';

const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * A title that comes into focus (founder, 25 Dec 2026): word by word, each word arrives soft and blurred, rises a
 * few points and sharpens. The blur is a glow of the word's own shape (a shadow with see-through letters) laid over
 * the sharp word and faded out, so it is two opacity fades per word on the native thread: smooth on any phone, and
 * the two never show at full strength together (that read as bold letters, founder 25 Dec 2026): the soft glow comes
 * first and fades as the sharp word comes in, which reads as a blur clearing, never as a thicker word. It looks
 * the same on Android, iPhone and the web. `active` plays it (again each time it turns on). Lite mode and Reduce
 * Motion show the title as it is. Screen readers hear the whole title once, as a heading.
 */
export const BlurText = memo(function BlurText({ text, variant = 'h1', active, delay = 0, stagger = 70, align = 'left' }: {
  text: string; variant?: TextVariant; active: boolean; delay?: number; stagger?: number; align?: 'left' | 'center';
}) {
  const still = useStill();
  const large = usePrefs((s) => s.largeText);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const vals = useMemo(() => words.map(() => new Animated.Value(still ? 1 : 0)), [words, still]);
  const run = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    run.current?.stop();
    if (still) { vals.forEach((v) => v.setValue(1)); return; }
    if (!active) { vals.forEach((v) => v.setValue(0)); return; }
    run.current = Animated.stagger(stagger, vals.map((v) => Animated.timing(v, { toValue: 1, duration: 760, easing: EASE, useNativeDriver: true })));
    const id = setTimeout(() => run.current?.start(), delay);
    return () => { clearTimeout(id); run.current?.stop(); };
  }, [active, still, vals, delay, stagger]);

  const size = scale[variant].size * (large ? 1.2 : 1);
  const gap = Math.round(size * 0.26);
  const blur = Math.max(8, Math.round(size * 0.42));

  return (
    <View style={[styles.row, align === 'center' && styles.center]} accessible accessibilityRole="header" accessibilityLabel={text}>
      {words.map((w, i) => {
        const v = vals[i]!;
        return (
          <View key={`${i}-${w}`} style={{ marginRight: i < words.length - 1 ? gap : 0 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, 0, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [size * 0.22, 0] }) }] }}>
              <Txt variant={variant}>{w}</Txt>
            </Animated.View>
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { opacity: v.interpolate({ inputRange: [0, 0.22, 0.48, 0.7], outputRange: [0, 0.55, 0.32, 0], extrapolate: 'clamp' }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [size * 0.22, 0] }) }, { scale: v.interpolate({ inputRange: [0, 0.7], outputRange: [1.06, 1], extrapolate: 'clamp' }) }] }]}
            >
              <Txt variant={variant} style={[styles.ghost, { textShadowRadius: blur }]}>{w}</Txt>
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  center: { justifyContent: 'center' },
  ghost: { color: 'transparent', textShadowColor: colors.text, textShadowOffset: { width: 0, height: 0 } },
});
