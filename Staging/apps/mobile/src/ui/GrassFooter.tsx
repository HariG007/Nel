import { Fragment, memo, useCallback, useRef } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { color as colors, space } from '@nel/shared';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { TAB_BAR_ROOM } from './Screen';
import { TAB_BAR_HEIGHT } from './TabBar';
import { useStill } from './Motion';
import { Txt } from './Text';

const NATIVE = Platform.OS !== 'web';
/** How much of the lawn's foot hides behind the tab bar (its roots fade out over about this much). */
const ROOT_TUCK = 22;
/** The heart in the sign-off line (passed in as the line's {heart}). */
export const HEART = '\u2665';

/** The lawn, rendered by scripts/build-grass.py (keep W and H in step): three layers, far to near. */
const GRASS = {
  width: 440,
  height: 96,
  layers: [
    { src: require('../../assets/garden/grass-back.webp'), sway: 1.2, ms: 3600, shift: 0 },
    { src: require('../../assets/garden/grass-mid.webp'), sway: 2.1, ms: 3000, shift: -17 },
    { src: require('../../assets/garden/grass-front.webp'), sway: 3.2, ms: 2500, shift: -33 },
  ],
} as const;

/**
 * The page's sign-off (after the founder's Instamart reference): two light lines, the wordmark large and soft, one
 * line of what Nel is, where it is made, and a small lawn growing at the very bottom.
 *
 * The lawn is three pre-rendered layers. Each one leans in the breeze from its roots (a skew anchored at the
 * bottom) on its own uneven rhythm, the near grass more than the far, so the wind seems to move through it. The
 * loops run on the native thread only while the screen is in front; Lite mode and Reduce Motion keep it still.
 * Decorative: screen readers read the words, not the lawn.
 *
 * Place it last on a tab screen with `grow`: it takes the bottom of a short page, and its lawn ends just behind the top
 * of the floating tab bar's top edge, so the grass seems to grow up from behind it.
 */
export const GrassFooter = memo(function GrassFooter({ lines, wordmark, tagline, made, testID }: {
  /** Two short lines, light and large ("Touch grass," / "literally."). */
  lines: [string, string];
  /** The wordmark's label for screen readers. */
  wordmark: string;
  tagline: string;
  /** "Grown with ♥ in Bengaluru, India": the ♥ is drawn as the heart icon, wherever the language puts it. */
  made: string;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  // The tab bar floats this far above the screen's bottom; the lawn's (fading) roots tuck just behind its top edge,
  // so most of the grass stands clear above it.
  const lift = Math.max(insets.bottom, space.sm) + space.xs + TAB_BAR_HEIGHT - ROOT_TUCK;
  return (
    <View style={[styles.foot, { marginBottom: lift - TAB_BAR_ROOM }]} testID={testID}>
      <View style={styles.words}>
        <Txt variant="quote" tone="textFaint">{lines[0]}</Txt>
        <Txt variant="quote" tone="textFaint">{lines[1]}</Txt>
        <View style={styles.mark}><Logo height={58} variant="wordmark" mono={colors.textMuted} accessibilityLabel={wordmark} /></View>
        <Txt tone="textMuted">{tagline}</Txt>
        <View style={styles.made} accessible accessibilityLabel={made}>
          {made.split(HEART).map((part, i) => (
            <Fragment key={i}>
              {i > 0 ? <Icon name="heart" size={14} tone="accentText" /> : null}
              {part.trim() ? <Txt variant="small" tone="textMuted">{part.trim()}</Txt> : null}
            </Fragment>
          ))}
        </View>
      </View>
      <Lawn />
    </View>
  );
});

function Lawn() {
  const still = useStill();
  const { width } = useWindowDimensions();
  const sway = useRef(GRASS.layers.map(() => new Animated.Value(0))).current;

  useFocusEffect(
    useCallback(() => {
      if (still) { sway.forEach((v) => v.setValue(0)); return undefined; }
      // An uneven breeze: four leans of different reach and length per cycle, each layer on its own timing.
      const loops = sway.map((v, i) => {
        const ms = GRASS.layers[i]!.ms;
        const lean = (to: number, k: number) => Animated.timing(v, { toValue: to, duration: ms * k, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE });
        return Animated.loop(Animated.sequence([lean(1, 1), lean(-0.55, 0.85), lean(0.75, 1.1), lean(-1, 1.05)]));
      });
      // Staggered starts, so the three layers never lean in step; a timer that has not fired yet is cleared on blur.
      const starts = loops.map((l, i) => setTimeout(() => l.start(), i * 260));
      return () => {
        starts.forEach(clearTimeout);
        loops.forEach((l) => l.stop());
      };
    }, [still, sway]),
  );

  const w = Math.max(GRASS.width, width + 40);
  return (
    <View style={styles.lawn} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="lawn">
      {GRASS.layers.map((l, i) => (
        <Animated.View
          key={i}
          style={[
            styles.layer,
            { left: l.shift, width: w },
            { transform: [{ skewX: sway[i]!.interpolate({ inputRange: [-1, 1], outputRange: [`${-l.sway}deg`, `${l.sway}deg`] }) }] },
          ]}
        >
          <Image source={l.src} style={styles.grass} resizeMode="repeat" fadeDuration={0} accessibilityIgnoresInvertColors />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  foot: { gap: space.lg, marginTop: 'auto', paddingTop: space.xl },
  words: { paddingHorizontal: space.gutter, gap: 2 },
  mark: { marginTop: space.sm, marginBottom: space.xs, alignSelf: 'flex-start' },
  made: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.sm, flexWrap: 'wrap' },
  lawn: { height: GRASS.height, overflow: 'hidden' },
  layer: { position: 'absolute', bottom: 0, height: GRASS.height, transformOrigin: '50% 100%' },
  grass: { width: '100%', height: '100%' },
});
