import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, G, LinearGradient as SvgGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, radius, space, type PathNode } from '@nel/shared';
import { Avatar, Txt, useStill } from '../../ui';
import { CLIMB } from '../../ui/climbGeometry';
import { selectFeedback, tapFeedback } from '../../lib/haptics';
import { playCue } from '../../lib/sound';
import { usePrefs } from '../../state/prefs';
import { ART_HEIGHT, LEAF_PATH, LEAF_VEINS, STAND_Y, stepBox, vineShape, type VineLeaf } from './vine';

/**
 * The climb's stage (founder's picks, 1 Jan 2027): six brick steps on a brick plinth (scripts/build-climb.py), a
 * medallion on each (green reached, gold yours, silver ahead) with its level engraved, a vine that has climbed to
 * your step, and you as a map pin floating a little above your step, its ring filled to the next level.
 *
 * Motion runs on the native driver only (transform and opacity), so the JS thread stays free on low-end phones:
 * once per visit (and again on a level-up) the steps rise one after another, a soft light crosses the bricks, the
 * vine grows in and the pin drops onto your step; then the pin floats up and down with its shadow breathing, and
 * the next level's medallion glows three times. The loops stop while the screen is hidden or the app is in the
 * background, and Lite mode and Reduce Motion show the final scene with nothing moving.
 */

const STEP_ART = [
  require('../../../assets/climb/step-0.webp'),
  require('../../../assets/climb/step-1.webp'),
  require('../../../assets/climb/step-2.webp'),
  require('../../../assets/climb/step-3.webp'),
  require('../../../assets/climb/step-4.webp'),
  require('../../../assets/climb/step-5.webp'),
] as const;
const PLINTH = require('../../../assets/climb/plinth.webp');
const MEDAL = {
  done: require('../../../assets/climb/medal-done.webp'),
  current: require('../../../assets/climb/medal-now.webp'),
  next: require('../../../assets/climb/medal-ahead.webp'),
  locked: require('../../../assets/climb/medal-ahead.webp'),
} as const;
const INK = { done: 'medalGreenInk', current: 'goldInk', next: 'silverInk', locked: 'silverInk' } as const;

/** Room above the art for the pin over the tallest step (its pill, the pin and the gap). */
const HEAD = 112;
const PIN_W = 58;
const PIN_H = 70;
/** The gap between the pin's tip and the top of your step (founder, 1 Jan 2027). */
const GAP = 8;
const RING = 50;
const AVATAR = 38;
/** The gap between two steps starting to bounce in (the sound's notes follow it). */
const STAGGER = 85;
const PIN_PATH = 'M29,68 C29,68 4,44 4,27 A25,25 0 0 1 54,27 C54,44 29,68 29,68Z';

export interface ClimbSceneProps {
  steps: PathNode[];
  /** Your step, 0 to steps.length - 1. */
  you: number;
  /** Progress to the next level, 0 to 1. */
  progress: number;
  /** The step the card below shows. */
  selected: number;
  onSelect: (i: number) => void;
  /** Where the selected step's middle is, for the card's notch (in the scene's own width). */
  onAnchor?: (x: number) => void;
  name: string;
  pctLabel: string;
  pinLabel: string;
  stepLabel: (s: PathNode) => string;
  /** A new key replays the entrance (a level-up while the screen is open). */
  playKey: string;
}

export const ClimbScene = memo(function ClimbScene(p: ClimbSceneProps) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (Math.abs(b.w - width) < 0.5 && Math.abs(b.h - height) < 0.5 ? b : { w: width, h: height }));
  }, []);
  const count = Math.min(STEP_ART.length, p.steps.length);
  const you = Math.max(0, Math.min(count - 1, p.you));
  // Room above the art only for what stands above the tallest step: the pin on a low step needs none, so the
  // steps grow to fill the space. Then fit the art to the space given, never larger than 1.4x its drawn size.
  const head = Math.max(12, HEAD - (CLIMB.fronts[count - 1]! - CLIMB.fronts[you]!));
  const s = box.w > 0 && box.h > 0 ? Math.min(box.w / CLIMB.width, box.h / (ART_HEIGHT + head), 1.4) : 0;
  const left = (box.w - CLIMB.width * s) / 2;
  const top = box.h - (ART_HEIGHT + head) * s;
  const motion = useClimbMotion(still, lite, p.playKey, count);

  const anchor = p.onAnchor;
  useEffect(() => {
    if (s > 0 && anchor) anchor(left + stepBox(p.selected).cx * s);
  }, [s, left, p.selected, anchor]);

  const select = useCallback((i: number) => { selectFeedback(lite); p.onSelect(i); }, [lite, p]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s || !count) return <View style={styles.fill} onLayout={onLayout} testID="climb-scene" />;
  const you0 = stepBox(you);
  const pinX = left + you0.cx * s - PIN_W / 2;
  const tread = top + (head + you0.y - CLIMB.top * 0.35) * s;
  const pinTop = top + (head + you0.y - CLIMB.top) * s - GAP - PIN_H;
  return (
    <View style={styles.fill} onLayout={onLayout} testID="climb-scene">
      {p.steps.slice(0, count).map((st, i) => {
        const b = stepBox(i);
        const w = b.w * s; const h = (CLIMB.top + CLIMB.fronts[i]!) * s;
        const x = left + b.x * s; const y = top + (head + b.y - CLIMB.top) * s;
        const rise = motion.rise[i]!;
        return (
          <Animated.View
            key={st.n}
            style={[styles.abs, { left: x, top: y, width: w, height: h, opacity: rise.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [48 * s, 0] }) }] }]}
          >
            <Pressable
              onPress={() => select(i)}
              accessibilityRole="button"
              accessibilityLabel={p.stepLabel(st)}
              accessibilityState={{ selected: p.selected === i }}
              aria-selected={p.selected === i}
              style={styles.fill}
              testID={`climb-step-${st.n}`}
            >
              <Image source={STEP_ART[i]} style={{ width: w, height: h }} accessibilityIgnoresInvertColors />
              {/* The light that crosses the bricks once: clipped to this step, so it never lights the page. */}
              {still ? null : (
                <View style={[StyleSheet.absoluteFill, styles.clip]} pointerEvents="none">
                  <Animated.View
                    style={[styles.shine, { width: 46 * s, height: h * 1.4, top: -h * 0.2, transform: [{ translateX: motion.shine.interpolate({ inputRange: [0, 1], outputRange: [-(b.x + 70) * s, (CLIMB.width - b.x + 20) * s] }) }, { rotate: '16deg' }] }]}
                  >
                    <LinearGradient colors={[colors.brickShineClear, colors.brickShine, colors.brickShineClear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
                  </Animated.View>
                </View>
              )}
              <Medal s={s} state={st.state} n={st.n} />
            </Pressable>
            {st.state === 'next' && !still ? <NextGlow s={s} v={motion.glow} /> : st.state === 'next' ? <NextGlow s={s} v={null} /> : null}
          </Animated.View>
        );
      })}
      <Image
        source={PLINTH}
        style={[styles.abs, { left, top: top + (head + STAND_Y - CLIMB.plinthTop) * s, width: CLIMB.width * s, height: (CLIMB.plinthTop + CLIMB.plinthFront + CLIMB.plinthShadow) * s }]}
        accessibilityIgnoresInvertColors
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.abs, { left, top: top + head * s, width: CLIMB.width * s, height: ART_HEIGHT * s, opacity: motion.vine, transform: [{ translateY: motion.vine.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}
      >
        <Vine you={you} w={CLIMB.width * s} h={ART_HEIGHT * s} />
      </Animated.View>
      {/* The pin's shadow on your step: it shrinks and fades a little as the pin floats up. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.abs, styles.shadow, {
          left: left + you0.cx * s - 18, top: tread - 3, opacity: motion.drop,
          transform: [{ scaleX: motion.bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.78] }) }, { scaleY: motion.bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }) }],
        }]}
      />
      <Animated.View
        style={[styles.abs, styles.pin, {
          left: pinX - 20, top: pinTop, width: PIN_W + 40, height: PIN_H,
          opacity: motion.drop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: motion.drop.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }) },
            { translateY: motion.bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
          ],
        }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={p.pinLabel}
        testID="climb-pin"
      >
        <View style={styles.pctRow} pointerEvents="none"><View style={styles.pct}><Txt variant="caption" tone="accentText" fixed style={styles.pctText}>{p.pctLabel}</Txt></View></View>
        <View style={{ width: PIN_W, height: PIN_H }}>
          <Svg width={PIN_W} height={PIN_H} style={StyleSheet.absoluteFill}>
            <Path d={PIN_PATH} fill={colors.surface} stroke={colors.border} strokeWidth={1} />
            <Circle cx={PIN_W / 2} cy={27} r={(RING - 4) / 2} fill="none" stroke={colors.border} strokeWidth={4} />
            <Circle
              cx={PIN_W / 2} cy={27} r={(RING - 4) / 2} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinecap="round"
              strokeDasharray={`${(Math.PI * (RING - 4) * Math.max(0, Math.min(1, p.progress))).toFixed(1)} 999`}
              transform={`rotate(-90 ${PIN_W / 2} 27)`}
            />
          </Svg>
          <View style={[styles.face, { left: (PIN_W - AVATAR) / 2, top: 27 - AVATAR / 2 }]}><Avatar name={p.name} size={AVATAR} /></View>
        </View>
      </Animated.View>
    </View>
  );
});

/** A level's medallion with its number engraved on it. */
const Medal = memo(function Medal({ s, state, n }: { s: number; state: PathNode['state']; n: number }) {
  const d = (CLIMB.medalRadius + 1) * 2 * s;
  const cx = (CLIMB.stepWidth / 2) * s; const cy = (CLIMB.top + CLIMB.medalY) * s;
  return (
    <View pointerEvents="none" style={[styles.abs, styles.medal, { left: cx - d / 2, top: cy - d / 2, width: d, height: d }]}>
      <Image source={MEDAL[state]} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      <Txt variant="smallStrong" fixed tone={INK[state]} style={[styles.engraved, { fontSize: Math.round(12.5 * s), lineHeight: Math.round(16 * s) }]}>{String(n)}</Txt>
    </View>
  );
});

/** The ring around the next level's medallion: it breathes three times when the screen opens, then rests. */
const NextGlow = memo(function NextGlow({ s, v }: { s: number; v: Animated.Value | null }) {
  const d = 34 * s;
  const cx = (CLIMB.stepWidth / 2) * s; const cy = (CLIMB.top + CLIMB.medalY) * s;
  const style = [styles.abs, styles.glow, { left: cx - d / 2, top: cy - d / 2, width: d, height: d, borderRadius: d / 2 }];
  if (!v) return <View pointerEvents="none" style={style} />;
  return (
    <Animated.View
      pointerEvents="none"
      style={[style, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.18, 1] }) }] }]}
    />
  );
});

/** The vine, drawn once per shape (six at most): SVG in the art's own units, scaled by its box. */
const Vine = memo(function Vine({ you, w, h }: { you: number; w: number; h: number }) {
  const v = useMemo(() => vineShape(you), [you]);
  const leaf = (l: VineLeaf, key: string, fill: string, shine = true) => (
    <G key={key} transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.angle.toFixed(1)}) scale(${l.size.toFixed(2)})`}>
      <Path d={LEAF_PATH} fill={fill} />
      {shine ? <Path d={LEAF_PATH} fill="url(#vShine)" /> : null}
      <Path d={LEAF_VEINS} fill="none" stroke={colors.vineVein} strokeWidth={0.6 / l.size} strokeLinecap="round" />
      <Path d={LEAF_PATH} fill="none" stroke={colors.vineEdge} strokeWidth={0.5 / l.size} />
    </G>
  );
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${CLIMB.width} ${ART_HEIGHT}`}>
      <Defs>
        <SvgGradient id="vStem" gradientUnits="userSpaceOnUse" x1={v.from.x} y1={v.from.y} x2={v.to.x} y2={v.to.y}>
          <Stop offset="0" stopColor={colors.vineStemBase} />
          <Stop offset="0.45" stopColor={colors.vineStemMid} />
          <Stop offset="1" stopColor={colors.vineStemTip} />
        </SvgGradient>
        <SvgGradient id="vLeaf" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={colors.vineLeafDeep} />
          <Stop offset="0.55" stopColor={colors.vineLeafMid} />
          <Stop offset="1" stopColor={colors.vineLeafLight} />
        </SvgGradient>
        <SvgGradient id="vBud" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={colors.vineStemTip} />
          <Stop offset="1" stopColor={colors.vineLeafYoung} />
        </SvgGradient>
        <RadialGradient id="vShine" cx="0.45" cy="-0.15" r="0.55">
          <Stop offset="0" stopColor={colors.leafShine} />
          <Stop offset="1" stopColor={colors.leafShineClear} />
        </RadialGradient>
      </Defs>
      {/* A soft shadow on the bricks, offset down and right of the light. */}
      <G transform="translate(1.4 2.2)">
        <Path d={v.stem} fill={colors.vineShadow} />
        {v.leaves.map((l, i) => (
          <G key={`s${i}`} transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.angle.toFixed(1)}) scale(${l.size.toFixed(2)})`}>
            <Path d={LEAF_PATH} fill={colors.vineShadow} />
          </G>
        ))}
      </G>
      <Path d={v.stem} fill="url(#vStem)" />
      <Path d={v.highlight} fill="none" stroke={colors.vineHighlight} strokeWidth={0.55} />
      <Path d={v.stalks} fill="none" stroke={colors.vineStemMid} strokeWidth={1} strokeLinecap="round" />
      {v.leaves.map((l, i) => leaf(l, `l${i}`, 'url(#vLeaf)'))}
      <Path d={v.tendrils} fill={colors.accent} />
      {leaf(v.bud, 'bud', 'url(#vBud)', false)}
    </Svg>
  );
});

/**
 * Every value the scene animates, on the native driver. The entrance plays when the screen opens and when playKey
 * changes; the float and the glow loop only while the screen is focused and the app is in front.
 */
function useClimbMotion(still: boolean, lite: boolean, playKey: string, count: number) {
  const rise = useRef(Array.from({ length: 6 }, () => new Animated.Value(still ? 1 : 0))).current;
  const vine = useRef(new Animated.Value(still ? 1 : 0)).current;
  const drop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const ease = useMemo(() => Easing.bezier(0.23, 1, 0.32, 1), []);

  useEffect(() => {
    if (still) {
      rise.forEach((v) => v.setValue(1)); vine.setValue(1); drop.setValue(1); bob.setValue(0); shine.setValue(0);
      return;
    }
    rise.forEach((v) => v.setValue(0)); vine.setValue(0); drop.setValue(0); shine.setValue(0);
    // The steps bounce in one by one (a spring that overshoots a little and settles), 85 ms apart; the climb's
    // sound (scripts/build-sounds.py) is timed to this: a soft note as each step lands, then the pin.
    const steps = rise.slice(0, count).map((v, i) => Animated.sequence([
      Animated.delay(i * STAGGER),
      Animated.spring(v, { toValue: 1, tension: 170, friction: 9, useNativeDriver: true }),
    ]));
    const pinAt = count * STAGGER + 380;
    const a = Animated.parallel([
      ...steps,
      Animated.sequence([Animated.delay(count * STAGGER + 160), Animated.timing(vine, { toValue: 1, duration: 520, easing: ease, useNativeDriver: true })]),
      Animated.sequence([Animated.delay(pinAt), Animated.spring(drop, { toValue: 1, tension: 150, friction: 9, useNativeDriver: true })]),
      Animated.sequence([Animated.delay(count * STAGGER + 240), Animated.timing(shine, { toValue: 1, duration: 1200, easing: Easing.bezier(0.77, 0, 0.175, 1), useNativeDriver: true })]),
    ]);
    const cue = playCue('climb');
    a.start();
    // One light tap as the pin lands on your step (the same moment as its sound).
    const landed = setTimeout(() => tapFeedback('light', lite), pinAt + 180);
    return () => { a.stop(); clearTimeout(landed); cue.fade(); };
  }, [playKey, still, count]); // eslint-disable-line react-hooks/exhaustive-deps

  // Loops: only while this screen is in front and the app is active. Stopped (and reset) otherwise.
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (still || !focused || !active) { bob.stopAnimation(); bob.setValue(0); glow.stopAnimation(); glow.setValue(0); return; }
    const float = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const pulse = Animated.sequence([
      Animated.delay(1400),
      Animated.loop(Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), { iterations: 3 }),
    ]);
    float.start(); pulse.start();
    return () => { float.stop(); pulse.stop(); };
  }, [still, focused, active, playKey, bob, glow]);

  return { rise, vine, drop, bob, glow, shine };
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 1 },
  abs: { position: 'absolute' },
  clip: { overflow: 'hidden' },
  shine: { position: 'absolute', left: 0 },
  medal: { alignItems: 'center', justifyContent: 'center' },
  engraved: { textShadowColor: colors.engraveLight, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0.5, includeFontPadding: false, textAlign: 'center' },
  glow: { borderWidth: 2, borderColor: colors.nextGlow },
  shadow: { width: 36, height: 7, borderRadius: radius.pill, backgroundColor: colors.pinShadow },
  pin: { alignItems: 'center' },
  pctRow: { position: 'absolute', left: 0, right: 0, bottom: PIN_H + space.xxs, alignItems: 'center' },
  pct: { backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 2 },
  pctText: { fontVariant: ['tabular-nums'] },
  face: { position: 'absolute' },
});
