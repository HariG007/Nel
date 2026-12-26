import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { color as colors } from '@nel/shared';
import { useStill } from './Motion';
import { Txt } from './Text';
import { LEAF_PATH, LOGO_BOX } from './logoGeometry';
import { BAR_BOX, BASELINE, E_PATH, LEAF_STEM, NOTCH_PATH, N_PATH, RISE, SPLASH_PILL_H, SPLASH_PILL_W } from './splashGeometry';

/*
 * The opening moment, once per cold start (founder's pick "Rise", 26 Dec 2026). It starts on the native launch image
 * (the empty pill at 176 pt, same place, same beige), so the hand-off from the system splash is invisible:
 *
 *   n, e and the l rise up through an invisible baseline one after another, like a shoot breaking the soil;
 *   the leaf opens from its stem with one soft overshoot; the tagline settles in under the pill;
 *   a single glint runs up the l and ends in a small flare at its tip; then it all eases away to the app.
 *
 * About 2.2 seconds; a tap skips it. Every movement is a transform or an opacity on the native thread, started in one
 * go, so it keeps running while the app mounts underneath. Lite mode and Reduce Motion: the finished logo and tagline
 * show for a moment, then fade.
 */

const K = SPLASH_PILL_W / LOGO_BOX.width;      // pill units to points
const UP = Easing.bezier(0.2, 0.8, 0.2, 1);     // the rise: quick out of the soil, long soft landing
const OUT = Easing.bezier(0.23, 1, 0.32, 1);
const POP = Easing.bezier(0.3, 1.6, 0.5, 1);    // the leaf's one overshoot
const SWEEP = Easing.bezier(0.45, 0, 0.55, 1);

// Timeline, in ms from the first frame.
const N_AT = 120, E_AT = 200, L_AT = 280, RISE_MS = 700;
const LEAF_AT = 780, LEAF_MS = 500;
const TAG_AT = 900, TAG_MS = 520;
const GLINT_AT = 980, GLINT_MS = 520;
const FLARE_AT = 1300, FLARE_MS = 480;
const EXIT_GAP = 80, EXIT_MS = 380;
const STILL_HOLD = 700;

const BAR = { left: BAR_BOX.x * K, top: BAR_BOX.y * K, width: BAR_BOX.width * K, height: BAR_BOX.height * K };
// The glint and flare keep their proportions to the logo at any size (designed at 220 pt).
const S = SPLASH_PILL_W / 220;
const GLINT_H = Math.round(30 * S);
const FLARE = Math.round(22 * S);
/** The notch patch's width in pill units: the bar plus the overhang past its right edge (NOTCH_PATH runs 20 past it). */
const NOTCH_W = BAR_BOX.width + 20;

export const LaunchSplash = memo(function LaunchSplash({ tagline, onDone }: { tagline: string; onDone: () => void }) {
  const still = useStill();
  const { width: winW } = useWindowDimensions();
  const v = useRef({
    n: new Animated.Value(0), e: new Animated.Value(0), l: new Animated.Value(0),
    leaf: new Animated.Value(0), tag: new Animated.Value(0), glint: new Animated.Value(0), flare: new Animated.Value(0),
    exit: new Animated.Value(0),
  }).current;
  const done = useRef(onDone);
  done.current = onDone;
  const leaving = useRef(false);
  const intro = useRef<Animated.CompositeAnimation | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ends exactly once, whether by itself, by a tap or by unmounting.
  const leave = (fast: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    intro.current?.stop();
    Animated.timing(v.exit, { toValue: 1, duration: fast ? 200 : EXIT_MS, easing: OUT, useNativeDriver: true })
      .start(() => done.current());
  };

  useEffect(() => {
    if (still) {
      for (const k of ['n', 'e', 'l', 'leaf', 'tag'] as const) v[k].setValue(1);
      timer.current = setTimeout(() => leave(true), STILL_HOLD);
      return () => { if (timer.current) clearTimeout(timer.current); };
    }
    const at = (value: Animated.Value, delay: number, duration: number, easing: (t: number) => number) =>
      Animated.timing(value, { toValue: 1, delay, duration, easing, useNativeDriver: true });
    const a = Animated.parallel([
      at(v.n, N_AT, RISE_MS, UP), at(v.e, E_AT, RISE_MS, UP), at(v.l, L_AT, RISE_MS, UP),
      at(v.leaf, LEAF_AT, LEAF_MS, POP),
      at(v.tag, TAG_AT, TAG_MS, OUT),
      at(v.glint, GLINT_AT, GLINT_MS, SWEEP),
      at(v.flare, FLARE_AT, FLARE_MS, Easing.linear),
    ]);
    intro.current = a;
    a.start(({ finished }) => {
      if (!finished) return;
      timer.current = setTimeout(() => leave(false), EXIT_GAP);
    });
    return () => { a.stop(); if (timer.current) clearTimeout(timer.current); };
  }, [still]); // eslint-disable-line react-hooks/exhaustive-deps

  const rise = (x: Animated.Value) => ({ transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: [RISE * K, 0] }) }] });
  const tagW = Math.min(winW - 48, 340);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.page, {
        opacity: v.exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{ scale: v.exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }],
      }]}
      testID="launch-splash"
    >
      <Pressable style={styles.center} onPress={() => leave(true)} accessibilityRole="button" accessibilityLabel={`Nel. ${tagline}`}>
        <View style={styles.pill} pointerEvents="none">
          {/* The baseline the letters rise through: everything below it is soil. */}
          <View style={styles.window}>
            <Animated.View style={[styles.fill, rise(v.n)]}>
              <Svg width={SPLASH_PILL_W} height={SPLASH_PILL_H} viewBox={`0 0 ${LOGO_BOX.width} ${LOGO_BOX.height}`}>
                <Path d={N_PATH} fill={colors.logoInk} />
              </Svg>
            </Animated.View>
            <Animated.View style={[styles.fill, rise(v.e)]}>
              <Svg width={SPLASH_PILL_W} height={SPLASH_PILL_H} viewBox={`0 0 ${LOGO_BOX.width} ${LOGO_BOX.height}`}>
                <Path d={E_PATH} fill={colors.logoInk} fillRule="evenodd" />
              </Svg>
            </Animated.View>
            {/* The l: a green bar with the glint running up inside it, then the leaf's notch painted back over both. The
                patch sits outside the bar's clip and overhangs its right edge, so no sliver of green can show through
                the notch however the bar's edge rounds to pixels. Both rise together. */}
            <Animated.View style={[styles.l, rise(v.l)]}>
              <View style={styles.bar}>
              <Animated.View style={[styles.glint, {
                transform: [
                  { translateY: v.glint.interpolate({ inputRange: [0, 1], outputRange: [BAR.height + GLINT_H, -GLINT_H * 2] }) },
                  { rotate: '-24deg' },
                ],
              }]}>
                <LinearGradient colors={[colors.clear, colors.splashGlint, colors.clear]} style={styles.cover} />
              </Animated.View>
              </View>
              <Svg style={styles.notch} width={NOTCH_W * K} height={BAR.height} viewBox={`${BAR_BOX.x} ${BAR_BOX.y} ${NOTCH_W} ${BAR_BOX.height}`}>
                <Path d={NOTCH_PATH} fill={colors.logoPill} />
              </Svg>
            </Animated.View>
          </View>
          {/* The leaf opens from its stem. */}
          <Animated.View style={[styles.fill, styles.leaf, {
            opacity: v.leaf.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ scale: v.leaf.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
          }]}>
            <Svg width={SPLASH_PILL_W} height={SPLASH_PILL_H} viewBox={`0 0 ${LOGO_BOX.width} ${LOGO_BOX.height}`}>
              <Path d={LEAF_PATH} fill={colors.logoGreen} />
            </Svg>
          </Animated.View>
          {/* Where the glint leaves the l: a small four-point flare at its tip. */}
          <Animated.View style={[styles.flare, {
            opacity: v.flare.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] }),
            transform: [
              { scale: v.flare.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.2, 1, 0.5] }) },
              { rotate: v.flare.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '60deg'] }) },
            ],
          }]}>
            <View style={styles.halo} />
            <View style={styles.ray} />
            <View style={[styles.ray, styles.rayX]} />
            <View style={styles.core} />
          </Animated.View>
          <Animated.View style={[styles.tag, { width: tagW, left: (SPLASH_PILL_W - tagW) / 2 }, {
            opacity: v.tag,
            transform: [{ translateY: v.tag.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }]}>
            <Txt variant="body" tone="textMuted" align="center">{tagline}</Txt>
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
});

const abs = { position: 'absolute' as const, left: 0, top: 0 };
const styles = StyleSheet.create({
  page: { backgroundColor: colors.splash, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Exactly the native launch image: the empty pill at 220 pt, centred on the same beige.
  pill: { width: SPLASH_PILL_W, height: SPLASH_PILL_H, borderRadius: SPLASH_PILL_H / 2, backgroundColor: colors.logoPill },
  window: { ...abs, width: SPLASH_PILL_W, height: BASELINE * K, overflow: 'hidden' },
  fill: { ...abs, width: SPLASH_PILL_W, height: SPLASH_PILL_H },
  cover: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  l: { position: 'absolute', left: BAR.left, top: BAR.top, width: BAR.width, height: BAR.height },
  bar: { position: 'absolute', left: 0, top: 0, width: BAR.width, height: BAR.height, backgroundColor: colors.logoGreen, overflow: 'hidden' },
  notch: { position: 'absolute', left: 0, top: 0 },
  glint: { position: 'absolute', left: -BAR.width, top: 0, width: BAR.width * 3, height: GLINT_H },
  leaf: { transformOrigin: `${(LEAF_STEM.x * K).toFixed(2)}px ${(LEAF_STEM.y * K).toFixed(2)}px` },
  flare: { position: 'absolute', width: FLARE, height: FLARE, left: BAR.left + BAR.width / 2 - FLARE / 2, top: BAR.top + 3 * S - FLARE / 2, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: Math.round(12 * S), height: Math.round(12 * S), borderRadius: Math.round(12 * S) / 2, backgroundColor: colors.splashGlint, opacity: 0.5 },
  ray: { position: 'absolute', width: 2, height: FLARE, borderRadius: 1, backgroundColor: colors.surface },
  rayX: { transform: [{ rotate: '90deg' }] },
  core: { width: Math.round(5 * S), height: Math.round(5 * S), borderRadius: Math.round(5 * S) / 2, backgroundColor: colors.surface },
  tag: { position: 'absolute', top: SPLASH_PILL_H + 20 },
});
