import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { color as colors, shadow } from '@nel/shared';
import { useStill } from './Motion';
import { Txt } from './Text';

/*
 * The day as an arc (S07): a dotted sky from sunrise on the left to sunset on the right, and a sun that glides
 * along it to the reminder time you pick (springing a little as it settles). After dark it sinks below the
 * horizon as a pale moon. The reminder time is written under it.
 */

const RISE = 6;    // 6 am sits at the left end of the arc
const SET = 19;    // 7 pm at the right end
const SAMPLES = 25;

/** 0 (sunrise) to 1 (sunset) along the arc; values outside mean night. */
function dayFraction(hhmm: string): number {
  const [h = '0', m = '0'] = hhmm.split(':');
  return (Number(h) + Number(m) / 60 - RISE) / (SET - RISE);
}

export function SunArc({ time, label, width = 280 }: { time: string; label: string; width?: number }) {
  const still = useStill();
  const [w, setW] = useState(width);
  const R = Math.min(w / 2 - 14, 128);
  const H = R + 22;
  const target = dayFraction(time);
  const night = target < 0 || target > 1;
  const clamped = Math.max(0, Math.min(1, target));
  const p = useRef(new Animated.Value(clamped)).current;
  const sink = useRef(new Animated.Value(night ? 1 : 0)).current;
  useEffect(() => {
    if (still) { p.setValue(clamped); sink.setValue(night ? 1 : 0); return; }
    Animated.parallel([
      Animated.spring(p, { toValue: clamped, tension: 60, friction: 10, useNativeDriver: true }),
      Animated.spring(sink, { toValue: night ? 1 : 0, tension: 70, friction: 11, useNativeDriver: true }),
    ]).start();
  }, [clamped, night, still, p, sink]);

  // The sun's path, sampled so the native driver can follow a curve without trigonometry.
  const path = useMemo(() => {
    const input: number[] = [], xs: number[] = [], ys: number[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const f = i / SAMPLES;
      const a = Math.PI * (1 - f);
      input.push(f);
      xs.push(w / 2 + R * Math.cos(a));
      ys.push(H - 8 - R * Math.sin(a));
    }
    return { input, xs, ys };
  }, [w, R, H]);
  const dots = useMemo(() => Array.from({ length: 21 }, (_, i) => {
    const a = Math.PI * (1 - i / 20);
    return { x: w / 2 + R * Math.cos(a), y: H - 8 - R * Math.sin(a) };
  }), [w, R, H]);

  const SUN = 26;
  const x = p.interpolate({ inputRange: path.input, outputRange: path.xs.map((v) => v - SUN / 2) });
  const y = Animated.add(p.interpolate({ inputRange: path.input, outputRange: path.ys.map((v) => v - SUN / 2) }), sink.interpolate({ inputRange: [0, 1], outputRange: [0, 22] }));
  return (
    <View style={styles.wrap} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ width: w, height: H + 14 }}>
        {dots.map((d, i) => <View key={i} style={[styles.dot, { left: d.x - 1.5, top: d.y - 1.5 }]} />)}
        <View style={[styles.horizon, { top: H - 8 }]} />
        <Animated.View style={[styles.sun, { width: SUN, height: SUN, borderRadius: SUN / 2, transform: [{ translateX: x }, { translateY: y }] }]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.moon, { borderRadius: SUN / 2, opacity: sink }]} />
        </Animated.View>
        {/* The ground hides the moon as it sinks. */}
        <View style={[styles.ground, { top: H - 7, height: 22 }]} />
      </View>
      <Txt variant="h2" align="center">{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 2, paddingTop: 4 },
  dot: { position: 'absolute', width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.borderStrong },
  horizon: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.borderStrong },
  ground: { position: 'absolute', left: 0, right: 0, backgroundColor: colors.bg },
  sun: { position: 'absolute', left: 0, top: 0, backgroundColor: colors.warning, ...shadow.sun },
  moon: { backgroundColor: colors.border },
});
