import { Fragment, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, InteractionManager, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { color as colors, space } from '@nel/shared';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { TAB_BAR_ROOM } from './Screen';
import { TAB_BAR_HEIGHT } from './TabBar';
import { useStill } from './Motion';
import { usePrefs } from '../state/prefs';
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
 * The page's sign-off (after the founder's Instamart reference): the wordmark large and soft, one line of what Nel
 * is, where it is made, and a small lawn growing at the very bottom.
 *
 * The lawn is three pre-rendered layers. Each one leans in the breeze from its roots (a skew anchored at the
 * bottom) on its own uneven rhythm, the near grass more than the far, so the wind seems to move through it. The
 * loops run on the native thread only while the screen is in front. It always shows (except in Lite mode); a slow
 * phone, Reduce Motion or Android before 9 keep it still (see Lawn).
 * Decorative: screen readers read the words, not the lawn.
 *
 * Place it last on a tab screen with `grow`: it takes the bottom of a short page, and its lawn ends just behind the top
 * of the floating tab bar's top edge, so the grass seems to grow up from behind it.
 */
export const GrassFooter = memo(function GrassFooter({ wordmark, tagline, made, testID }: {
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

/**
 * Whether this phone draws smoothly enough for the lawn to sway: decided once per session, measured once the screen
 * has settled (after its first interactions), never while it is still mounting. Under about 20 fps the grass stays
 * put. The lawn itself always shows.
 */
let smooth: boolean | null = null;
const PROBE_MS = 600;
const MIN_FRAMES = 12;
/** If a layer has not reported loading by then, show the lawn anyway (images in the app bundle are already there). */
const SHOW_BY_MS = 600;
/** Android before 9 draws large transparent layers slowly: the grass stays put there. */
const OLD_ANDROID = Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version < 28;

/** The phone's verdict on swaying (null while unknown). */
function useSmooth(skip: boolean): boolean | null {
  const [fast, setFast] = useState<boolean | null>(smooth);
  useEffect(() => {
    if (smooth !== null || skip) return undefined;
    let raf = 0;
    let done: ReturnType<typeof setTimeout> | null = null;
    const task = InteractionManager.runAfterInteractions(() => {
      let frames = 0;
      const start = Date.now();
      const tick = () => {
        frames += 1;
        if (Date.now() - start < PROBE_MS) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      done = setTimeout(() => {
        cancelAnimationFrame(raf);
        smooth = frames >= MIN_FRAMES;
        setFast(smooth);
      }, PROBE_MS + 50);
    });
    return () => { task.cancel(); cancelAnimationFrame(raf); if (done) clearTimeout(done); };
  }, [skip]);
  return fast;
}

/**
 * The lawn: always there on the Garden, except in Lite mode (no decoration there). It fades in as its layers arrive;
 * it sways only on a phone that draws smoothly, and stands still with Reduce Motion, on Android before 9, or on a
 * slow phone. A layer that fails to load leaves the space empty and calm.
 */
function Lawn() {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.lawn} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="lawn">
      {lite ? null : <Grass />}
    </View>
  );
}

function Grass() {
  const still = useStill();
  const fast = useSmooth(still || OLD_ANDROID);
  const { width } = useWindowDimensions();
  const sway = useRef(GRASS.layers.map(() => new Animated.Value(0))).current;
  const shown = useRef(new Animated.Value(0)).current;
  const loaded = useRef(0);
  const [state, setState] = useState<'loading' | 'shown' | 'off'>('loading');

  const reveal = useCallback(() => {
    setState((s) => (s === 'loading' ? 'shown' : s));
    Animated.timing(shown, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [shown]);

  // Shown once every layer has loaded, or shortly anyway: a load event that never comes must not hide the lawn.
  useEffect(() => {
    const id = setTimeout(reveal, SHOW_BY_MS);
    return () => clearTimeout(id);
  }, [reveal]);

  const onLoad = useCallback(() => {
    loaded.current += 1;
    if (loaded.current === GRASS.layers.length) reveal();
  }, [reveal]);
  const onError = useCallback(() => setState('off'), []);

  const live = state === 'shown' && !still && !OLD_ANDROID && fast === true;
  useFocusEffect(
    useCallback(() => {
      if (!live) { sway.forEach((v) => v.setValue(0)); return undefined; }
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
    }, [live, sway]),
  );

  if (state === 'off') return null;
  const w = Math.max(GRASS.width, width + 40);
  return (
    <Animated.View style={[styles.fill, { opacity: shown }]} testID={state === 'shown' ? 'lawn-grass' : undefined}>
      {GRASS.layers.map((l, i) => (
        <Animated.View
          key={i}
          style={[
            styles.layer,
            { left: l.shift, width: w },
            { transform: [{ skewX: sway[i]!.interpolate({ inputRange: [-1, 1], outputRange: [`${-l.sway}deg`, `${l.sway}deg`] }) }] },
          ]}
        >
          <Image source={l.src} style={styles.grass} resizeMode="repeat" fadeDuration={0} onLoad={onLoad} onError={onError} accessibilityIgnoresInvertColors />
        </Animated.View>
      ))}
    </Animated.View>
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
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
