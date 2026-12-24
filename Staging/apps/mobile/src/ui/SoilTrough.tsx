import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { useAppActive } from '../lib/live';
import { SOIL } from './soilGeometry';

/**
 * The Level sheet's soil trough (founder's pick, 24 Dec 2026): a clear glass jar on its side, as wide as the sheet,
 * resting on two teak cradles. It holds soil up to your XP, with microgreens coming up along it (about one for every
 * eighth of the way). All of it is art from scripts/build-soil-trough.py: the jar's back and front glass in three
 * slices each (the middle stretches), the soil strip and its sloped end, four sprouts, the cradles and the shadow.
 *
 * Motion, native driver only: when the sheet opens the soil slides in to its level and the sprouts pop up one after
 * another; then the leaves sway a little on one shared loop. Lite mode and Reduce Motion show it filled and still;
 * the sway stops while the app is in the background.
 */

const IMG = {
  backL: require('../../assets/level/glass-back-l.webp'),
  backM: require('../../assets/level/glass-back-m.webp'),
  backR: require('../../assets/level/glass-back-r.webp'),
  frontL: require('../../assets/level/glass-front-l.webp'),
  frontM: require('../../assets/level/glass-front-m.webp'),
  frontR: require('../../assets/level/glass-front-r.webp'),
  soil: require('../../assets/level/soil.webp'),
  end: require('../../assets/level/soil-end.webp'),
  cradle: require('../../assets/level/cradle.webp'),
  shadow: require('../../assets/level/shadow.webp'),
  sprouts: [
    require('../../assets/level/sprout-1.webp'),
    require('../../assets/level/sprout-2.webp'),
    require('../../assets/level/sprout-3.webp'),
    require('../../assets/level/sprout-4.webp'),
  ],
};
const H = SOIL.jar;
const SOIL_TOP = H - SOIL.soilHeight;
const END = SOIL.endWidth;
const BLEND = SOIL.endBlend;
const CAP = SOIL.glassEnd;
const SP = SOIL.sprout;
const CR = SOIL.cradle;
const MAX_SPROUTS = 8;
const TOTAL_H = H + CR.h - CR.lip;

export function SoilTrough({ progress, accessibilityLabel }: { progress: number; accessibilityLabel: string }) {
  const lite = usePrefs((p) => p.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const active = useAppActive();
  const still = lite || reduceMotion;
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== w) setW(next);
  };
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  // The soil's width: at least its sloped end once there is any XP, never past the jar's far end.
  const inner = Math.max(0, w - H * 0.15);
  const fill = w && p > 0 ? Math.round(Math.max(END + 4, Math.min(inner, END + (inner - END) * p))) : 0;
  const count = fill ? Math.max(1, Math.min(MAX_SPROUTS, Math.round(p * MAX_SPROUTS))) : 0;
  const sprouts = useMemo(() => {
    const start = H * 0.34;                                       // clear of the jar's rounded end
    const room = Math.max(0, fill - END * 0.8 - start);
    return Array.from({ length: count }, (_, i) => ({
      x: start + (count === 1 ? room * 0.5 : (i / (count - 1)) * room),
      art: IMG.sprouts[i % IMG.sprouts.length],
      tilt: ((i * 53) % 7) - 3,
    }));
  }, [count, fill]);

  const slide = useRef(new Animated.Value(still ? 1 : 0)).current;
  const pops = useRef(Array.from({ length: MAX_SPROUTS }, () => new Animated.Value(still ? 1 : 0))).current;
  const sway = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    if (!fill) return;
    if (still) { slide.setValue(1); pops.forEach((v) => v.setValue(1)); return; }
    slide.setValue(0); pops.forEach((v) => v.setValue(0));
    const anim = Animated.sequence([
      Animated.timing(slide, { toValue: 1, duration: 720, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
      Animated.stagger(70, pops.slice(0, count).map((v) => Animated.spring(v, { toValue: 1, useNativeDriver: true, tension: 180, friction: 9 }))),
    ]);
    anim.start();
    return () => anim.stop();
  }, [fill, still, count, slide, pops]);

  useEffect(() => {
    if (still || !active || !count) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sway, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(sway, { toValue: 0, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, active, count, sway]);

  const mid = Math.max(0, w - 2 * CAP);
  return (
    <View
      style={styles.wrap}
      onLayout={onLayout}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
    >
      {w ? (
        <>
          <Image source={IMG.shadow} style={[styles.shadow, { left: w * 0.04, width: w * 0.92 }]} resizeMode="stretch" accessibilityIgnoresInvertColors />
          <View style={styles.jar}>
            <Image source={IMG.backL} style={styles.capL} accessibilityIgnoresInvertColors />
            <Image source={IMG.backM} style={[styles.mid, { width: mid }]} resizeMode="stretch" accessibilityIgnoresInvertColors />
            <Image source={IMG.backR} style={styles.capR} accessibilityIgnoresInvertColors />
            {fill ? (
              <Animated.View style={[styles.soilGroup, { width: fill, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-fill, 0] }) }] }]}>
                <View style={[styles.strip, { width: Math.max(0, fill - END) }]}>
                  {Array.from({ length: Math.max(1, Math.ceil((fill - END) / SOIL.stripWidth)) }, (_, k) => (
                    <Image key={k} source={IMG.soil} style={[styles.stripImg, { left: k * SOIL.stripWidth }]} accessibilityIgnoresInvertColors />
                  ))}
                </View>
                <Image source={IMG.end} style={[styles.end, { left: fill - END - BLEND }]} accessibilityIgnoresInvertColors />
                {sprouts.map((sp, i) => {
                  const v = pops[i]!;
                  return (
                    <Animated.Image
                      key={i}
                      source={sp.art}
                      style={[styles.sprout, {
                        left: sp.x - SP.footX, top: SOIL_TOP + 2 - SP.footY,
                        opacity: v,
                        transform: [
                          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
                          { rotate: sway.interpolate({ inputRange: [0, 1], outputRange: [`${sp.tilt - 2}deg`, `${sp.tilt + 2}deg`] }) },
                        ],
                      }]}
                    />
                  );
                })}
              </Animated.View>
            ) : null}
            <Image source={IMG.frontL} style={styles.capL} accessibilityIgnoresInvertColors />
            <Image source={IMG.frontM} style={[styles.mid, { width: mid }]} resizeMode="stretch" accessibilityIgnoresInvertColors />
            <Image source={IMG.frontR} style={styles.capR} accessibilityIgnoresInvertColors />
          </View>
          <Image source={IMG.cradle} style={[styles.cradle, { left: w * 0.2 - CR.w / 2 }]} accessibilityIgnoresInvertColors />
          <Image source={IMG.cradle} style={[styles.cradle, { left: w * 0.8 - CR.w / 2 }]} accessibilityIgnoresInvertColors />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: TOTAL_H + 4, alignSelf: 'stretch' },
  shadow: { position: 'absolute', top: TOTAL_H - 8, height: 12 },
  jar: { position: 'absolute', left: 0, right: 0, top: 0, height: H, borderRadius: H / 2, overflow: 'hidden' },
  capL: { position: 'absolute', left: 0, top: 0, width: CAP, height: H },
  capR: { position: 'absolute', right: 0, top: 0, width: CAP, height: H },
  mid: { position: 'absolute', left: CAP, top: 0, height: H },
  soilGroup: { position: 'absolute', left: 0, top: 0, height: H },
  strip: { position: 'absolute', left: 0, top: SOIL_TOP, height: SOIL.soilHeight, overflow: 'hidden' },
  stripImg: { position: 'absolute', top: 0, width: SOIL.stripWidth, height: SOIL.soilHeight },
  end: { position: 'absolute', top: SOIL_TOP, width: END + BLEND, height: SOIL.soilHeight },
  sprout: { position: 'absolute', width: SP.w, height: SP.h, transformOrigin: `${(SP.footX / SP.w) * 100}% ${(SP.footY / SP.h) * 100}%` },
  cradle: { position: 'absolute', top: H - CR.lip, width: CR.w, height: CR.h },
});
