import { Component, memo, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, WATER_GL_MAX, WATER_SHAPE, WATER_SPRINGS, waterVerdict, type SpringConfig } from '@nel/shared';

/*
 * The water button: Nel's primary actions as a small pool of water (pattern from a web water-ripple button, MIT,
 * kept in reference/water-ripple-button; rebuilt here for React Native with no extra library).
 *
 * - Press: the body sinks and squashes (area kept), tilting toward the finger; a soft light blooms where it touched
 *   and two or three rings spread from there and fade.
 * - Release: it springs back past rest and wobbles like a small water balloon, then settles in about a second.
 *   The label follows half a beat behind, as if floating in the water.
 * - Everything runs on the native thread (transform and opacity only) and nothing is drawn while idle.
 *
 * Safe by default: the plain button is always underneath. The water is skipped in Lite mode and with Reduce
 * Motion; if this layer ever throws, or animations come back badly late (a struggling phone), it switches itself
 * off for the session and every button falls back to the plain press. The hit area never moves.
 */

// ── The session switch (on unless a preview control or the safety valve turned it off) ──────────────────────────

let waterOn = true;
const lateness: number[] = [];
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };

export function setWaterButtons(on: boolean) {
  if (waterOn === on) return;
  waterOn = on;
  if (on) lateness.length = 0;
  emit();
}

export function useWaterButtons(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => waterOn, () => waterOn);
}

/** Each finished ring group reports how late it came back; two bad ones in a row (or one long stall) turn the water off. */
function report(lateMs: number) {
  lateness.push(Math.max(0, lateMs));
  if (lateness.length > 6) lateness.shift();
  if (waterVerdict(lateness) === 'off') setWaterButtons(false);
}

/** If the water layer throws, show the plain button instead and turn the water off for the session. */
export class WaterBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { setWaterButtons(false); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

// ── The water itself ───────────────────────────────────────────────────────────────────────────────────────────

export type WaterTone = 'ink' | 'green';

interface Group { id: number; x: number; y: number; reach: number; v: Animated.Value; glow: Animated.Value }

const spring = (v: Animated.Value, toValue: number, c: SpringConfig) =>
  Animated.spring(v, { toValue, stiffness: c.stiffness, damping: c.damping, mass: c.mass, useNativeDriver: true, restDisplacementThreshold: 0.001, restSpeedThreshold: 0.01 });

/** The springs of one button: depth, squash, tilt (x, y), and the label's own slower follow. */
function useBody() {
  const v = useRef({
    depth: new Animated.Value(0), squash: new Animated.Value(0), tiltX: new Animated.Value(0), tiltY: new Animated.Value(0),
    label: new Animated.Value(0), driftX: new Animated.Value(0), driftY: new Animated.Value(0),
  }).current;
  const running = useRef<Animated.CompositeAnimation | null>(null);
  const go = useCallback((down: boolean, ox = 0, oy = 0) => {
    running.current?.stop();
    const k = down ? WATER_SPRINGS.press : WATER_SPRINGS.release;
    const t = down ? 1 : 0;
    running.current = Animated.parallel([
      spring(v.depth, t, k.depth), spring(v.squash, t, k.squash),
      spring(v.tiltX, down ? ox : 0, k.tilt), spring(v.tiltY, down ? oy : 0, k.tilt),
      spring(v.label, t, k.label), spring(v.driftX, down ? ox : 0, k.label), spring(v.driftY, down ? oy : 0, k.label),
    ]);
    running.current.start();
  }, [v]);
  // Shell: shrink, squash with area kept (wider and shorter, then taller and narrower on the rebound), tilt.
  const base = v.depth.interpolate({ inputRange: [0, 1], outputRange: [1, WATER_SHAPE.press], extrapolate: 'extend' });
  const q = v.squash.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + WATER_SHAPE.squash], extrapolate: 'extend' });
  const labelQ = v.label.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + WATER_SHAPE.squash * 0.7], extrapolate: 'extend' });
  const deg = (a: Animated.Value, sign: number) => a.interpolate({ inputRange: [-1, 1], outputRange: [`${-WATER_SHAPE.tiltDeg * sign}deg`, `${WATER_SHAPE.tiltDeg * sign}deg`] });
  // The tilt is 3D on phones. Browsers stop clipping rounded corners under a 3D transform, so the web preview
  // keeps the squash and leaves the tilt out.
  const tilt = Platform.OS === 'web' ? [] : [{ perspective: 600 }, { rotateY: deg(v.tiltX, 1) }, { rotateX: deg(v.tiltY, -1) }];
  const body = {
    transform: [
      ...tilt,
      { scaleX: Animated.multiply(base, q) },
      { scaleY: Animated.divide(base, q) },
    ],
  };
  const label = {
    transform: [
      { translateX: v.driftX.interpolate({ inputRange: [-1, 1], outputRange: [-WATER_SHAPE.drift, WATER_SHAPE.drift] }) },
      { translateY: v.driftY.interpolate({ inputRange: [-1, 1], outputRange: [-WATER_SHAPE.drift * 0.6, WATER_SHAPE.drift * 0.6] }) },
      { scaleX: Animated.multiply(base, labelQ) },
      { scaleY: Animated.divide(base, labelQ) },
    ],
  };
  // The sheen slides a little against the tilt, as light would on a moving surface.
  const sheen = { transform: [{ translateX: v.tiltX.interpolate({ inputRange: [-1, 1], outputRange: [6, -6] }) }, { translateY: v.tiltY.interpolate({ inputRange: [-1, 1], outputRange: [3, -3] }) }] };
  return { go, body, label, sheen };
}

/** One touch: a soft bloom of light and three rings (one main wave, two fainter trailing rings). */
const Ripple = memo(function Ripple({ g, tone }: { g: Group; tone: WaterTone }) {
  const d = g.reach * 2;
  const ring = (start: number, peak: number, to: number, border: string, width: number) => (
    <Animated.View
      style={[
        styles.ring,
        { left: g.x - g.reach, top: g.y - g.reach, width: d, height: d, borderRadius: g.reach, borderColor: border, borderWidth: width },
        {
          opacity: g.v.interpolate({ inputRange: [0, start, start + 0.08, 1], outputRange: [0, 0, peak, 0], extrapolate: 'clamp' }),
          transform: [{ scale: g.v.interpolate({ inputRange: [0, start, 1], outputRange: [0.04, 0.04, to], extrapolate: 'clamp' }) }],
        },
      ]}
    />
  );
  const glowR = 44;
  return (
    <>
      <Animated.View
        style={[
          styles.ring,
          { left: g.x - glowR, top: g.y - glowR, width: glowR * 2, height: glowR * 2 },
          { opacity: g.glow.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }), transform: [{ scale: g.glow.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.15] }) }] },
        ]}
      >
        <Svg width={glowR * 2} height={glowR * 2}>
          <Defs>
            <RadialGradient id={`wb${g.id}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.leafGlint} stopOpacity={tone === 'ink' ? 0.16 : 0.3} />
              <Stop offset="1" stopColor={colors.leafGlint} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={glowR} cy={glowR} r={glowR} fill={`url(#wb${g.id})`} />
        </Svg>
      </Animated.View>
      {ring(0, 1, 1, colors.waterRing, 1.5)}
      {ring(0.12, 0.7, 0.86, tone === 'ink' ? colors.waterRingGreen : colors.waterShadeAccent, 1.25)}
      {ring(0.24, 0.45, 0.72, colors.waterRing, 1)}
    </>
  );
});

/**
 * The water layer for a button: its own body (fill, sheen, rings) behind the label. The caller's Pressable is the hit
 * area and calls `onIn` / `onOut`; it never moves.
 */
export function useWater(tone: WaterTone) {
  const { go, body, label, sheen } = useBody();
  const size = useRef({ w: 0, h: 0 });
  const [groups, setGroups] = useState<Group[]>([]);
  const seq = useRef(0);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
  }, []);

  const onIn = useCallback((e: GestureResponderEvent) => {
    const { w, h } = size.current;
    if (!w || !h) return;
    const x = Math.max(0, Math.min(w, e.nativeEvent.locationX ?? w / 2));
    const y = Math.max(0, Math.min(h, e.nativeEvent.locationY ?? h / 2));
    go(true, (x - w / 2) / (w / 2), (y - h / 2) / (h / 2));
    const id = ++seq.current;
    const g: Group = { id, x, y, reach: Math.min(WATER_SHAPE.ringReach, Math.hypot(Math.max(x, w - x), Math.max(y, h - y))), v: new Animated.Value(0), glow: new Animated.Value(0) };
    setGroups((old) => [...old.slice(-(WATER_SHAPE.maxGroups - 1)), g]);
    const started = Date.now();
    Animated.parallel([
      Animated.timing(g.v, { toValue: 1, duration: WATER_SHAPE.ringMs, easing: Easing.bezier(0.2, 0.7, 0.3, 1), useNativeDriver: true }),
      Animated.timing(g.glow, { toValue: 1, duration: WATER_SHAPE.splashMs, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) report(Date.now() - started - WATER_SHAPE.ringMs);
      setGroups((old) => old.filter((x) => x.id !== id));
    });
  }, [go]);

  const onOut = useCallback(() => go(false), [go]);

  const fill = tone === 'ink' ? [colors.waterLit, colors.primary] as const : [colors.waterLitAccent, colors.accent] as const;
  const sheenId = `wbs${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const layer = (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.body, { backgroundColor: fill[1] }, body]} onLayout={onLayout}>
      {/* Lit from the top-left: a step lighter there, the plain colour by the middle. Rounded itself, so its corners
          never depend on the parent's clipping. */}
      <LinearGradient colors={[fill[0], fill[1]]} start={{ x: 0, y: 0 }} end={{ x: 0.55, y: 1 }} style={[StyleSheet.absoluteFill, styles.round]} />
      {/* A soft oval of light along the top-left that slides against the tilt; it fades to nothing on every side. */}
      <Animated.View style={[StyleSheet.absoluteFill, sheen]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={sheenId} cx="30" cy="4" r="52" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colors.leafGlint} stopOpacity={tone === 'ink' ? 0.13 : 0.22} />
              <Stop offset="1" stopColor={colors.leafGlint} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="30" cy="4" r="52" fill={`url(#${sheenId})`} />
        </Svg>
      </Animated.View>
      {groups.map((g) => <Ripple key={g.id} g={g} tone={tone} />)}
    </Animated.View>
  );
  return { layer, label, onIn, onOut };
}

const styles = StyleSheet.create({
  body: { borderRadius: 999, overflow: 'hidden' },
  round: { borderRadius: 999 },
  ring: { position: 'absolute' },
});

// ── The reference engine on a GL surface (main actions) ──────────────────────────────────────────────────────
//
// Large primary and accent buttons draw the reference water button's own WebGL engine (water/engine.ts) on a
// small transparent surface over the native button; the native button keeps the touch, the tap and accessibility,
// and its own water stays underneath until the surface says it is drawing. At most WATER_GL_MAX surfaces live at
// once. A surface that is not ready in WATER_GL_READY_MS, reports no WebGL, or throws, leaves the native water in
// place; two such failures turn GL off for the session (the native water and the plain button still work).

let glOn = true;
let glFailures = 0;
let glLive = 0;
const glListeners = new Set<() => void>();
const glEmit = () => { for (const l of glListeners) l(); };

export function setWaterGL(on: boolean) {
  if (glOn === on) return;
  glOn = on;
  if (on) glFailures = 0;
  glEmit();
}

export function useWaterGLOn(): boolean {
  return useSyncExternalStore((l) => { glListeners.add(l); return () => glListeners.delete(l); }, () => glOn, () => glOn);
}

/** A surface failed (not ready in time, no WebGL, or an error): two strikes and GL is off for the session. */
export function reportGLFailure() {
  glFailures += 1;
  if (glFailures >= 2) setWaterGL(false);
}

/** Takes one of the few GL slots while mounted; false when GL is off or the slots are taken. */
export function useGLSlot(want: boolean): boolean {
  const on = useWaterGLOn();
  const [has, setHas] = useState(false);
  useEffect(() => {
    if (!want || !on || glLive >= WATER_GL_MAX) return;
    glLive += 1;
    setHas(true);
    return () => { glLive -= 1; setHas(false); };
  }, [want, on]);
  return has && on;
}

/** If the GL layer throws, it is dropped (the native water stays) and counted as a failure. */
export class GLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { reportGLFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}
