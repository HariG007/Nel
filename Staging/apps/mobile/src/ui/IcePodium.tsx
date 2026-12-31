import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { useAppActive } from '../lib/live';
import { tapFeedback } from '../lib/haptics';
import { Icon } from './Icon';
import { Txt } from './Text';
import { ICE } from './iceGeometry';

/**
 * The streak podium of ice (founder's pick, 24 Dec 2026): your three longest streaks stand on clear ice blocks
 * with snow caps, the current one marked "Now". Art from scripts/build-ice-podium.py: each block is a body and an
 * overlay, so its number sits inside the ice.
 *
 * Motion, all on the native driver: snow falls in three depths with a slow sway, melt drops form under the caps,
 * slide down in short stops and starts leaving a faint wet line and ripple on the floor, a band of light crosses a
 * block now and then, and small glints twinkle. A tap presses the block, sweeps the light across it, makes it glint
 * and shakes a drop loose. It all stops while the screen is hidden or the app is in the background; Lite mode and
 * Reduce Motion show a still scene.
 */

type Place = 1 | 2 | 3;

const IMG = {
  1: { body: require('../../assets/ice/block-1-body.webp'), over: require('../../assets/ice/block-1-over.webp') },
  2: { body: require('../../assets/ice/block-2-body.webp'), over: require('../../assets/ice/block-2-over.webp') },
  3: { body: require('../../assets/ice/block-3-body.webp'), over: require('../../assets/ice/block-3-over.webp') },
  // The streak page's pair (pick F): wider, lower blocks that fill the card.
  wide: {
    1: { body: require('../../assets/ice/wide-1-body.webp'), over: require('../../assets/ice/wide-1-over.webp') },
    2: { body: require('../../assets/ice/wide-2-body.webp'), over: require('../../assets/ice/wide-2-over.webp') },
  },
  frost: require('../../assets/ice/frost.webp'),
  flake: require('../../assets/ice/flake.webp'),
  flakeSoft: require('../../assets/ice/flake-soft.webp'),
  drop: require('../../assets/ice/drop.webp'),
  glint: require('../../assets/ice/glint.webp'),
  sweep: require('../../assets/ice/sweep.webp'),
};

/** Left to right: second, first, third. */
const COLUMNS: Place[] = [2, 1, 3];
const GAP = 4;
const FACE_W = ICE.blocks[1].faceWidth;
const ROW_W = 3 * FACE_W + 2 * GAP;
const TOP = 12;      // above the labels
const LABEL = 18;    // the "Now", "Best" line above each block
const FLOOR = 16;    // below the blocks
const SPR = ICE.sprites;
const WIDE_FACE = ICE.wide[1].faceWidth;
const PAIR_GAP = 10;   // between the pair's blocks
const PAIR_SIDE = 12;  // from the panel's edges to the pair
const PAIR_FLOOR = 12;

type Geo = { w: number; h: number; faceLeft: number; faceWidth: number; faceTop: number; faceHeight: number; capBottom: number };
/** The art and its geometry: the tall podium blocks, or the pair's wide ones (places 1 and 2 only). */
function geoOf(place: Place, wide: boolean): Geo { return wide && place !== 3 ? ICE.wide[place] : ICE.blocks[place]; }
function artOf(place: Place, wide: boolean) { return wide && place !== 3 ? IMG.wide[place] : IMG[place]; }

export interface IceSpot {
  place: Place;
  days: number;
  /** "Now", "Best" or the month the run ended. */
  label: string;
  now: boolean;
  accessibilityLabel: string;
  /** Pair layout: nothing stands here yet, so an empty outline with its label. */
  ghost?: boolean;
}

/** A small seeded random, so the snow falls the same way on every render. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * `three` (default): up to three runs, second / first / third left to right. `pair` (the streak page, founder 31 Dec
 * 2026): exactly the spots given, left to right (Now, then Best), each on the block of its place, a little larger.
 */
export function IcePodium({ spots, testID, layout = 'three', head }: {
  spots: IceSpot[]; testID?: string; layout?: 'three' | 'pair';
  /** Pair only: a line at the top of the ice (pick F: "3 days to a new best" and its dots). */
  head?: ReactNode;
}) {
  const lite = usePrefs((p) => p.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const active = useAppActive();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const still = lite || reduceMotion;
  const running = !still && focused && active;

  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width));
  const pair = layout === 'pair';
  const [headH, setHeadH] = useState(0);
  const cols = pair ? Math.max(1, Math.min(2, spots.length)) : 3;
  // The pair fills the panel, edge to edge (pick F); the podium keeps its size and centres.
  const faceW = pair ? WIDE_FACE : FACE_W;
  const gap = pair ? PAIR_GAP : GAP;
  const rowW = cols * faceW + (cols - 1) * gap;
  const s = w ? (pair ? Math.max(0.6, Math.min(cols === 1 ? 1 : 1.3, (w - 2 * PAIR_SIDE) / rowW)) : Math.min(1, (w - 2 * space.sm) / rowW)) : 1;
  const tallGeo = pair ? ICE.wide[1] : ICE.blocks[1];
  const tall = (tallGeo.faceTop + tallGeo.faceHeight) * s;
  const floorH = pair ? PAIR_FLOOR : FLOOR;
  const top = pair && head ? headH : TOP;
  const base = top + LABEL + tall;                 // where the blocks stand
  const height = base + floorH;
  const rowLeft = (w - rowW * s) / 2;
  const bySpot = new Map(spots.map((x) => [x.place, x]));

  return (
    <View style={[styles.panel, { height }]} onLayout={onLayout} testID={testID}>
      <LinearGradient colors={[colors.icePanelTop, colors.icePanel]} style={[StyleSheet.absoluteFill, { bottom: floorH }]} />
      <LinearGradient colors={[colors.iceFloor, colors.iceFloorLow]} style={[styles.floor, { top: base, height: floorH }]} />
      {pair && head ? (
        <View style={styles.head} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h > 0 && h !== headH) setHeadH(h); }}>{head}</View>
      ) : null}
      {w ? (
        <>
          <Snow width={w} height={height} running={running} still={still} depth="far" />
          {pair
            ? spots.slice(0, 2).map((spot, i) => {
              const left = rowLeft + i * (faceW + gap) * s;
              return spot.ghost
                ? <Ghost key={`g${i}`} place={spot.place} s={s} left={left} base={base} label={spot.label} wide />
                : <Block key={spot.place} spot={spot} s={s} left={left} base={base} running={running} still={still} lite={lite} wide />;
            })
            : COLUMNS.map((place, i) => {
              const spot = bySpot.get(place);
              const left = rowLeft + i * (FACE_W + GAP) * s;
              return spot ? (
                <Block key={place} spot={spot} s={s} left={left} base={base} running={running} still={still} lite={lite} />
              ) : (
                <Ghost key={place} place={place} s={s} left={left} base={base} />
              );
            })}
          <Snow width={w} height={height} running={running} still={still} depth="near" />
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image source={IMG.frost} style={styles.frost} resizeMode="cover" accessibilityIgnoresInvertColors />
          </View>
        </>
      ) : null}
    </View>
  );
}

/** An empty place (fewer than three runs so far): a faint dashed outline where its block will stand. */
function Ghost({ place, s, left, base, label, wide = false }: { place: Place; s: number; left: number; base: number; label?: string; wide?: boolean }) {
  const g = geoOf(place, wide);
  const h = g.faceHeight * s;
  const fw = g.faceWidth * s;
  return (
    <>
      {label ? (
        <View style={[styles.label, { left, width: fw, top: base - h - LABEL - 2 }]} pointerEvents="none">
          <Txt variant="caption" tone="textMuted" numberOfLines={1}>{label}</Txt>
        </View>
      ) : null}
      <View style={[styles.ghost, { left, top: base - h, width: fw, height: h, borderRadius: 6 * s }]} pointerEvents="none" />
    </>
  );
}

/** The streak's mark on the ice card: the flame on a small frosted ice disc. */
export function IceBadge({ size = 42 }: { size?: number }) {
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={[colors.surface, colors.icePanel, colors.iceFace]} start={{ x: 0.2, y: 0.1 }} end={{ x: 0.85, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.badgeShine, { left: size * 0.2, top: size * 0.16, width: size * 0.26, height: size * 0.12, borderRadius: size * 0.06 }]} />
      <Icon name="flame" size={Math.round(size * 0.5)} tone="accent" />
    </View>
  );
}

// ── One block ──────────────────────────────────────────────────────────────────────────────────────────────

function Block({ spot, s, left, base, running, still, lite, wide = false }: {
  spot: IceSpot; s: number; left: number; base: number; running: boolean; still: boolean; lite: boolean; wide?: boolean;
}) {
  const g = geoOf(spot.place, wide);
  const art = artOf(spot.place, wide);
  const imgW = g.w * s, imgH = g.h * s;
  const top = base - (g.faceTop + g.faceHeight) * s;
  const x = left - g.faceLeft * s;
  const press = useRef(new Animated.Value(1)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const tapSweep = useRef(new Animated.Value(0)).current;
  const glint = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const lane = useRef<DropLaneHandle>(null);

  // A band of light now and then, a different moment for each block.
  useEffect(() => {
    if (!running) return;
    const lead = { 1: 1400, 2: 3800, 3: 6200 }[spot.place];
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      Animated.delay(lead),
      Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.bezier(0.45, 0.05, 0.25, 1), useNativeDriver: true }),
      Animated.delay(8000 - lead),
    ]));
    const tw = Animated.loop(Animated.sequence([
      Animated.delay(900 + spot.place * 700),
      Animated.timing(glint, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(glint, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(3600),
    ]));
    loop.start();
    tw.start();
    return () => { loop.stop(); tw.stop(); };
  }, [running, spot.place, sweep, glint]);

  const onIn = () => {
    if (still) return;
    Animated.timing(press, { toValue: 0.97, duration: 110, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  };
  const onOut = () => {
    if (!still) Animated.spring(press, { toValue: 1, useNativeDriver: true, tension: 260, friction: 7 }).start();
  };
  const onTap = () => {
    tapFeedback('light', lite);
    if (still) return;
    tapSweep.setValue(0);
    burst.setValue(0);
    Animated.parallel([
      Animated.timing(tapSweep, { toValue: 1, duration: 850, easing: Easing.bezier(0.45, 0.05, 0.25, 1), useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(burst, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(burst, { toValue: 0, duration: 480, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    ]).start();
    lane.current?.kick();
  };

  // The face under the snow cap: where the light sweeps and the drops run.
  const faceL = g.faceLeft * s, faceT = g.capBottom * s, faceW = g.faceWidth * s;
  const faceH = (g.faceTop + g.faceHeight - g.capBottom) * s;
  const bandW = SPR.sweep[0] * s;
  const across = (v: Animated.Value) => v.interpolate({ inputRange: [0, 1], outputRange: [-bandW * 1.4, faceW + bandW * 0.4] });
  const numSize = (wide ? 40 : 34) * s;
  const glintSize = SPR.glint[0] * s;
  const glintStyle = (v: Animated.Value, k: number) => ({
    opacity: v,
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, k] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '25deg'] }) }],
  });

  return (
    <>
      <View style={[styles.label, { left: x, width: imgW, top: top - LABEL + 4 * s }]} pointerEvents="none">
        {spot.now ? <Icon name="flame" size={12} tone="accentText" /> : null}
        <Txt variant="caption" tone={spot.now ? 'accentText' : 'textMuted'} numberOfLines={1}>{spot.label}</Txt>
      </View>
      <Pressable
        onPressIn={onIn}
        onPressOut={onOut}
        onPress={onTap}
        accessibilityRole="image"
        accessibilityLabel={spot.accessibilityLabel}
        style={{ position: 'absolute', left: x, top, width: imgW, height: imgH }}
        testID={`ice-${spot.place}`}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: press }], transformOrigin: '50% 100%' }]}>
          <Image source={art.body} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          {/* The number is centred on the ice's front by a row as wide as the front (no letter spacing, which pushed
              it off centre on Android), and sits a little below the middle, under the snow. */}
          <View style={[styles.numberRow, { left: faceL, width: faceW, top: (g.faceTop + g.faceHeight * 0.56) * s - numSize * 0.6, height: numSize * 1.2 }]} pointerEvents="none">
            <Txt
              variant="h1"
              tone="iceNumber"
              fixed
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.number, { fontSize: numSize, lineHeight: numSize * 1.2, letterSpacing: 0 }]}
            >
              {String(spot.days)}
            </Txt>
          </View>
          <Image source={art.over} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
          <View style={{ position: 'absolute', left: faceL, top: faceT, width: faceW, height: faceH, borderRadius: 5 * s, overflow: 'hidden' }} pointerEvents="none">
            {!still ? (
              <>
                <Animated.Image source={IMG.sweep} style={[styles.sweep, { width: bandW, height: faceH * 1.5, top: -faceH * 0.25, transform: [{ translateX: across(sweep) }, { rotate: '16deg' }] }]} />
                <Animated.Image source={IMG.sweep} style={[styles.sweep, { width: bandW, height: faceH * 1.5, top: -faceH * 0.25, transform: [{ translateX: across(tapSweep) }, { rotate: '16deg' }] }]} />
              </>
            ) : null}
          </View>
          {!still ? (
            <>
              <Animated.Image source={IMG.glint} style={[styles.glint, { width: glintSize, height: glintSize, left: faceL + 6 * s, top: faceT + 4 * s }, glintStyle(glint, 1)]} />
              <Animated.Image source={IMG.glint} style={[styles.glint, { width: glintSize, height: glintSize, left: faceL + faceW - 14 * s, top: faceT - 10 * s }, glintStyle(burst, 1.3)]} />
              <Animated.Image source={IMG.glint} style={[styles.glint, { width: glintSize * 0.7, height: glintSize * 0.7, left: faceL + faceW * 0.42, top: faceT + faceH * 0.2 }, glintStyle(burst, 1)]} />
              <DropLane ref={lane} running={running} faceLeft={faceL} faceTop={faceT} faceWidth={faceW} faceHeight={faceH} s={s} seed={spot.place * 97} />
            </>
          ) : null}
        </Animated.View>
      </Pressable>
    </>
  );
}

// ── Melt drops ─────────────────────────────────────────────────────────────────────────────────────────────

interface DropLaneHandle { kick: () => void }

/**
 * One drop at a time on a block's face: it swells under the snow, slides down in short stops and starts, leaves a
 * faint wet line that fades, and makes a small ripple where it meets the floor. The next one comes a few seconds
 * later; a tap starts one at once.
 */
const DropLane = forwardRef<DropLaneHandle, {
  running: boolean; faceLeft: number; faceTop: number; faceWidth: number; faceHeight: number; s: number; seed: number;
}>(function DropLane({ running, faceLeft, faceTop, faceWidth, faceHeight, s, seed }, ref) {
  const rnd = useMemo(() => seeded(seed), [seed]);
  const x = useRef(new Animated.Value(faceWidth / 2)).current;
  const y = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(0)).current;
  const wet = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const live = useRef(running);
  live.current = running;

  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const start = useCallback(() => {
    clear();
    if (!live.current || busy.current) return;
    busy.current = true;
    x.setValue(10 * s + rnd() * Math.max(1, faceWidth - 20 * s));
    y.setValue(0); grow.setValue(0); wet.setValue(0); ripple.setValue(0);
    // Stick and slip: a few quick slides with pauses between, so it moves like water, not a ball.
    const steps: Animated.CompositeAnimation[] = [
      Animated.parallel([
        Animated.timing(grow, { toValue: 1, duration: 900 + rnd() * 500, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(wet, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]),
    ];
    let at = 0;
    while (at < 1) {
      const next = Math.min(1, at + 0.16 + rnd() * 0.3);
      steps.push(Animated.timing(y, { toValue: next, duration: (next - at) * faceHeight * (9 + rnd() * 6), easing: Easing.out(Easing.quad), useNativeDriver: true }));
      if (next < 1) steps.push(Animated.delay(220 + rnd() * 900));
      at = next;
    }
    steps.push(Animated.parallel([
      Animated.timing(grow, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(ripple, { toValue: 1, duration: 950, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(wet, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    anim.current = Animated.sequence(steps);
    anim.current.start(({ finished }) => {
      busy.current = false;
      anim.current = null;
      if (finished && live.current) timer.current = setTimeout(start, 2400 + rnd() * 4200);
    });
  }, [faceHeight, faceWidth, grow, ripple, rnd, s, wet, x, y]);

  useImperativeHandle(ref, () => ({ kick: start }), [start]);

  useEffect(() => {
    if (!running) return;
    timer.current = setTimeout(start, 700 + rnd() * 2600);
    return () => {
      clear();
      anim.current?.stop();
      busy.current = false;
    };
  }, [running, start, rnd]);

  const dropW = SPR.drop[0] * s, dropH = SPR.drop[1] * s;
  const travel = faceHeight - dropH * 0.4;
  const drop = y.interpolate({ inputRange: [0, 1], outputRange: [0, travel] });
  return (
    <View style={[StyleSheet.absoluteFill]} pointerEvents="none">
      <Animated.View
        style={[styles.trail, {
          left: faceLeft - 1.2 * s, top: faceTop, width: 2.4 * s, height: travel, borderRadius: 1.2 * s, opacity: wet,
          transform: [{ translateX: x }, { scaleY: y }],
        }]}
      />
      <Animated.Image
        source={IMG.drop}
        style={{
          position: 'absolute', left: faceLeft - dropW / 2, top: faceTop - dropH * 0.3, width: dropW, height: dropH,
          transform: [{ translateX: x }, { translateY: drop }, { scale: grow }],
        }}
      />
      <Animated.View
        style={[styles.ripple, {
          left: faceLeft - 13 * s, top: faceTop + faceHeight - 2 * s, width: 26 * s, height: 7 * s, borderRadius: 13 * s,
          opacity: ripple.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
          transform: [{ translateX: x }, { scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1.3] }) }],
        }]}
      />
    </View>
  );
});

// ── Snow ───────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Falling snow in one layer: far (small flakes behind the blocks, slow) or near (a few big soft ones in front).
 * Three falling clocks and two sway clocks drive every flake, so the layer costs five native loops.
 */
function Snow({ width, height, running, still, depth }: { width: number; height: number; running: boolean; still: boolean; depth: 'far' | 'near' }) {
  const flakes = useMemo(() => {
    const r = seeded(depth === 'far' ? 11 : 29);
    const n = depth === 'far' ? 26 : 5;
    return Array.from({ length: n }, () => {
      const z = r();
      return {
        x: r() * width,
        phase: r(),
        clock: Math.floor(r() * 3),
        sway: Math.floor(r() * 2),
        amp: (depth === 'far' ? 4 : 10) * (0.5 + r()),
        size: depth === 'far' ? SPR.flake[0] * (0.5 + z * 0.8) : SPR['flake-soft'][0] * (0.8 + z * 0.5),
        opacity: depth === 'far' ? 0.45 + z * 0.5 : 0.55,
      };
    });
  }, [width, depth]);
  const fall = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const sway = useRef([0, 1].map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!running) return;
    const base = depth === 'far' ? 11000 : 5200;
    const loops = [
      ...fall.map((v, i) => Animated.loop(Animated.timing(v, { toValue: 1, duration: base * (1 + i * 0.28), easing: Easing.linear, useNativeDriver: true }))),
      ...sway.map((v, i) => Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 2600 + i * 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 2600 + i * 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]))),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [running, depth, fall, sway]);

  // A still scene keeps a few flakes in the air.
  if (still && depth === 'near') return null;
  const src = depth === 'far' ? IMG.flake : IMG.flakeSoft;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {flakes.map((f, i) => {
        const clock = fall[f.clock]!;
        const y = still
          ? f.phase * height - 8
          : Animated.modulo(Animated.add(clock, f.phase), 1).interpolate({ inputRange: [0, 1], outputRange: [-f.size - 4, height + 4] });
        const dx = still ? 0 : sway[f.sway]!.interpolate({ inputRange: [0, 1], outputRange: [-f.amp, f.amp] });
        return (
          <Animated.Image
            key={i}
            source={src}
            style={{ position: 'absolute', left: f.x, top: 0, width: f.size, height: f.size, opacity: f.opacity, transform: [{ translateY: y }, { translateX: dx }] }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.icePanel },
  badge: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.iceGhost },
  badgeShine: { position: 'absolute', backgroundColor: colors.iceNumberLight, transform: [{ rotate: '-28deg' }] },
  floor: { position: 'absolute', left: 0, right: 0 },
  frost: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', opacity: 0.4 },
  ghost: { position: 'absolute', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.iceGhost },
  label: { position: 'absolute', height: LABEL, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  head: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.xs },
  numberRow: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  number: { textAlign: 'center', textShadowColor: colors.iceNumberLight, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0 },
  sweep: { position: 'absolute', left: 0, opacity: 0.85 },
  glint: { position: 'absolute' },
  trail: { position: 'absolute', backgroundColor: colors.iceTrail, transformOrigin: '50% 0%' },
  ripple: { position: 'absolute', borderWidth: 1, borderColor: colors.iceRipple },
});
