import { memo, useEffect, useId, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { color as colors } from '@nel/shared';
import { useStill } from './Motion';

/*
 * The streak's living icon (founder, 27 Dec 2026). One shape family, a state for each kind of day:
 *
 *   lit      today is snapped: real fire, three layers breathing at their own pace over a soft glow.
 *   waiting  a streak that needs today's snap: low embers, a small tongue of flame breathing over glowing coals.
 *   frozen   a Freeze covers today: the flame turned to ice, still, with a glint that twinkles at its tip.
 *   paused   a pause day (travel or weather): a drop of water, the garden resting, with a slow ripple below.
 *   out      no streak yet: cold ash, still.
 *
 * Lighting up (waiting to lit, with `ignite`) grows the fire out of the embers with one overshoot and three sparks.
 * Everything is transform and opacity on the native thread. `live={false}` (a calendar cell, an unfocused screen),
 * Lite mode and Reduce Motion draw the same art, still.
 */

export type StreakIconState = 'lit' | 'waiting' | 'frozen' | 'paused' | 'out';

// The art, in a 64 x 64 box; flames stand on y = 60.
const OUT = 'M32 3C36 13 50 21 50 38C50 50.5 42 60 32 60C22 60 14 50.5 14 38C14 30 18 23.5 22.5 19.5C22.5 25.5 25 29.5 28.5 30.5C26.5 21.5 28 11.5 32 3Z';
const IN = 'M33.2 21C36.5 29.5 42.5 33.5 42.5 43C42.5 51 37.5 56.5 32 56.5C26.5 56.5 21.5 51.2 21.5 44.2C21.5 39.2 24.6 35.2 28 33.3C28 37.3 30 40.2 32.3 40.5C31 34.5 31 27.5 33.2 21Z';
const SHEEN = 'M22.5 19.5C18 23.5 14 30 14 38C14 44 16 49 19.5 52.5C18 48 17.6 43.5 18.6 38.5C19.8 32 22.8 27.5 25.6 25C23.6 23.6 22.6 21.6 22.5 19.5Z';
const DROP = 'M32 6C32 6 48.5 25.5 48.5 39.5C48.5 48.6 41.1 56 32 56C22.9 56 15.5 48.6 15.5 39.5C15.5 25.5 32 6 32 6Z';
const DROP_SHINE = 'M24.5 33C22.8 36.8 22.4 40.6 23.6 44C24.2 45.6 26.6 45.2 26.4 43.4C26 40.4 26.6 37.4 27.8 34.6C28.6 32.8 25.4 31.2 24.5 33Z';
const STAR = 'M0 -6C0.5 -1.4 1.4 -0.5 6 0C1.4 0.5 0.5 1.4 0 6C-0.5 1.4 -1.4 0.5 -6 0C-1.4 -0.5 -0.5 -1.4 0 -6Z';
const BASE = '50% 94%';

/** Loops `v` from 0 to 1 over `ms`, forever, on the native thread; returns the stopper. */
function loop(v: Animated.Value, ms: number, delay = 0): Animated.CompositeAnimation {
  v.setValue(0);
  const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.linear, useNativeDriver: true }));
  a.start();
  return a;
}
/** A smooth wave through the given values (first and last equal, so the loop has no seam). */
const wave = (v: Animated.Value, out: number[]) =>
  v.interpolate({ inputRange: out.map((_, i) => i / (out.length - 1)), outputRange: out });
const waveDeg = (v: Animated.Value, out: number[]) =>
  v.interpolate({ inputRange: out.map((_, i) => i / (out.length - 1)), outputRange: out.map((d) => `${d}deg`) });

export const StreakIcon = memo(function StreakIcon({ state, size = 24, live = true, ignite = false, testID }: {
  state: StreakIconState;
  size?: number;
  /** False draws it still (a calendar cell, a screen that is not in view). */
  live?: boolean;
  /** Lighting up plays: the fire grows out of the embers. Only when the state turns to lit with this set. */
  ignite?: boolean;
  testID?: string;
}) {
  const still = useStill() || !live;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const v = useRef({
    outer: new Animated.Value(0), inner: new Animated.Value(0), core: new Animated.Value(0), glow: new Animated.Value(0),
    ember: new Animated.Value(0), twinkle: new Animated.Value(0), bob: new Animated.Value(0),
    lit: new Animated.Value(state === 'lit' ? 1 : 0), spark: new Animated.Value(1),
  }).current;
  const wasLit = useRef(state === 'lit');

  // Lighting up: from the embers to fire, once, when the state turns lit with `ignite`.
  useEffect(() => {
    if (state !== 'lit') { v.lit.setValue(0); wasLit.current = false; return; }
    if (wasLit.current || !ignite || still) { v.lit.setValue(1); v.spark.setValue(1); wasLit.current = true; return; }
    wasLit.current = true;
    v.lit.setValue(0);
    v.spark.setValue(0);
    const a = Animated.parallel([
      Animated.timing(v.lit, { toValue: 1, duration: 560, easing: Easing.bezier(0.3, 1.55, 0.5, 1), useNativeDriver: true }),
      Animated.timing(v.spark, { toValue: 1, duration: 900, delay: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [state, ignite, still, v]);

  // The breathing, only while it is in view and moving is allowed.
  useEffect(() => {
    if (still) return;
    const run: Animated.CompositeAnimation[] = [];
    if (state === 'lit' || state === 'waiting') {
      run.push(loop(v.outer, 1700), loop(v.inner, 1150, 80), loop(v.core, 980, 40), loop(v.glow, 2300), loop(v.ember, 2400));
    } else if (state === 'frozen') {
      run.push(loop(v.twinkle, 3200, 400));
    } else if (state === 'paused') {
      run.push(loop(v.bob, 2800));
    }
    return () => run.forEach((a) => a.stop());
  }, [state, still, v]);

  const box = useMemo(() => ({ width: size, height: size }), [size]);
  const layer = [styles.layer, box];
  const art = (children: ReactNode, extra?: object) => (
    <Animated.View pointerEvents="none" style={[...layer, extra]}>
      <Svg width={size} height={size} viewBox="0 0 64 64">{children}</Svg>
    </Animated.View>
  );

  if (state === 'out') {
    return (
      <View style={box} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {art(<><Path d={OUT} fill={colors.ashOuter} /><Path d={IN} fill={colors.ashInner} /><Ellipse cx={32} cy={49.5} rx={6.2} ry={6.8} fill={colors.ashCore} /></>)}
      </View>
    );
  }

  if (state === 'frozen') {
    return (
      <View style={box} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {art(
          <>
            <Defs>
              <LinearGradient id={`ice${id}`} x1="0" y1="1" x2="0.2" y2="0">
                <Stop offset="0" stopColor={colors.iceDeep} />
                <Stop offset="0.6" stopColor={colors.iceMid} />
                <Stop offset="1" stopColor={colors.iceLight} />
              </LinearGradient>
              <LinearGradient id={`icein${id}`} x1="0" y1="1" x2="0" y2="0">
                <Stop offset="0" stopColor={colors.iceLight} stopOpacity={0.95} />
                <Stop offset="1" stopColor={colors.surface} stopOpacity={0.6} />
              </LinearGradient>
            </Defs>
            <Path d={OUT} fill={`url(#ice${id})`} />
            <Path d={SHEEN} fill={colors.surface} opacity={0.45} />
            <Path d={IN} fill={`url(#icein${id})`} />
            {/* Facets: two thin cuts across the ice. */}
            <Path d="M24 40L32 34L40 41" stroke={colors.surface} strokeOpacity={0.55} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </>,
        )}
        <Animated.View pointerEvents="none" style={[styles.layer, box, {
          opacity: still ? 0.9 : wave(v.twinkle, [0, 0, 1, 0, 0]),
          transform: [{ scale: still ? 1 : wave(v.twinkle, [0.3, 0.3, 1, 0.3, 0.3]) }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64"><Path d={STAR} transform="translate(43 14)" fill={colors.surface} /></Svg>
        </Animated.View>
      </View>
    );
  }

  if (state === 'paused') {
    return (
      <View style={box} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {/* The ripple on the soil under the drop, widening and fading. */}
        <Animated.View pointerEvents="none" style={[styles.layer, box, {
          opacity: still ? 0.5 : wave(v.bob, [0.55, 0.25, 0, 0.55]),
          transform: [{ scaleX: still ? 1 : wave(v.bob, [0.7, 1.15, 1.4, 0.7]) }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64"><Ellipse cx={32} cy={60} rx={11} ry={2.6} fill="none" stroke={colors.dropRipple} strokeWidth={1.6} /></Svg>
        </Animated.View>
        {art(
          <>
            <Defs>
              <LinearGradient id={`drop${id}`} x1="0.3" y1="0" x2="0.6" y2="1">
                <Stop offset="0" stopColor={colors.dropTop} />
                <Stop offset="1" stopColor={colors.dropBottom} />
              </LinearGradient>
            </Defs>
            <Path d={DROP} fill={`url(#drop${id})`} />
            <Path d={DROP_SHINE} fill={colors.surface} opacity={0.75} />
            <Ellipse cx={38.5} cy={47} rx={2.2} ry={1.4} fill={colors.surface} opacity={0.4} />
          </>,
          { transform: [{ translateY: still ? 0 : wave(v.bob, [0, -1.2, 0, 0]) }] },
        )}
      </View>
    );
  }

  // Fire and embers share the base; lighting up crossfades the embers into the fire.
  const fire = v.lit;
  return (
    <View style={box} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* The glow on the air around the fire. */}
      <Animated.View pointerEvents="none" style={[styles.layer, box, {
        opacity: Animated.multiply(fire, still ? 0.9 : wave(v.glow, [0.75, 1, 0.8, 0.75])),
        transform: [{ scale: still ? 1 : wave(v.glow, [1, 1.06, 0.98, 1]) }],
      }]}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <RadialGradient id={`glow${id}`} cx="0.5" cy="0.62" r="0.5">
              <Stop offset="0" stopColor={colors.fireMid} stopOpacity={0.38} />
              <Stop offset="1" stopColor={colors.fireMid} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={32} cy={40} rx={31} ry={27} fill={`url(#glow${id})`} />
        </Svg>
      </Animated.View>

      {/* Embers: coals that glow and a small tongue of flame, fading out as the fire takes over. */}
      <Animated.View pointerEvents="none" style={[styles.layer, box, { opacity: fire.interpolate({ inputRange: [0, 0.45], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
        <Animated.View style={[styles.layer, box, { opacity: still ? 0.9 : wave(v.ember, [0.7, 1, 0.75, 0.7]) }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <RadialGradient id={`bed${id}`} cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0" stopColor={colors.fireMid} />
                <Stop offset="0.55" stopColor={colors.fireRim} />
                <Stop offset="1" stopColor={colors.emberBed} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={32} cy={56} rx={15} ry={5.6} fill={`url(#bed${id})`} />
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.layer, box, {
          transformOrigin: BASE,
          transform: [{ scaleY: still ? 0.5 : wave(v.ember, [0.46, 0.58, 0.5, 0.46]) }, { scaleX: 0.56 }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <LinearGradient id={`emb${id}`} x1="0" y1="1" x2="0" y2="0">
                <Stop offset="0" stopColor={colors.fireRim} />
                <Stop offset="1" stopColor={colors.fireMid} />
              </LinearGradient>
            </Defs>
            <Path d={OUT} fill={`url(#emb${id})`} opacity={0.92} />
            <Path d={IN} fill={colors.fireInner} opacity={0.8} />
          </Svg>
        </Animated.View>
      </Animated.View>

      {/* The fire: grows from its base with one overshoot when it lights. */}
      <Animated.View pointerEvents="none" style={[styles.layer, box, {
        opacity: fire.interpolate({ inputRange: [0, 0.25], outputRange: [0, 1], extrapolate: 'clamp' }),
        transformOrigin: BASE,
        transform: [{ scale: fire.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
      }]}>
        <Animated.View style={[styles.layer, box, {
          transformOrigin: BASE,
          transform: still ? [] : [{ scaleY: wave(v.outer, [1, 1.045, 0.985, 1.02, 1]) }, { rotate: waveDeg(v.outer, [0, -1.6, 1.2, -0.4, 0]) }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <LinearGradient id={`fo${id}`} x1="0" y1="1" x2="0" y2="0">
                <Stop offset="0" stopColor={colors.fireRim} />
                <Stop offset="0.55" stopColor={colors.fireOuter} />
                <Stop offset="1" stopColor={colors.fireMid} />
              </LinearGradient>
              <LinearGradient id={`fh${id}`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={colors.surface} stopOpacity={0.55} />
                <Stop offset="0.6" stopColor={colors.surface} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={OUT} fill={`url(#fo${id})`} />
            <Path d={SHEEN} fill={`url(#fh${id})`} />
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.layer, box, {
          transformOrigin: BASE,
          transform: still ? [] : [{ scaleY: wave(v.inner, [1, 1.08, 0.95, 1]) }, { translateX: wave(v.inner, [0, -0.012 * size, 0.01 * size, 0]) }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <LinearGradient id={`fi${id}`} x1="0" y1="1" x2="0" y2="0">
                <Stop offset="0" stopColor={colors.fireMid} />
                <Stop offset="1" stopColor={colors.fireInner} />
              </LinearGradient>
            </Defs>
            <Path d={IN} fill={`url(#fi${id})`} />
          </Svg>
        </Animated.View>
        <Animated.View style={[styles.layer, box, {
          transformOrigin: BASE,
          transform: still ? [] : [{ scaleX: wave(v.core, [1, 0.9, 1]) }, { scaleY: wave(v.core, [1, 0.94, 1]) }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <RadialGradient id={`fc${id}`} cx="0.5" cy="0.6" r="0.6">
                <Stop offset="0" stopColor={colors.fireCore} />
                <Stop offset="1" stopColor={colors.fireInner} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={32} cy={49.5} rx={6.2} ry={6.8} fill={`url(#fc${id})`} />
          </Svg>
        </Animated.View>
      </Animated.View>

      {/* Three sparks lift off once as it lights. */}
      {[{ x: 0.5, d: 0 }, { x: 0.64, d: 0.14 }, { x: 0.37, d: 0.26 }].map((s, i) => {
        const p = v.spark.interpolate({ inputRange: [s.d, Math.min(1, s.d + 0.6)], outputRange: [0, 1], extrapolate: 'clamp' });
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[styles.spark, {
              left: size * s.x - 1.5, top: size * 0.3,
              opacity: p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
              transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.55] }) }, { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) }],
            }]}
          />
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
  spark: { position: 'absolute', width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.fireInner },
});
