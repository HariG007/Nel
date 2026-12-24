import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';
import { color as colors, shadow } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { LOCKED_PAD, SOIL } from '../lib/photos';
import { Icon } from './Icon';
import { useStill } from './Motion';

const NATIVE = Platform.OS !== 'web';

/** The plant's height on the stage, and the widest the stage is drawn; it scales down to fit narrower spaces. */
const ART_H = 178;
const FULL_W = 340;

/**
 * The lock on a locked plant (founder, 24 Dec 2026, replacing the gate and padlock): one frosted disc with a lock,
 * sitting over the softened picture. `shake` changes to give it a small wobble (it appears, or someone taps).
 */
export const LockBadge = memo(function LockBadge({ size = 56, shake = 0, testID }: { size?: number; shake?: number; testID?: string }) {
  const still = useStill();
  const wob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still || !shake) return;
    wob.stopAnimation();
    wob.setValue(1);
    Animated.spring(wob, { toValue: 0, tension: 160, friction: 4.2, useNativeDriver: NATIVE }).start();
  }, [shake, still, wob]);
  return (
    <Animated.View
      pointerEvents="none"
      testID={testID}
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2 },
        { transform: [{ rotate: wob.interpolate({ inputRange: [-1, 1], outputRange: ['-12deg', '12deg'] }) }, { scale: wob.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.96, 1, 1.06] }) }] },
      ]}
    >
      <Icon name="lock-closed" size={Math.round(size * 0.4)} tone="text" />
    </Animated.View>
  );
});

/**
 * A locked plant on its page or sheet: the plant stands in its soil, softly blurred, with the lock over it. It is
 * clearly there, just not open yet. Pre-rendered art and one native animation (the lock wobbles as the stage
 * appears and when tapped, with a light tap of haptics); Lite mode and Reduce Motion keep it still. The whole
 * stage is one image to screen readers, named by `label`.
 */
export const LockedStage = memo(function LockedStage({ art, artRatio, label, testID }: {
  /** The plant's locked cut (photos.ts plantArtLocked): pre-blurred, padded by LOCKED_PAD. */
  art: ImageSourcePropType;
  /** Width over height of the art. */
  artRatio: number;
  label: string;
  testID?: string;
}) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const [w, setW] = useState(0);
  const [shake, setShake] = useState(0);
  const shown = useRef(new Animated.Value(still ? 1 : 0)).current;

  const k = w > 0 ? Math.min(1, w / FULL_W) : 0;
  const soilW = SOIL.width * k;
  const soilH = SOIL.height * k;
  const footFromBottom = (SOIL.height - SOIL.footY) * k;
  const artH = ART_H * k;
  const artW = Math.min(artH * artRatio, w);
  const height = Math.round(footFromBottom + artH + 6 * k);
  const pad = artH * LOCKED_PAD;

  useEffect(() => {
    if (!w) return undefined;
    if (still) { shown.setValue(1); return undefined; }
    Animated.timing(shown, { toValue: 1, duration: 360, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: NATIVE }).start();
    const id = setTimeout(() => setShake((n) => n + 1), 300);
    return () => clearTimeout(id);
  }, [w > 0, still]); // eslint-disable-line react-hooks/exhaustive-deps

  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== w) setW(next);
  };
  const lock = Math.round(56 * Math.max(0.8, k));

  return (
    <Pressable
      onLayout={onLayout}
      onPress={() => { tapFeedback('light', lite); setShake((n) => n + 1); }}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.stage, { height: w ? height : 220 }]}
      testID={testID}
    >
      {w ? (
        <Animated.View style={[styles.fill, { opacity: shown }]}>
          <Image source={SOIL.bed} style={[styles.abs, { width: soilW, height: soilH, bottom: 0, left: (w - soilW) / 2 }]} resizeMode="stretch" fadeDuration={0} accessibilityIgnoresInvertColors />
          <Image source={art} style={[styles.abs, styles.soft, { width: artW + pad * 2, height: artH + pad * 2, bottom: footFromBottom - pad, left: (w - artW) / 2 - pad }]} resizeMode="stretch" fadeDuration={0} testID="locked-art" accessibilityIgnoresInvertColors />
          <Image source={SOIL.front} style={[styles.abs, { width: soilW, height: soilH, bottom: 0, left: (w - soilW) / 2 }]} resizeMode="stretch" fadeDuration={0} accessibilityIgnoresInvertColors />
          <View style={[styles.abs, { left: (w - lock) / 2, bottom: footFromBottom + artH * 0.42 - lock / 2 }]}>
            <LockBadge size={lock} shake={shake} testID="locked-lock" />
          </View>
        </Animated.View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  stage: { alignSelf: 'stretch' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  abs: { position: 'absolute' },
  soft: { opacity: 0.85 },
  badge: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.frost, borderWidth: 1, borderColor: colors.glassEdge, ...shadow.raised },
});
