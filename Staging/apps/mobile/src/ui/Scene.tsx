import { useEffect, useRef } from 'react';
import { Animated, Easing, Image } from 'react-native';
import { color as colors } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { SCENE } from './sceneGeometry';
import { WIND } from './windGeometry';

/**
 * The small 3D scenes behind fallback states (rendered by scripts/build-scenes.py): a sprout in a terracotta pot
 * for "nothing here yet", a teak seed tray for an empty garden, a drooping sprout for an error (it perks up
 * while you retry), the sprout under a glass cloche on a walnut plate for a paused account, and a cloud for
 * offline (a small cloud drifting over the pot). Error, paused and offline carry their status as an enamel decal
 * printed on the pot itself, shaded with the clay's own curve and light.
 *
 * Motion with a little physics: the scene rises in; the decal presses onto the pot on a spring; the sprout sways;
 * the cloud drifts. On retry the decal pulses once while the sprout straightens. With `wind` (empty states) a
 * breeze passes now and then: white air lines sweep in from the left, one curling into a spiral, and when the air
 * reaches the sprout it bends away on a spring (the stem shears from its base, the leaves flutter), then springs
 * back past upright and settles. Lite mode and Reduce Motion keep everything still.
 *
 * `width` is the scene's box in a layout (160 x 140 units). The art is a little larger than the box (room for soft
 * shadows on the sides and below) and spills outside it, so nothing is ever cut at an edge.
 */
export type SceneKind = 'sprout' | 'tray' | 'wilted' | 'paused' | 'offline';

const IMG = {
  pot: require('../../assets/scenes/pot.png'),
  sprout: require('../../assets/scenes/sprout.png'),
  wilted: require('../../assets/scenes/wilted.png'),
  tray: require('../../assets/scenes/tray.png'),
  plate: require('../../assets/scenes/plate.png'),
  clocheBack: require('../../assets/scenes/cloche-back.png'),
  cloche: require('../../assets/scenes/cloche.png'),
  cloud: require('../../assets/scenes/cloud.png'),
  wind: require('../../assets/scenes/wind.png'),
  stem: require('../../assets/scenes/sprout-stem.png'),
  leafL: require('../../assets/scenes/sprout-leaf-l.png'),
  leafR: require('../../assets/scenes/sprout-leaf-r.png'),
};

/** Soil crumbs that break away as the sprout comes up: direction (-1 left, 1 right), distance and hop (dp). */
const CRUMBS: ReadonlyArray<{ dir: number; dist: number; hop: number; size: number; at: number }> = [
  { dir: -1, dist: 9, hop: 6, size: 2.2, at: 0 },
  { dir: 1, dist: 11, hop: 7, size: 2.0, at: 0.04 },
  { dir: -1, dist: 15, hop: 4, size: 1.6, at: 0.08 },
  { dir: 1, dist: 6, hop: 8, size: 1.7, at: 0.02 },
  { dir: 1, dist: 16, hop: 4.5, size: 1.4, at: 0.1 },
  { dir: -1, dist: 5, hop: 7.5, size: 1.5, at: 0.06 },
];

/** One pass of the breeze, and the quiet between passes (randomised so it never feels like a loop). */
const PASS_MS = 1500;
const QUIET_MS: [number, number] = [1700, 3400];

/** Stepped frames for the wind sprite: frame i shows from i/N up to (i+1)/N. Native-driver friendly. */
function spriteSteps(axis: 'x' | 'y', frameW: number, frameH: number) {
  const input: number[] = [];
  const output: number[] = [];
  for (let i = 0; i < WIND.frames; i++) {
    const off = axis === 'x' ? -(i % WIND.cols) * frameW : -Math.floor(i / WIND.cols) * frameH;
    input.push(i / WIND.frames, (i + 1) / WIND.frames - 1e-4);
    output.push(off, off);
  }
  return { inputRange: input, outputRange: output, extrapolate: 'clamp' as const };
}
/** The status, printed on the pot as an enamel decal (rendered on the pot's own curved, lit surface). */
const DECALS = {
  wilted: require('../../assets/scenes/decal-error.png'),
  offline: require('../../assets/scenes/decal-offline.png'),
  paused: require('../../assets/scenes/decal-paused.png'),
} as const;

export function Scene({ kind, width = 184, perk = false, wind = false, grow = false, growDelay = 380 }: {
  kind: SceneKind; width?: number; perk?: boolean; wind?: boolean;
  /** The sprout comes up out of the soil (the stem rises, crumbs break away, the seed leaves unfold). */
  grow?: boolean;
  growDelay?: number;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const scale = width / SCENE.baseWidth;
  const fullW = SCENE.width * scale;
  const height = SCENE.height * scale;
  const windy = wind && kind === 'sprout' && !still;
  const pass = useRef(new Animated.Value(0)).current;     // the breeze sprite, 0 → 1 over one pass
  const air = useRef(new Animated.Value(0)).current;      // the sprite layer's opacity
  const gust = useRef(new Animated.Value(0)).current;     // how far the sprout is bent (about 0 to 1, below 0 on the rebound)
  const flutter = useRef(new Animated.Value(0)).current;  // fast leaf tremble, scaled by the gust
  const growing = grow && kind === 'sprout';
  const rise = useRef(new Animated.Value(growing && !still ? 0 : 1)).current;     // the stem, 0 (in the soil) → 1
  const unfold = useRef(new Animated.Value(growing && !still ? 0 : 1)).current;   // the seed leaves, closed → open
  const crumb = useRef(new Animated.Value(growing && !still ? 0 : 1)).current;    // the soil breaking, 0 → 1

  // Growing: the stem pushes up (fast at first, slowing as it reaches height) while soil crumbs hop away; the
  // closed seed leaves ride up on its tip and, near the top, unfold on a soft spring that overshoots a touch.
  useEffect(() => {
    if (!growing || still) { rise.setValue(1); unfold.setValue(1); crumb.setValue(1); return; }
    const a = Animated.sequence([
      Animated.delay(growDelay),
      Animated.parallel([
        Animated.timing(rise, { toValue: 1, duration: 980, easing: Easing.bezier(0.16, 0.6, 0.2, 1), useNativeDriver: true }),
        Animated.timing(crumb, { toValue: 1, duration: 560, easing: Easing.linear, useNativeDriver: true }),
        Animated.sequence([Animated.delay(640), Animated.spring(unfold, { toValue: 1, tension: 52, friction: 6.2, useNativeDriver: true })]),
      ]),
    ]);
    a.start();
    return () => a.stop();
  }, [growing, still, growDelay, rise, unfold, crumb]);
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const up = useRef(new Animated.Value(perk ? 1 : 0)).current;
  const press = useRef(new Animated.Value(still ? 1 : 0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const decal = kind === 'wilted' || kind === 'offline' || kind === 'paused' ? DECALS[kind] : null;

  useEffect(() => {
    if (still) { enter.setValue(1); return; }
    Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [enter, still]);

  useEffect(() => {
    if (still || (kind !== 'sprout' && kind !== 'offline')) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sway, { toValue: 1, duration: kind === 'offline' ? 3200 : 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(sway, { toValue: -1, duration: kind === 'offline' ? 3200 : 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [kind, still, sway]);

  // The breeze: a pass of air, the sprout bending when the air reaches it and springing back after, then quiet.
  useEffect(() => {
    if (!windy) return;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => { timers.push(setTimeout(() => { if (alive) fn(); }, ms)); };
    const tremble = Animated.loop(Animated.sequence([
      Animated.timing(flutter, { toValue: 1, duration: 70, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(flutter, { toValue: -1, duration: 90, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    tremble.start();
    const once = () => {
      const strength = 0.7 + Math.random() * 0.3;
      pass.setValue(0);
      air.setValue(1);
      Animated.timing(pass, { toValue: 1, duration: PASS_MS, easing: Easing.linear, useNativeDriver: true }).start();
      // Pushed while the air flows past (a soft spring: it builds, overshoots a touch, holds)...
      later(WIND.pushAt * PASS_MS, () => Animated.spring(gust, { toValue: strength, tension: 46, friction: 6.5, useNativeDriver: true }).start());
      // ...released when it has gone: an underdamped spring, so it swings back past upright and settles.
      later(PASS_MS * 0.8, () => Animated.spring(gust, { toValue: 0, tension: 62, friction: 3.6, useNativeDriver: true }).start());
      later(PASS_MS, () => Animated.timing(air, { toValue: 0, duration: 160, useNativeDriver: true }).start());
      later(PASS_MS + QUIET_MS[0] + Math.random() * (QUIET_MS[1] - QUIET_MS[0]), once);
    };
    later(900, once);
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      tremble.stop();
      pass.stopAnimation(); gust.stopAnimation();
      gust.setValue(0); air.setValue(0);
    };
  }, [windy, pass, air, gust, flutter]);

  // A drooping sprout straightens while you retry, and droops again if it did not help.
  useEffect(() => {
    if (kind !== 'wilted') return;
    if (still) { up.setValue(perk ? 1 : 0); return; }
    Animated.spring(up, { toValue: perk ? 1 : 0, useNativeDriver: true, tension: perk ? 140 : 40, friction: perk ? 7 : 12 }).start();
  }, [kind, perk, still, up]);

  // The decal presses onto the pot on a spring once the scene is in.
  useEffect(() => {
    if (!decal) return;
    if (still) { press.setValue(1); return; }
    press.setValue(0);
    const a = Animated.sequence([Animated.delay(320), Animated.spring(press, { toValue: 1, useNativeDriver: true, tension: 190, friction: 9 })]);
    a.start();
    return () => a.stop();
  }, [decal, still, press]);

  // Retry: the decal gives one soft pulse while the sprout straightens.
  useEffect(() => {
    if (!perk || still || !decal) return;
    pulse.setValue(0);
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(pulse, { toValue: 0, useNativeDriver: true, tension: 220, friction: 7 }),
    ]).start();
  }, [perk, still, decal, pulse]);

  const layer = { position: 'absolute' as const, left: 0, top: 0, width: fullW, height };
  const frameH = WIND.band * scale;
  // In the breeze the stem shears from its base (the top travels furthest, like a bending stalk), turns a little
  // with it, keeps a faint idle sway, and its leaves tremble while the air pushes. Positive gust bends to the right.
  const bendDeg = Animated.add(
    Animated.add(sway.interpolate({ inputRange: [-1, 1], outputRange: [-0.8, 0.8] }), gust.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] })),
    Animated.multiply(flutter, gust).interpolate({ inputRange: [-1, 1], outputRange: [-1.1, 1.1] }),
  );
  const windBend = [
    { rotate: bendDeg.interpolate({ inputRange: [-45, 45], outputRange: ['-45deg', '45deg'] }) },
    { skewX: gust.interpolate({ inputRange: [-1, 1], outputRange: ['14deg', '-14deg'] }) },
  ];
  const lift = SCENE.plateLift * scale;
  const lifted = { transform: [{ translateY: -lift }] };
  const decalOrigin = `${(SCENE.decalX / SCENE.width) * 100}% ${(SCENE.decalY / SCENE.height) * 100}%`;
  const pivot = `${(SCENE.stemX / SCENE.width) * 100}% ${(SCENE.stemY / SCENE.height) * 100}%`;
  const tipOrigin = `${(SCENE.tipX / SCENE.width) * 100}% ${(SCENE.tipY / SCENE.height) * 100}%`;
  // While growing the stem leans a little and straightens; once up, the usual sway takes over.
  const growLean = Animated.add(
    Animated.multiply(sway, unfold).interpolate({ inputRange: [-1, 1], outputRange: [-2.5, 2.5] }),
    rise.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }),
  ).interpolate({ inputRange: [-45, 45], outputRange: ['-45deg', '45deg'] });
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: fullW, height, marginHorizontal: -SCENE.padX * scale, marginBottom: -SCENE.padBottom * scale,
        opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}
    >
      {kind === 'tray' ? <Image source={IMG.tray} style={layer} /> : null}
      {kind === 'offline' ? (
        <Animated.Image
          source={IMG.cloud}
          style={[layer, { transform: [{ translateX: sway.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) }, { translateY: sway.interpolate({ inputRange: [-1, 1], outputRange: [1.5, -1.5] }) }] }]}
        />
      ) : null}
      {kind === 'paused' ? (
        <>
          <Image source={IMG.plate} style={layer} />
          <Image source={IMG.clocheBack} style={layer} />
        </>
      ) : null}
      {kind === 'sprout' || kind === 'wilted' || kind === 'paused' || kind === 'offline' ? <Image source={IMG.pot} style={[layer, kind === 'paused' && lifted]} /> : null}
      {decal ? (
        <Animated.Image
          source={decal}
          style={[layer, {
            transformOrigin: decalOrigin,
            opacity: press.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
            transform: [
              ...(kind === 'paused' ? [{ translateY: -lift }] : []),
              { scale: Animated.add(press.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }), pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.09] })) },
            ],
          }]}
        />
      ) : null}
      {growing ? (
        <>
          {CRUMBS.map((c, i) => {
            const t = crumb.interpolate({ inputRange: [c.at, 1], outputRange: [0, 1], extrapolate: 'clamp' });
            return (
              <Animated.View
                key={i}
                style={{
                  position: 'absolute', left: SCENE.stemX * scale - c.size / 2, top: SCENE.stemY * scale - c.size / 2,
                  width: c.size, height: c.size, borderRadius: c.size / 2, backgroundColor: colors.soilCrumb,
                  opacity: t.interpolate({ inputRange: [0, 0.05, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, c.dir * c.dist * scale] }) },
                    // A hop under gravity: up fast, then down (a parabola sampled at five points).
                    { translateY: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -0.75, -1, -0.75, 0.15].map((k) => k * c.hop * scale) }) },
                  ],
                }}
              />
            );
          })}
          <Animated.View style={[layer, { transformOrigin: pivot, transform: [{ rotate: growLean }] }]}>
            <Animated.Image
              source={IMG.stem}
              style={[layer, {
                transformOrigin: pivot,
                opacity: rise.interpolate({ inputRange: [0, 0.03], outputRange: [0, 1], extrapolate: 'clamp' }),
                transform: [{ scaleY: rise.interpolate({ inputRange: [0, 1], outputRange: [0.02, 1] }) }],
              }]}
            />
            <Animated.View style={[layer, {
              opacity: rise.interpolate({ inputRange: [0.02, 0.2], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [(SCENE.stemY - SCENE.tipY) * scale, 0] }) }],
            }]}>
              <Animated.Image
                source={IMG.leafL}
                style={[layer, { transformOrigin: tipOrigin, transform: [{ rotate: unfold.interpolate({ inputRange: [0, 1], outputRange: ['70deg', '0deg'] }) }, { scale: unfold.interpolate({ inputRange: [0, 1], outputRange: [0.38, 1] }) }] }]}
              />
              <Animated.Image
                source={IMG.leafR}
                style={[layer, { transformOrigin: tipOrigin, transform: [{ rotate: unfold.interpolate({ inputRange: [0, 1], outputRange: ['-68deg', '0deg'] }) }, { scale: unfold.interpolate({ inputRange: [0, 1], outputRange: [0.38, 1] }) }] }]}
              />
            </Animated.View>
          </Animated.View>
        </>
      ) : kind === 'sprout' || kind === 'paused' || kind === 'offline' ? (
        <Animated.Image
          source={IMG.sprout}
          style={[layer, { transformOrigin: pivot, transform: windy ? windBend : [...(kind === 'paused' ? [{ translateY: -lift }] : []), { rotate: kind === 'sprout' ? sway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) : '0deg' }] }]}
        />
      ) : null}
      {windy ? (
        <Animated.View style={{ position: 'absolute', left: 0, top: WIND.top * scale, width: fullW, height: frameH, overflow: 'hidden', opacity: air }}>
          <Animated.Image
            source={IMG.wind}
            style={{
              width: fullW * WIND.cols, height: frameH * WIND.rows,
              transform: [{ translateX: pass.interpolate(spriteSteps('x', fullW, frameH)) }, { translateY: pass.interpolate(spriteSteps('y', fullW, frameH)) }],
            }}
          />
        </Animated.View>
      ) : null}
      {kind === 'wilted' ? (
        <>
          <Animated.Image source={IMG.wilted} style={[layer, { opacity: up.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
          <Animated.Image
            source={IMG.sprout}
            style={[layer, {
              transformOrigin: pivot,
              opacity: up.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ scaleY: up.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }, { rotate: up.interpolate({ inputRange: [0, 1], outputRange: ['14deg', '0deg'] }) }],
            }]}
          />
        </>
      ) : null}
      {kind === 'paused' ? <Image source={IMG.cloche} style={layer} /> : null}
    </Animated.View>
  );
}

