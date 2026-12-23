import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { SOIL } from '../lib/photos';
import { useStill } from './Motion';

const NATIVE = Platform.OS !== 'web';

/** The gate and padlock, rendered by scripts/build-gate.py (keep these in step with its sizes, in dp). */
const GATE = {
  src: require('../../assets/garden/gate.webp') as ImageSourcePropType,
  width: 280,
  height: 150,
  /** Where the padlock's shackle hangs from the hasp's ring. */
  ring: { x: 140, y: 95 },
};
const LOCK = { src: require('../../assets/garden/padlock.webp') as ImageSourcePropType, width: 44, height: 58, hang: 9 };
/** The plant's height behind the gate, and how far the gate's feet sink into the soil. */
const ART_H = 178;
const SINK = 14;
/** The tallest the stage is drawn; it scales down to fit narrower spaces. */
const FULL_W = 340;

/**
 * A locked plant on its page or sheet (founder, 23 Dec 2026): the plant stands in its soil behind a closed wooden
 * garden gate, and a brass padlock hangs on the gate's hasp. The plant shows over and between the pickets, so it is
 * clearly there, just not open yet.
 *
 * Pre-rendered art (gate, padlock, the soil bed): a few small images and two native animations, so it costs no more
 * than a photo. The padlock swings once as the stage appears and again when tapped (with a light tap of haptics);
 * Lite mode and Reduce Motion keep it still. The whole stage is one image to screen readers, named by `label`.
 */
export const LockedStage = memo(function LockedStage({ art, artRatio, label, testID }: {
  art: ImageSourcePropType;
  /** Width over height of the art. */
  artRatio: number;
  label: string;
  testID?: string;
}) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const [w, setW] = useState(0);
  const swing = useRef(new Animated.Value(0)).current;
  const shown = useRef(new Animated.Value(still ? 1 : 0)).current;

  const k = w > 0 ? Math.min(1, w / FULL_W) : 0;
  const soilW = SOIL.width * k;
  const soilH = SOIL.height * k;
  const footFromBottom = (SOIL.height - SOIL.footY) * k;       // where the plant and the gate stand
  const artH = ART_H * k;
  const artW = artH * artRatio;
  const gateW = GATE.width * k;
  const gateH = GATE.height * k;
  const gateBottom = footFromBottom - SINK * k;                  // its feet go into the soil, under its front lip
  const height = Math.round(footFromBottom + artH + 6 * k);
  const gateTop = height - gateBottom - gateH;
  const lockW = LOCK.width * k;
  const lockH = LOCK.height * k;

  const play = (amp: number) => {
    if (still) return;
    swing.stopAnimation();
    swing.setValue(amp);
    Animated.spring(swing, { toValue: 0, tension: 140, friction: 4.5, useNativeDriver: NATIVE }).start();
  };

  useEffect(() => {
    if (!w) return undefined;
    if (still) { shown.setValue(1); return undefined; }
    Animated.timing(shown, { toValue: 1, duration: 360, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: NATIVE }).start();
    const id = setTimeout(() => play(1), 280);
    return () => { clearTimeout(id); swing.stopAnimation(); };
  }, [w > 0, still]); // eslint-disable-line react-hooks/exhaustive-deps

  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== w) setW(next);
  };

  return (
    <Pressable
      onLayout={onLayout}
      onPress={() => { tapFeedback('light', lite); play(0.8); }}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.stage, { height: w ? height : 220 }]}
      testID={testID}
    >
      {w ? (
        <Animated.View style={[styles.fill, { opacity: shown }]}>
          <Image source={SOIL.bed} style={[styles.abs, { width: soilW, height: soilH, bottom: 0, left: (w - soilW) / 2 }]} resizeMode="stretch" fadeDuration={0} accessibilityIgnoresInvertColors />
          <Image source={art} style={[styles.abs, { width: artW, height: artH, bottom: footFromBottom, left: (w - artW) / 2 }]} resizeMode="contain" fadeDuration={0} accessibilityIgnoresInvertColors />
          <Image source={GATE.src} style={[styles.abs, { width: gateW, height: gateH, bottom: gateBottom, left: (w - gateW) / 2 }]} resizeMode="stretch" fadeDuration={0} testID="locked-gate" accessibilityIgnoresInvertColors />
          <Image source={SOIL.front} style={[styles.abs, { width: soilW, height: soilH, bottom: 0, left: (w - soilW) / 2 }]} resizeMode="stretch" fadeDuration={0} accessibilityIgnoresInvertColors />
          <Animated.View
            style={[
              styles.abs,
              {
                width: lockW,
                height: lockH,
                left: (w - gateW) / 2 + GATE.ring.x * k - lockW / 2,
                top: gateTop + (GATE.ring.y - LOCK.hang) * k,
                transformOrigin: `50% ${(LOCK.hang / LOCK.height) * 100}%`,
                transform: [{ rotate: swing.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) }],
              },
            ]}
            testID="locked-padlock"
          >
            <Image source={LOCK.src} style={styles.lock} resizeMode="stretch" fadeDuration={0} accessibilityIgnoresInvertColors />
          </Animated.View>
        </Animated.View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  stage: { alignSelf: 'stretch' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  abs: { position: 'absolute' },
  lock: { width: '100%', height: '100%' },
});
