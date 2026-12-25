import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { color as colors } from '@nel/shared';
import { useStill } from './Motion';

/**
 * Onboarding's living background (founder's pick C, 25 Dec 2026): Magic Green melting into the page, with soft light
 * drifting through it like morning fog and a slow sheen crossing now and then.
 *
 * Each patch of light is drawn once (an SVG radial glow) and only moved, scaled and faded, so every frame is a
 * transform on the native thread: nothing is redrawn, and the JS thread can be busy without a stutter. Lite mode and
 * Reduce Motion hold it still. `height` is how far the green reaches; it always ends in the page colour.
 *
 * A fine film grain lies over the green (founder, 25 Dec 2026): one small tile that repeats seamlessly, made for Nel
 * (white and deep-green specks), so it is drawn once and never moves: no cost per frame, the same in Lite mode. It
 * sits under the foot fade, so it melts away with the green, and under every card, so cards and words stay clean.
 */
const GRAIN = require('../../assets/fog/grain.png');
export const FogBackground = memo(function FogBackground({ height, testID }: { height?: number; testID?: string }) {
  const { width, height: winH } = useWindowDimensions();
  const h = height ?? winH;
  const still = useStill();
  const t = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (still) { t.forEach((v) => v.setValue(0.5)); return; }
    // Unrelated periods, so the patches never line up into a visible loop.
    const loops = t.map((v, i) => Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: [9000, 12400, 15800, 7000][i], easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: [9000, 12400, 15800, 7000][i], easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [still, t]);

  const blobs = useMemo(() => [
    { size: width * 1.1, x: -width * 0.35, y: -h * 0.12, color: colors.fogLight, alpha: 0.5, dx: width * 0.18, dy: h * 0.05, s: 0.12 },
    { size: width * 0.95, x: width * 0.42, y: h * 0.08, color: colors.fogLime, alpha: 0.32, dx: -width * 0.16, dy: h * 0.07, s: 0.18 },
    { size: width * 1.2, x: -width * 0.1, y: h * 0.34, color: colors.fogLight, alpha: 0.55, dx: width * 0.12, dy: -h * 0.04, s: 0.1 },
  ], [width, h]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.wrap, { height: h }]} testID={testID}>
      <LinearGradient
        colors={[colors.fogTop, colors.fogMid, colors.fogSoft, colors.bg]}
        locations={[0, 0.42, 0.68, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {blobs.map((b, i) => {
        const v = t[i]!;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute', left: b.x, top: b.y, width: b.size, height: b.size,
              opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
              transform: [
                { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, b.dx] }) },
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, b.dy] }) },
                { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + b.s] }) },
              ],
            }}
          >
            <Glow size={b.size} color={b.color} alpha={b.alpha} id={`fog${i}`} />
          </Animated.View>
        );
      })}
      {/* A slow diagonal sheen. */}
      <Animated.View
        style={[styles.sheen, {
          width: width * 0.5, height: h * 0.9,
          opacity: t[3]!.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.55, 0] }),
          transform: [{ translateX: t[3]!.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.5, width * 1.1] }) }, { rotate: '18deg' }],
        }]}
      >
        <LinearGradient colors={[colors.fogClear, colors.fogSheen, colors.fogClear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {/* Sized explicitly: without a size, some renderers draw one tile instead of repeating it. */}
      <Image source={GRAIN} resizeMode="repeat" style={[styles.grain, { width, height: h }]} fadeDuration={0} accessibilityIgnoresInvertColors />
      {/* Always end in the page colour, whatever the patches did. */}
      <LinearGradient colors={[colors.pageClear, colors.bg]} style={[styles.foot, { height: h * 0.28 }]} />
    </View>
  );
});

const Glow = memo(function Glow({ size, color, alpha, id }: { size: number; color: string; alpha: number; id: string }) {
  const r = size / 2;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={alpha} />
          <Stop offset="0.55" stopColor={color} stopOpacity={alpha * 0.45} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={r} cy={r} r={r} fill={`url(#${id})`} />
    </Svg>
  );
});

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  sheen: { position: 'absolute', top: -40, left: 0 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  grain: { position: 'absolute', left: 0, top: 0 },
});
