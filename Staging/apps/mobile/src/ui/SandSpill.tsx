import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { sandSpill, soil } from '@nel/shared';
import { SOIL } from '../lib/photos';

const NATIVE = Platform.OS !== 'web';
const MS = 1200;
// Loose grains catch the light as they fall: the lighter soil colours, so they read against the bed.
const TONES = [soil.sand, soil.light, soil.laterite, soil.sand, soil.mid];
/** The rendered bed's geometry (scripts/build-soil.py: CX, SY, FOOT_RX, FOOT_RY, YGC, RX, RZ·K). */
const BED = { cx: SOIL.width / 2, footY: SOIL.footY, footRx: 52, footRy: 9, groundCy: 83, groundRx: 132, groundRy: 14 };

/**
 * A few grains shaken loose from the soil around the saucer when the plant is tapped: they hop off the mound,
 * fall, bounce once or twice, slide to a stop and fade, with two faint puffs of dust at the saucer's foot. The
 * paths come from domain/stage.ts sandSpill (a small physics run, the same for the same seed); one native clock
 * drives every grain, so nothing runs on the JS thread while they fall. Placed over the soil image, in its units.
 */
export const SandSpill = memo(function SandSpill({ seed, left, onDone }: { seed: number; left: number; onDone: () => void }) {
  const data = useMemo(() => sandSpill(BED, seed), [seed]);
  const t = useRef(new Animated.Value(0)).current;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const run = Animated.timing(t, { toValue: 1, duration: MS, easing: Easing.linear, useNativeDriver: NATIVE });
    run.start();
    // Ends on a timer, not on the animation's callback, so it always clears itself.
    const end = setTimeout(() => done.current(), MS + 60);
    return () => { run.stop(); clearTimeout(end); };
  }, [t]);
  const last = data.times[data.times.length - 1] || 1;
  const input = data.times.map((x) => x / last);
  return (
    <View pointerEvents="none" style={[styles.box, { left }]} testID="sand-spill" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[-1, 1].map((s) => (
        <Animated.View
          key={s}
          style={[
            styles.puff,
            { left: BED.cx + s * BED.footRx * 0.8 - 13, top: BED.footY - 14 },
            {
              opacity: t.interpolate({ inputRange: [0, 0.06, 0.6], outputRange: [0, 0.42, 0], extrapolate: 'clamp' }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 0.55], outputRange: [0, s * 7], extrapolate: 'clamp' }) },
                { scaleX: t.interpolate({ inputRange: [0, 0.55], outputRange: [0.5, 1.9], extrapolate: 'clamp' }) },
                { scaleY: t.interpolate({ inputRange: [0, 0.55], outputRange: [0.4, 1.1], extrapolate: 'clamp' }) },
              ],
            },
          ]}
        />
      ))}
      {data.grains.map((g, i) => (
        <Animated.View
          key={i}
          style={[
            styles.grain,
            { width: g.size, height: g.size * 0.82, borderRadius: g.size * 0.38, backgroundColor: TONES[g.tone] ?? soil.sand },
            {
              opacity: t.interpolate({ inputRange: input, outputRange: g.o }),
              transform: [
                { translateX: t.interpolate({ inputRange: input, outputRange: g.x.map((v) => v - g.size / 2) }) },
                { translateY: t.interpolate({ inputRange: input, outputRange: g.y.map((v) => v - g.size / 2) }) },
                { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${g.spin}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', bottom: 0, width: SOIL.width, height: SOIL.height },
  // A thin darker edge, so a grain stays crisp against the soil and the page alike.
  grain: { position: 'absolute', left: 0, top: 0, borderWidth: 0.5, borderColor: soil.dark },
  // Dust, not a shape: soft-edged (blurred where the phone can, Android 12+ and the web; faint elsewhere).
  puff: { position: 'absolute', width: 26, height: 12, borderRadius: 13, backgroundColor: soil.sand, filter: [{ blur: 4 }] },
});
