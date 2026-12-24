import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { selectFeedback } from '../lib/haptics';
import { color as colors, space } from '@nel/shared';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { TAB_BAR_ROOM } from './Screen';
import { useStill } from './Motion';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';

const NATIVE = Platform.OS !== 'web';
/** The heart in the sign-off line (passed in as the line's {heart}). */
export const HEART = '\u2665';

/** The lawn, rendered by scripts/build-grass.py (keep W and H in step): three layers, far to near. */
const GRASS = {
  width: 440,
  height: 210,
  layers: [
    // root: the middle of the band the layer's blades grow from (dp above the foot); each layer bends from there.
    // sway: degrees of lean at full wind. stiffness and damping: each layer's own spring (the near blades are
    // longer and softer, so they lean further and wobble longer). lag: how long the gust takes to reach it.
    { src: require('../../assets/garden/grass-back.webp'), sway: 3.2, stiffness: 46, damping: 5.2, lag: 240, shift: 0, root: 91 },
    { src: require('../../assets/garden/grass-mid.webp'), sway: 5.2, stiffness: 36, damping: 4.2, lag: 120, shift: -17, root: 51 },
    { src: require('../../assets/garden/grass-front.webp'), sway: 7.6, stiffness: 28, damping: 3.4, lag: 0, shift: -33, root: 18 },
  ],
} as const;

/**
 * The page's sign-off (after the founder's Instamart reference): the wordmark large and soft, one line of what Nel
 * is, where it is made, and a small lawn growing at the very bottom.
 *
 * The lawn is three pre-rendered layers. Each one leans in the breeze from its roots (a skew anchored at the
 * bottom) as a spring pushed by gusts of uneven strength, so it overshoots, wobbles and settles like real blades, the
 * near grass longer and softer than the far, and the far grass a beat later, so the wind seems to move through it.
 * Brushing it sideways with a finger bends it and lets it swing back (founder, 24 Dec 2026). The springs run on the
 * native thread and the wind only while the screen is in front. It always shows (except in Lite mode); a slow
 * phone, Reduce Motion or Android before 9 keep it still (see Lawn).
 * Decorative: screen readers read the words, not the lawn.
 *
 * Place it last on a tab screen with `grow`: it takes the bottom of a short page, and its lawn is a whole field that
 * runs from the very bottom of the screen (behind and under the floating tab bar) up to the tips, with no gap below.
 * The sway is a skew from each layer's own roots (so its feet stay put and its tips travel), the breeze from the left.
 */
export const GrassFooter = memo(function GrassFooter({ wordmark, tagline, made, testID }: {
  /** The wordmark's label for screen readers. */
  wordmark: string;
  tagline: string;
  /** "Grown with ♥ in Bengaluru, India": the ♥ is drawn as the heart icon, wherever the language puts it. */
  made: string;
  testID?: string;
}) {
  return (
    // The field ends at the page's own end: the room a tab screen keeps for the tab bar is filled with grass.
    <View style={[styles.foot, { marginBottom: -TAB_BAR_ROOM }]} testID={testID}>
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
 * has settled (SETTLE_MS after the lawn appears), never while it is still mounting. Under about 20 fps the grass stays
 * put. The lawn itself always shows.
 */
let smooth: boolean | null = null;
const PROBE_MS = 600;
const SETTLE_MS = 1500;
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
    const wait = setTimeout(() => {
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
    }, SETTLE_MS);
    return () => { clearTimeout(wait); cancelAnimationFrame(raf); if (done) clearTimeout(done); };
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
    <View style={styles.lawn} pointerEvents="box-none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="lawn">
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
  const lite = usePrefs((s) => s.lite);
  // While a finger brushes the grass the wind waits; it picks up again a moment after the finger lets go.
  const touching = useRef(false);
  const windAt = useRef(0);
  const lastPush = useRef(0);
  const liveRef = useRef({ live, lite });
  liveRef.current = { live, lite };

  /** Each layer springs towards a lean (1 is a full gust from the left), the far grass a beat after the near. */
  const lean = useCallback((to: number, velocity = 0, soft = 1) => {
    sway.forEach((v, i) => {
      const l = GRASS.layers[i]!;
      const go = () => Animated.spring(v, { toValue: to, velocity, stiffness: l.stiffness * soft, damping: l.damping, mass: 1, useNativeDriver: NATIVE }).start();
      if (l.lag) setTimeout(go, l.lag); else go();
    });
  }, [sway]);

  // The wind: gusts of uneven strength and length, now and then a lull or a breath from the other side. Each gust is a
  // spring target, so the grass overshoots, wobbles and settles like real blades; only the timer runs on the JS side.
  useFocusEffect(
    useCallback(() => {
      if (!live) { sway.forEach((v) => { v.stopAnimation(); v.setValue(0); }); return undefined; }
      let timer: ReturnType<typeof setTimeout>;
      const gust = () => {
        if (!touching.current && Date.now() >= windAt.current) {
          const r = Math.random();
          const to = r < 0.62 ? 0.45 + Math.random() * 0.55 : r < 0.88 ? Math.random() * 0.18 : -(0.15 + Math.random() * 0.2);
          lean(to, 0, 0.8 + Math.random() * 0.5);
        }
        timer = setTimeout(gust, 1300 + Math.random() * 1900);
      };
      timer = setTimeout(gust, 400);
      return () => {
        clearTimeout(timer);
        sway.forEach((v) => v.stopAnimation());
      };
    }, [live, sway, lean]),
  );

  // A brush of the finger sideways bends the grass that way, and letting go flings it back with the finger's speed
  // (it swings past upright and settles). Only a sideways move counts, so the page still scrolls up and down.
  const brush = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-10, 10])
    .failOffsetY([-14, 14])
    .onStart(() => { touching.current = true; if (liveRef.current.live) selectFeedback(liveRef.current.lite); })
    .onUpdate((e) => {
      if (!liveRef.current.live) return;
      const now = Date.now();
      if (now - lastPush.current < 50) return;   // a new target 20 times a second is plenty
      lastPush.current = now;
      // Wind from the left is a positive lean; a finger moving right pushes the tips right.
      const to = Math.max(-1.6, Math.min(1.6, e.translationX / 110));
      sway.forEach((v, i) => Animated.spring(v, { toValue: to * (0.55 + i * 0.25), stiffness: 180, damping: 16, mass: 1, useNativeDriver: NATIVE }).start());
    })
    .onFinalize((e) => {
      touching.current = false;
      windAt.current = Date.now() + 1400;
      if (!liveRef.current.live) return;
      const fling = Math.max(-6, Math.min(6, (e.velocityX ?? 0) / 260));
      sway.forEach((v, i) => {
        const l = GRASS.layers[i]!;
        Animated.spring(v, { toValue: 0, velocity: fling * (0.6 + i * 0.25), stiffness: l.stiffness * 1.4, damping: l.damping * 0.9, mass: 1, useNativeDriver: NATIVE }).start();
      });
    }), [sway]);

  if (state === 'off') return null;
  const w = Math.max(GRASS.width, width + 40);
  return (
    <GestureDetector gesture={brush}>
    <Animated.View style={[styles.fill, { opacity: shown }]} testID={state === 'shown' ? 'lawn-grass' : undefined}>
      {GRASS.layers.map((l, i) => (
        <Animated.View
          key={i}
          style={[
            styles.layer,
            { left: l.shift, width: w, transformOrigin: `50% ${((1 - l.root / GRASS.height) * 100).toFixed(1)}%` },
            { transform: [{ skewX: sway[i]!.interpolate({ inputRange: [-1.8, 1.8], outputRange: [`${l.sway * 1.8}deg`, `${-l.sway * 1.8}deg`], extrapolate: 'clamp' }) }] },
          ]}
        >
          <Image source={l.src} style={styles.grass} resizeMode="repeat" fadeDuration={0} onLoad={onLoad} onError={onError} accessibilityIgnoresInvertColors />
        </Animated.View>
      ))}
    </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  foot: { gap: space.lg, marginTop: 'auto', paddingTop: space.xl },
  words: { paddingHorizontal: space.gutter, gap: 2 },
  mark: { marginTop: space.sm, marginBottom: space.xs, alignSelf: 'flex-start' },
  made: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.sm, flexWrap: 'wrap' },
  lawn: { height: GRASS.height, overflow: 'hidden' },
  layer: { position: 'absolute', bottom: 0, height: GRASS.height },
  grass: { width: '100%', height: '100%' },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
});
