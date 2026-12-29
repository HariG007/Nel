import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, PixelRatio, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color as colors } from '@nel/shared';
import { useStill } from './Motion';

/*
 * The streak's living icon (founder, 27 Dec 2026, after his campfire reference). A campfire, and a state for each
 * kind of day:
 *
 *   lit      today is snapped: a real campfire. Two crossed logs on a bed of coals, and the clay three-flame fire
 *            brought to life (scripts/fire/clay.c): a round body with a tall middle tongue and one on each shoulder,
 *            melted together and shaded like clay; the base stays planted while each tip sways, leans and reaches on
 *            its own beat, ripples climb the edges with the rising gas, droplets pinch off the tips and rise, the inner
 *            flame follows a beat behind and the white-hot core flickers; sparks born at the tips rise on the draught,
 *            twinkle and cool from white-yellow to red. A seamless 2 s loop of 48 frames, played by stepping one sprite
 *            sheet on the native thread (no JS per frame), plus a few embers that float free on longer clocks so the fire
 *            never visibly repeats. A soft glow, and at large sizes a wisp of smoke. The logs are real wood: bark and its
 *            grain, a knot, charring where the fire sits, cracks that glow with the coals, sawn ends with their rings.
 *   waiting  a streak that needs today's snap: the same logs, coals breathing and a low, flickering flame (its own loop).
 *   frozen   a Freeze covers today: the flame turned to ice, still, with a glint that twinkles at its tip.
 *   paused   a pause day (travel, weather, rest after a harvest): a drop of water with a slow ripple below.
 *   out      no streak yet: cold grey logs under a cold flame.
 *
 * Lighting up (waiting to lit, with `ignite`) grows the fire out of the coals with one overshoot. Every movement is a
 * transform or an opacity on the native thread, from looping progress values. `live={false}`, Lite mode and Reduce
 * Motion draw one still frame of the same fire. `bare` drops the glow, free embers and smoke (a calendar cell).
 */

export type StreakIconState = 'lit' | 'waiting' | 'frozen' | 'paused' | 'out';

// The art, in a 64 x 64 box. The fire stands on the logs at y = 54.
const BODY = 'M32 54C20.5 54 13.2 46.2 14 36.4C14.7 28.4 19.6 23.2 21.8 16C25 21.6 25.4 26.4 27.2 28.6C27 20 29.8 12 33 4C36.4 12.6 41.2 19.4 41.4 27.6C43 24.6 43.8 21.2 44 18C49 24.6 51 31.2 50.2 38.4C49.2 47.4 43 54 32 54Z';
const INNER = 'M32 54C25.2 54 21 49.2 21 43C21 37.2 24.8 33.4 27 28.4C29 33 29.2 36 31 37.4C31.2 31.2 33.2 26.2 36.2 21.4C39.4 28.4 43 34 43 42C43 49 38.2 54 32 54Z';
const ICE = 'M32 3C36 13 50 21 50 38C50 50.5 42 60 32 60C22 60 14 50.5 14 38C14 30 18 23.5 22.5 19.5C22.5 25.5 25 29.5 28.5 30.5C26.5 21.5 28 11.5 32 3Z';
const ICE_IN = 'M33.2 21C36.5 29.5 42.5 33.5 42.5 43C42.5 51 37.5 56.5 32 56.5C26.5 56.5 21.5 51.2 21.5 44.2C21.5 39.2 24.6 35.2 28 33.3C28 37.3 30 40.2 32.3 40.5C31 34.5 31 27.5 33.2 21Z';
const SHEEN = 'M22.5 19.5C18 23.5 14 30 14 38C14 44 16 49 19.5 52.5C18 48 17.6 43.5 18.6 38.5C19.8 32 22.8 27.5 25.6 25C23.6 23.6 22.6 21.6 22.5 19.5Z';
const DROP = 'M32 6C32 6 48.5 25.5 48.5 39.5C48.5 48.6 41.1 56 32 56C22.9 56 15.5 48.6 15.5 39.5C15.5 25.5 32 6 32 6Z';
const DROP_SHINE = 'M24.5 33C22.8 36.8 22.4 40.6 23.6 44C24.2 45.6 26.6 45.2 26.4 43.4C26 40.4 26.6 37.4 27.8 34.6C28.6 32.8 25.4 31.2 24.5 33Z';
const STAR = 'M0 -6C0.5 -1.4 1.4 -0.5 6 0C1.4 0.5 0.5 1.4 0 6C-0.5 1.4 -1.4 0.5 -6 0C-1.4 -0.5 -0.5 -1.4 0 -6Z';
/**
 * A log, lying left to right with its sawn end on the right (the other log is the mirror image). Bark that is not
 * quite straight, rounded where it disappears, cut flat at the end that shows its growth rings.
 */
const LOG = 'M15.5 53.5C22 53 30 53.6 38 53.2C43 53 47 53.3 49.5 53.5L49.5 60.1C44 60.4 36 59.9 28 60.3C22 60.5 18 60.2 15.5 60.1C13.6 60.1 12.6 58.6 12.6 56.8C12.6 55 13.6 53.5 15.5 53.5Z';
const GRAIN = ['M17 55C24 54.6 31 55.2 39 54.8C43 54.6 46 54.9 48 55.1', 'M16 58.3C23 58.7 31 58.1 38 58.5C42 58.7 45 58.4 48 58.6', 'M22 56.8C27 56.5 33 57 40 56.7'];
const LOG_TOP = 'M16 53.9C24 53.5 32 54 40 53.6C44 53.4 47 53.6 49 53.8';
const CRACKS = ['M27.5 54.3L29.6 55L31.4 54.5L33.6 55.1', 'M35.5 54.6L37.2 55.2'];
/** The logs cross over the coals: one as drawn, raised to the right; one mirrored, raised to the left. */
const LOG_A = 'rotate(-13 32 57)';
const LOG_B = 'rotate(13 32 57) translate(64 0) scale(-1 1)';
/** How far a waiting fire (a low flame on its logs) sits up in its box, so it is centred like a full one. */
const WAIT_LIFT = 0.1;
/** Where the flame stands, as a transform origin: the middle of the logs' top. */
const BASE = '50% 84%';

/**
 * The flame's sprite sheets (scripts/build-fire.py; keep in step). A frame covers x 8..56 and y -12..64 of the 64 box,
 * so sparks can rise above the logs' box. `s` frames are 84 px wide, `l` 132 px: the small one up to 120 device px of
 * box (a 36 pt pill at 3x, anything at 2x), so a small icon never decodes the big sheet.
 */
const FIRE = {
  x: 8 / 64, y: -12 / 64, w: 48 / 64, h: 76 / 64,
  lit: {
    s: require('../../assets/fire/lit-s.webp') as ImageSourcePropType,
    l: require('../../assets/fire/lit-l.webp') as ImageSourcePropType,
    still: require('../../assets/fire/lit-still.webp') as ImageSourcePropType,
    frames: 48, cols: 8, rows: 6, ms: 2000,
  },
  low: {
    s: require('../../assets/fire/low-s.webp') as ImageSourcePropType,
    l: require('../../assets/fire/low-l.webp') as ImageSourcePropType,
    still: require('../../assets/fire/low-still.webp') as ImageSourcePropType,
    frames: 24, cols: 6, rows: 4, ms: 1000,
  },
} as const;
const EMBER = require('../../assets/fire/ember.webp') as ImageSourcePropType;
/** Embers that float free of the loop on their own clocks: where they leave, how far they drift, their size. */
const EMBERS = [
  { x: 0.5, dx: -0.16, d: 0.17, ms: 3100, phase: 0.15 },
  { x: 0.56, dx: 0.18, d: 0.15, ms: 4300, phase: 0.6 },
  { x: 0.45, dx: 0.06, d: 0.13, ms: 3700, phase: 0.85 },
] as const;

/** A held step for each frame of a loop: frame i from i / n until just before (i + 1) / n. */
export function frameSteps(n: number, at: (i: number) => number): { inputRange: number[]; outputRange: number[]; extrapolate: 'clamp' } {
  const count = Math.max(1, Math.floor(n));
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i < count; i++) {
    inputRange.push(i / count, (i + 1) / count - 1e-4);
    outputRange.push(at(i), at(i));
  }
  return { inputRange, outputRange, extrapolate: 'clamp' };
}

/**
 * The flame itself: one sprite sheet, stepped frame by frame by moving the image inside a clipped window, on the native
 * thread. Until the sheet has decoded, its first frame shows (a tiny image), so it never flashes empty. Still: that
 * frame alone, nothing loaded or running.
 */
const FlameSprite = memo(function FlameSprite({ kind, size, run }: { kind: 'lit' | 'low'; size: number; run: boolean }) {
  const f = FIRE[kind];
  const big = PixelRatio.get() * size > 120;
  const fw = size * FIRE.w;
  const fh = size * FIRE.h;
  const frame = { position: 'absolute' as const, left: size * FIRE.x, top: size * FIRE.y, width: fw, height: fh };
  const p = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!run) return undefined;
    p.setValue(0);
    const a = Animated.loop(Animated.timing(p, { toValue: 1, duration: f.ms, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [run, p, f.ms]);
  const move = useMemo(() => ({
    x: p.interpolate(frameSteps(f.frames, (i) => -(i % f.cols) * fw)),
    y: p.interpolate(frameSteps(f.frames, (i) => -Math.floor(i / f.cols) * fh)),
  }), [p, f.frames, f.cols, fw, fh]);
  const still = <Image source={f.still} style={frame} fadeDuration={0} resizeMode="stretch" />;
  if (!run) return still;
  return (
    <>
      {ready ? null : still}
      <View style={[frame, styles.clip, !ready && styles.hidden]}>
        <Animated.Image
          source={big ? f.l : f.s}
          fadeDuration={0}
          resizeMode="stretch"
          onLoad={() => setReady(true)}
          style={{ width: fw * f.cols, height: fh * f.rows, transform: [{ translateX: move.x }, { translateY: move.y }] }}
        />
      </View>
    </>
  );
});

/** Loops `v` from 0 to 1 over `ms`, forever, on the native thread. */
function loop(v: Animated.Value, ms: number): Animated.CompositeAnimation {
  v.setValue(0);
  const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
  a.start();
  return a;
}
/** A smooth wave through the given values over one loop (first and last equal, so the loop has no seam). */
const wave = (v: Animated.Value, out: number[]) =>
  v.interpolate({ inputRange: out.map((_, i) => i / (out.length - 1)), outputRange: out });
/** The value of keyframes `out` at times `at`, at time t (linear between them). */
function valueAt(at: readonly number[], out: readonly number[], t: number): number {
  for (let i = 1; i < at.length; i++) {
    if (t <= at[i]!) {
      const a = at[i - 1]!;
      const b = at[i]!;
      const k = b === a ? 0 : (t - a) / (b - a);
      return out[i - 1]! + (out[i]! - out[i - 1]!) * k;
    }
  }
  return out[out.length - 1]!;
}

/**
 * The same life, started `phase` of the way through: the keyframes shifted round the loop, with the value at the seam
 * worked out, so several tongues on their own clocks each live at their own moment.
 */
function phasedFrames(at: readonly number[], out: readonly number[], phase: number): { inputRange: number[]; outputRange: number[] } {
  const ph = ((phase % 1) + 1) % 1;
  if (ph === 0) return { inputRange: [...at], outputRange: [...out] };
  const seam = valueAt(at, out, ph);
  const after = at.map((t, i) => ({ t: t - ph, y: out[i]! })).filter((p) => p.t > 0);
  const before = at.map((t, i) => ({ t: t - ph + 1, y: out[i]! })).filter((p) => p.t < 1 && p.t > 0);
  const pts = [{ t: 0, y: seam }, ...after, ...before, { t: 1, y: seam }].sort((a, b) => a.t - b.t);
  // Where the life ends and starts again on the same moment, keep both a hair apart: an instant jump, while unseen.
  for (let i = 1; i < pts.length; i++) if (pts[i]!.t - pts[i - 1]!.t <= 1e-6) pts[i]!.t = pts[i - 1]!.t + 1e-4;
  return { inputRange: pts.map((p) => p.t), outputRange: pts.map((p) => p.y) };
}
const phased = (v: Animated.Value, at: readonly number[], out: readonly number[], phase: number) =>
  v.interpolate({ ...phasedFrames(at, out, phase), extrapolate: 'clamp' });

export const StreakIcon = memo(function StreakIcon({ state, size = 24, live = true, ignite = false, bare = false, testID }: {
  state: StreakIconState;
  size?: number;
  /** False draws it still (a calendar cell, a screen that is not in view). */
  live?: boolean;
  /** Lighting up plays: the fire grows out of the coals. Only when the state turns to lit with this set. */
  ignite?: boolean;
  /** No glow, sparks or smoke: for a calendar cell. */
  bare?: boolean;
  testID?: string;
}) {
  const still = useStill() || !live;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const v = useRef({
    glow: new Animated.Value(0), embers: EMBERS.map(() => new Animated.Value(0)), smoke: new Animated.Value(0),
    coals: new Animated.Value(0), twinkle: new Animated.Value(0), bob: new Animated.Value(0),
    lit: new Animated.Value(state === 'lit' ? 1 : 0),
  }).current;
  // The low flame stays while a waiting fire lights up, then goes, so a burning fire runs one sheet only.
  const [igniting, setIgniting] = useState(false);
  const wasLit = useRef(state === 'lit');
  // Smoke only where there is room above the fire (a big fire, not one inside a card row).
  const big = size >= 64;
  /** Free embers: none in a small icon (the sheet's own sparks are enough), two in the pill, three bigger. */
  const emberCount = bare ? 0 : size >= 56 ? 3 : size >= 32 ? 2 : 0;

  // Lighting up: from the coals to fire, once, when the state turns lit with `ignite`.
  useEffect(() => {
    if (state !== 'lit') { v.lit.setValue(0); wasLit.current = false; setIgniting(false); return; }
    if (wasLit.current || !ignite || still) { v.lit.setValue(1); wasLit.current = true; setIgniting(false); return; }
    wasLit.current = true;
    v.lit.setValue(0);
    setIgniting(true);
    const a = Animated.timing(v.lit, { toValue: 1, duration: 620, easing: Easing.bezier(0.3, 1.5, 0.5, 1), useNativeDriver: true });
    a.start(() => setIgniting(false));
    return () => a.stop();
  }, [state, ignite, still, v]);

  // The fire's life, only while it is in view and moving is allowed.
  useEffect(() => {
    if (still) return undefined;
    const run: Animated.CompositeAnimation[] = [];
    if (state === 'lit' || state === 'waiting') {
      run.push(loop(v.glow, 2600), loop(v.coals, 2400));
      if (state === 'lit') {
        EMBERS.forEach((e, i) => { if (i < emberCount) run.push(loop(v.embers[i]!, e.ms)); });
        if (!bare && big) run.push(loop(v.smoke, 4200));
      }
    } else if (state === 'frozen') {
      run.push(loop(v.twinkle, 3200));
    } else if (state === 'paused') {
      run.push(loop(v.bob, 2800));
    }
    return () => run.forEach((a) => a.stop());
  }, [state, still, bare, big, emberCount, v]);

  const box = useMemo(() => ({ width: size, height: size }), [size]);
  const art = (children: ReactNode, extra?: object) => (
    <Animated.View pointerEvents="none" style={[styles.layer, box, extra]}>
      <Svg width={size} height={size} viewBox="0 0 64 64">{children}</Svg>
    </Animated.View>
  );
  const hide = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

  if (state === 'frozen') {
    return (
      <View style={box} testID={testID} {...hide}>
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
            <Path d={ICE} fill={`url(#ice${id})`} />
            <Path d={SHEEN} fill={colors.surface} opacity={0.45} />
            <Path d={ICE_IN} fill={`url(#icein${id})`} />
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
      <View style={box} testID={testID} {...hide}>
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

  const cold = state === 'out';
  // Real wood: bark shaded from its top to its underside, its grain, a knot, charring where the fire sits, and a sawn
  // end with its growth rings. Cold logs are the same wood in ash.
  const bark = cold ? [colors.ashLogEnd, colors.ashLog, colors.ashOuter] : [colors.barkLight, colors.barkMid, colors.barkDark];
  const end = cold ? colors.ashLogEnd : colors.woodEnd;
  const ring = cold ? colors.ashOuter : colors.woodRing;
  const log = (key: string, transform: string) => (
    <G key={key} transform={transform}>
      <Path d={LOG} fill={`url(#bark${id})`} />
      {cold ? null : <Path d={LOG} fill={`url(#char${id})`} />}
      <Path d={LOG_TOP} stroke={end} strokeOpacity={0.35} strokeWidth={0.6} fill="none" strokeLinecap="round" />
      {GRAIN.map((d, i) => <Path key={i} d={d} stroke={bark[2]} strokeOpacity={0.55} strokeWidth={0.45} fill="none" strokeLinecap="round" />)}
      <Ellipse cx={21} cy={57.4} rx={1.2} ry={0.75} fill={bark[2]} />
      <Ellipse cx={21} cy={57.4} rx={0.5} ry={0.3} fill={ring} />
      <Ellipse cx={49.5} cy={56.8} rx={2.3} ry={3.35} fill={end} stroke={bark[2]} strokeWidth={0.7} />
      <Ellipse cx={49.5} cy={56.8} rx={1.5} ry={2.25} fill="none" stroke={ring} strokeWidth={0.45} />
      <Ellipse cx={49.5} cy={56.8} rx={0.75} ry={1.15} fill="none" stroke={ring} strokeWidth={0.45} />
      <Ellipse cx={49.5} cy={56.8} rx={0.3} ry={0.36} fill={ring} />
      <Path d="M49.5 56.8L50.9 55.1" stroke={ring} strokeWidth={0.4} strokeLinecap="round" />
    </G>
  );
  const logs = (
    <>
      <Defs>
        <LinearGradient id={`bark${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={bark[0]} />
          <Stop offset="0.55" stopColor={bark[1]} />
          <Stop offset="1" stopColor={bark[2]} />
        </LinearGradient>
        <LinearGradient id={`char${id}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={colors.char} stopOpacity={0} />
          <Stop offset="0.35" stopColor={colors.char} stopOpacity={0.5} />
          <Stop offset="0.62" stopColor={colors.char} stopOpacity={0.68} />
          <Stop offset="0.9" stopColor={colors.char} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {log('b', LOG_B)}
      {log('a', LOG_A)}
    </>
  );
  // The cracks along the logs' tops, glowing with the coals.
  const cracks = (
    <>
      {[LOG_B, LOG_A].map((tr) => (
        <G key={tr} transform={tr}>
          {CRACKS.map((d, i) => <Path key={i} d={d} stroke={colors.emberCrack} strokeWidth={0.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
        </G>
      ))}
    </>
  );

  if (cold) {
    return (
      <View style={box} testID={testID} {...hide}>
        {art(<><Path d={BODY} fill={colors.ashOuter} /><Path d={INNER} fill={colors.ashInner} /><Ellipse cx={32} cy={45.5} rx={7} ry={6.5} fill={colors.ashCore} />{logs}</>)}
      </View>
    );
  }

  const fire = v.lit;
  const showLow = state === 'waiting' || igniting;
  return (
    <View style={box} testID={testID} {...hide}>
      {/* Centred whatever it shows: a waiting fire (a low flame) sits higher in its box, and settles as it lights. */}
      <Animated.View style={[styles.layer, box, { transform: [{ translateY: fire.interpolate({ inputRange: [0, 1], outputRange: [-WAIT_LIFT * size, 0], extrapolate: 'clamp' }) }] }]}>
      {/* Smoke, at large sizes: a soft wisp that rises, drifts and thins. */}
      {!bare && big && !still ? (
        <Animated.View pointerEvents="none" style={[styles.layer, box, {
          opacity: Animated.multiply(fire, wave(v.smoke, [0, 0.5, 0.25, 0])),
          transform: [
            { translateY: v.smoke.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.2, -size * 0.75] }) },
            { translateX: v.smoke.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.06] }) },
            { scale: v.smoke.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.25] }) },
          ],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <RadialGradient id={`smk${id}`} cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0" stopColor={colors.smoke} />
                <Stop offset="1" stopColor={colors.smoke} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={32} cy={20} rx={13} ry={18} fill={`url(#smk${id})`} />
          </Svg>
        </Animated.View>
      ) : null}

      {/* The glow on the air around the fire. */}
      {!bare ? (
        <Animated.View pointerEvents="none" style={[styles.layer, box, {
          opacity: Animated.multiply(fire.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1], extrapolate: 'clamp' }), still ? 0.9 : wave(v.glow, [0.85, 1, 0.9, 0.85])),
          transform: [{ scale: still ? 1.3 : wave(v.glow, [1.3, 1.39, 1.26, 1.3]) }],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 64 64">
            <Defs>
              <RadialGradient id={`glow${id}`} cx="0.5" cy="0.62" r="0.5">
                <Stop offset="0" stopColor={colors.fireMid} stopOpacity={0.42} />
                <Stop offset="0.55" stopColor={colors.fireOuter} stopOpacity={0.16} />
                <Stop offset="1" stopColor={colors.fireOuter} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {/* Inside its box on every side, so the glow fades to nothing before any edge. */}
            <Ellipse cx={32} cy={36} rx={31} ry={27.5} fill={`url(#glow${id})`} />
          </Svg>
        </Animated.View>
      ) : null}

      {/* The coals, breathing, and the logs. */}
      <Animated.View pointerEvents="none" style={[styles.layer, box, { opacity: still ? 0.95 : wave(v.coals, [0.75, 1, 0.8, 0.75]) }]}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <RadialGradient id={`bed${id}`} cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor={colors.fireBed} />
              <Stop offset="0.6" stopColor={colors.fireRim} stopOpacity={0.7} />
              <Stop offset="1" stopColor={colors.fireRim} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={32} cy={55} rx={18} ry={5} fill={`url(#bed${id})`} />
        </Svg>
      </Animated.View>
      {art(logs)}
      <Animated.View pointerEvents="none" style={[styles.layer, box, { opacity: still ? 0.9 : wave(v.coals, [0.55, 1, 0.65, 0.55]) }]}>
        <Svg width={size} height={size} viewBox="0 0 64 64">{cracks}</Svg>
      </Animated.View>

      {/* Waiting: the low flame on the coals, fading as the fire takes over. */}
      {showLow ? (
        <Animated.View pointerEvents="none" style={[styles.layer, box, { opacity: fire.interpolate({ inputRange: [0, 0.45], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
          <FlameSprite kind="low" size={size} run={!still} />
        </Animated.View>
      ) : null}

      {/* The fire: grows from the logs with one overshoot when it lights. */}
      {state === 'lit' ? (
        <Animated.View pointerEvents="none" style={[styles.layer, box, {
          opacity: fire.interpolate({ inputRange: [0, 0.25], outputRange: [0, 1], extrapolate: 'clamp' }),
          transformOrigin: BASE,
          transform: [{ scale: fire.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        }]} testID={testID ? `${testID}-flame` : undefined}>
          <FlameSprite kind="lit" size={size} run={!still} />
        </Animated.View>
      ) : null}

      {/* Embers that float free of the loop: rise off the flame's tips on a drifting path, twinkling, each on its own clock. */}
      {state === 'lit' && !still ? <View pointerEvents="none" style={[styles.layer, box]}>{EMBERS.map((e, i) => {
        if (i >= emberCount) return null;
        const p = v.embers[i]!;
        const d = Math.max(5, size * e.d);
        return (
          <Animated.Image
            key={`e${i}`}
            source={EMBER}
            fadeDuration={0}
            style={[styles.layer, {
              width: d, height: d, left: size * e.x - d / 2, top: size * 0.3 - d / 2,
              opacity: Animated.multiply(fire, phased(p, [0, 0.1, 0.3, 0.45, 0.6, 0.8, 1], [0, 1, 0.55, 1, 0.4, 0.8, 0], e.phase)),
              transform: [
                { translateX: phased(p, [0, 0.35, 0.7, 1], [0, e.dx * size * 0.6, e.dx * size * 0.4, e.dx * size], e.phase) },
                { translateY: phased(p, [0, 1], [0, -size * 0.55], e.phase) },
                { scale: phased(p, [0, 0.5, 1], [1, 0.8, 0.35], e.phase) },
              ],
            }]}
          />
        );
      })}</View> : null}
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, top: 0 },
  clip: { overflow: 'hidden' },
  hidden: { opacity: 0 },
});
