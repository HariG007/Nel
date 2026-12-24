import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { SOIL } from './soilGeometry';

/**
 * The Level sheet's soil trough (founder's pick, 24 Dec 2026): a clear glass jar on its side, as wide as the sheet,
 * resting on two teak cradles, filled with soil (its whole height) up to your XP. All of it is art from
 * scripts/build-soil-trough.py: the jar's back and front glass in three slices each (the middle stretches), the soil
 * strip and its sloped end, the cradles and the shadow.
 *
 * Motion, native driver only: when the sheet opens the soil slides in to its level, once. Lite mode and Reduce
 * Motion show it filled.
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
};
const H = SOIL.jar;
const SOIL_TOP = H - SOIL.soilHeight;
const END = SOIL.endWidth;
const BLEND = SOIL.endBlend;
const CAP = SOIL.glassEnd;
const CR = SOIL.cradle;
const TOTAL_H = H + CR.h - CR.lip;

export function SoilTrough({ progress, accessibilityLabel }: { progress: number; accessibilityLabel: string }) {
  const lite = usePrefs((p) => p.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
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
  const slide = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (!fill) return;
    if (still) { slide.setValue(1); return; }
    slide.setValue(0);
    const anim = Animated.timing(slide, { toValue: 1, duration: 720, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [fill, still, slide]);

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
  cradle: { position: 'absolute', top: H - CR.lip, width: CR.w, height: CR.h },
});
