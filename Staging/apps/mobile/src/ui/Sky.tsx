import { Component, memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import {
  boltPath, color as colors, LIGHTNING_GAP, LIGHTNING_STROKES, planRain, rainPreset, seeded, skyIsDark, sprayArc, sprayCount, sprayTime,
  type DayPhase, type DropPlan, type SemanticColor, type SkyWeather,
} from '@nel/shared';

/**
 * My Garden's sky (founder, 2 Jan 2027): the header takes the colour of the time of day at the city and shows the
 * weather over it. No sun or moon: only the sky's colour and its light, faint stars at night, clouds, fog, lightning
 * and rain that falls at real speeds and hits the header.
 *
 * Performance: everything moves on the native animation thread from ONE clock; each drop only maps that clock
 * through its own period, so no JavaScript runs per frame and nothing is allocated while it plays. The drops are laid
 * out once per weather (planRain). The clock stops when the screen is away or the app is in the background. Lite
 * mode draws a third of the drops and no spray; Reduce Motion shows the still sky. If anything throws, the plain
 * header colour shows instead (SkyBoundary).
 */

export interface SkyProps {
  weather: SkyWeather;
  phase: DayPhase;
  /** Width of the screen, and the y of the page panel's top edge (where drops land). */
  width: number;
  edgeY: number;
  /** Total height drawn: the header plus the room behind the panel's round corners. */
  height: number;
  /** False when the screen is not showing or the app is in the background: the clock stops. */
  active: boolean;
  lite: boolean;
  still: boolean;
}

/** The clock runs for an hour and starts again (one hour is far longer than any drop's cycle). */
const CLOCK_S = 3600;

/** Header colours: top and bottom of the sky for the time of day, then the weather over it. */
function skyColours(phase: DayPhase, w: SkyWeather): [SemanticColor, SemanticColor] {
  const night = phase === 'night';
  if (w === 'storm') return night ? ['skyStormNightTop', 'skyStormNightBottom'] : ['skyStormTop', 'skyStormBottom'];
  if (night) return w === 'fog' ? ['skyFogNightTop', 'skyNightBottom'] : ['skyNightTop', 'skyNightBottom'];
  if (w === 'fog') return ['skyFog', 'shell'];
  if (w === 'heavy') return ['skyOvercastHeavy', 'shell'];
  if (w === 'rain' || w === 'cloudy' || w === 'drizzle') return ['skyOvercast', 'shell'];
  if (phase === 'morning') return ['skyMorningTop', 'shell'];
  if (phase === 'evening') return ['skyEveningTop', 'skyEveningBottom'];
  return ['skyAfternoonTop', 'shell'];
}

/** The soft light from the sun's side of the sky (never a disc): where it comes from and how strong. */
function skyLight(phase: DayPhase, w: SkyWeather): { tone: SemanticColor; x: number; strength: number } | null {
  if (phase === 'night' || !(w === 'clear' || w === 'cloudy' || w === 'drizzle')) return null;
  const strength = w === 'clear' ? 1 : w === 'cloudy' ? 0.45 : 0.3;
  if (phase === 'morning') return { tone: 'skyLightMorning', x: 0.1, strength };
  if (phase === 'evening') return { tone: 'skyLightEvening', x: 0.92, strength };
  return { tone: 'skyLightAfternoon', x: 0.86, strength };
}

/** A value that loops 0→1→0 over `period` seconds, offset by `phase`, on the native thread. */
function wave(clock: Animated.Value, period: number, phase: number, lo: number, hi: number) {
  return Animated.modulo(Animated.add(clock, phase), period).interpolate({ inputRange: [0, period / 2, period], outputRange: [lo, hi, lo] });
}

export function Sky(props: SkyProps) {
  const [top, bottom] = skyColours(props.phase, props.weather);
  const fallback = <LinearGradient pointerEvents="none" colors={[colors[top], colors[bottom]]} style={[styles.fill, { height: props.height }]} />;
  return <SkyBoundary fallback={fallback}><SkyLayers {...props} /></SkyBoundary>;
}

/** If the sky throws, the plain header colour shows and the rest of the screen carries on. */
class SkyBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { /* decorative: nothing to report to the grower */ }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function SkyLayers({ weather, phase, width, edgeY, height, active, lite, still }: SkyProps) {
  const clock = useRef(new Animated.Value(0)).current;
  const moving = active && !still && width > 0;
  // The clock: one native loop for every moving thing; stopped (and kept where it was) while away.
  useEffect(() => {
    if (!moving) return undefined;
    clock.setValue(0);
    const run = Animated.loop(Animated.timing(clock, { toValue: CLOCK_S, duration: CLOCK_S * 1000, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
    run.start();
    return () => run.stop();
  }, [moving, clock]);

  // The colour change between skies is a crossfade, not a cut.
  const [top, bottom] = skyColours(phase, weather);
  const key = `${top}-${bottom}`;
  const [shown, setShown] = useState({ key, top, bottom, prev: null as null | { top: SemanticColor; bottom: SemanticColor } });
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (key === shown.key) return;
    setShown({ key, top, bottom, prev: { top: shown.top, bottom: shown.bottom } });
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: still ? 0 : 1200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const dark = skyIsDark(phase, weather);
  const light = skyLight(phase, weather);
  return (
    <View pointerEvents="none" style={[styles.fill, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`sky-${phase}-${weather}`}>
      {shown.prev ? <LinearGradient colors={[colors[shown.prev.top], colors[shown.prev.bottom]]} style={StyleSheet.absoluteFill} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <LinearGradient colors={[colors[shown.top], colors[shown.bottom]]} locations={[0, Math.min(1, (edgeY + 40) / Math.max(1, height))]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {light ? <Light width={width} height={height} edgeY={edgeY} tone={light.tone} x={light.x} strength={light.strength} clock={clock} still={!moving} /> : null}
      {phase === 'night' && weather !== 'storm' && weather !== 'fog' ? <Stars width={width} edgeY={edgeY} seen={weather === 'clear' ? 1 : weather === 'cloudy' ? 0.35 : 0.12} clock={clock} still={!moving} /> : null}
      {weather === 'cloudy' || weather === 'rain' || weather === 'heavy' || weather === 'storm'
        ? <Clouds width={width} edgeY={edgeY} weather={weather} night={phase === 'night'} clock={clock} still={!moving} lite={lite} /> : null}
      {weather === 'fog' ? <Fog width={width} edgeY={edgeY} night={phase === 'night'} clock={clock} still={!moving} /> : null}
      {weather === 'storm' && moving ? <Lightning width={width} edgeY={edgeY} height={height} lite={lite} /> : null}
      {rainPreset(weather) && moving ? <Rain weather={weather} width={width} edgeY={edgeY} lite={lite} dark={dark} clock={clock} /> : null}
    </View>
  );
}

/** A soft wash of light from the sun's side of the sky, breathing very slowly. */
const Light = memo(function Light({ width, height, edgeY, tone, x, strength, clock, still }: {
  width: number; height: number; edgeY: number; tone: SemanticColor; x: number; strength: number; clock: Animated.Value; still: boolean;
}) {
  const r = Math.max(width, edgeY) * 1.2;
  const breathe = useMemo(() => (still ? 1 : wave(clock, 18, 0, 0.88, 1)), [clock, still]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: breathe }]}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="skyLight" cx={x * width} cy={-edgeY * 0.5} r={r} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors[tone]} stopOpacity={0.36 * strength} />
            <Stop offset="0.5" stopColor={colors[tone]} stopOpacity={0.12 * strength} />
            <Stop offset="1" stopColor={colors[tone]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#skyLight)" />
      </Svg>
    </Animated.View>
  );
});

/** Faint stars that twinkle, each on its own slow beat. */
const Stars = memo(function Stars({ width, edgeY, seen, clock, still }: { width: number; edgeY: number; seen: number; clock: Animated.Value; still: boolean }) {
  const stars = useMemo(() => {
    const rnd = seeded(41);
    return Array.from({ length: 36 }, () => ({ x: 4 + rnd() * (width - 8), y: 4 + rnd() * (edgeY - 10), r: 0.4 + rnd() * 0.8, per: 2.5 + rnd() * 5, ph: rnd() * 8 }));
  }, [width, edgeY]);
  return (
    <>
      {stars.map((s, i) => (
        <Animated.View
          key={i}
          style={[styles.star, { left: s.x - s.r, top: s.y - s.r, width: s.r * 2, height: s.r * 2, borderRadius: s.r, opacity: still ? 0.6 * seen : wave(clock, s.per, s.ph, 0.25 * seen, 0.8 * seen) }]}
        />
      ))}
    </>
  );
});

/** Soft round clouds drifting with the wind; darker under a storm or at night. */
const Clouds = memo(function Clouds({ width, edgeY, weather, night, clock, still, lite }: {
  width: number; edgeY: number; weather: SkyWeather; night: boolean; clock: Animated.Value; still: boolean; lite: boolean;
}) {
  const dark = weather === 'storm' || night;
  const alpha = weather === 'cloudy' ? (night ? 0.35 : 0.55) : weather === 'storm' ? 0.5 : weather === 'rain' ? 0.25 : 0.32;
  const puffs = useMemo(() => [0, 1, 2, 3].slice(0, lite ? 2 : 4).map((k) => ({
    r: [95, 80, 66, 56][k]!, y: [0.2, 0.36, 0.52, 0.68][k]! * edgeY, speed: [4, 6, 8, 10][k]! * (weather === 'storm' ? 2 : 1), start: (k * 0.29 + 0.1) % 1,
  })), [edgeY, weather, lite]);
  const tone = dark ? 'skyCloudDark' : 'skyCloud';
  return (
    <>
      {puffs.map((p, i) => {
        const span = width + p.r * 2;
        const period = span / p.speed;
        const x = still ? p.start * span - p.r * 2 : Animated.modulo(Animated.add(clock, p.start * period), period).interpolate({ inputRange: [0, period], outputRange: [-p.r * 2, width] });
        return (
          <Animated.View key={i} style={[styles.abs, { left: 0, top: p.y - p.r, width: p.r * 2, height: p.r * 2, transform: [{ translateX: x }] }]}>
            <Puff id={`cloud${i}`} r={p.r} tone={tone} alpha={alpha} />
          </Animated.View>
        );
      })}
    </>
  );
});

/** Fog: wide soft banks drifting at three depths, with a milky veil over the header. */
const Fog = memo(function Fog({ width, edgeY, night, clock, still }: { width: number; edgeY: number; night: boolean; clock: Animated.Value; still: boolean }) {
  const banks = [{ y: 0.5, r: 150, a: 0.6, speed: 5 }, { y: 0.9, r: 120, a: 0.5, speed: 9 }, { y: 1.25, r: 100, a: 0.42, speed: 14 }];
  const tone = night ? 'skyFogPuffNight' : 'skyFogPuff';
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors[tone], opacity: night ? 0.12 : 0.3 }]} />
      {banks.map((b, i) => {
        const span = width + b.r * 3.6;
        const period = span / b.speed;
        const x = still ? (i * 0.33) * span - b.r * 3.6 : Animated.modulo(Animated.add(clock, i * 0.33 * period), period).interpolate({ inputRange: [0, period], outputRange: [-b.r * 3.6, width] });
        return (
          <Animated.View key={i} style={[styles.abs, { left: 0, top: b.y * edgeY * 0.5 - b.r, width: b.r * 3.6, height: b.r * 2, transform: [{ translateX: x }] }]}>
            <Puff id={`fog${i}`} r={b.r} rx={b.r * 1.8} tone={tone} alpha={b.a * (night ? 0.5 : 1)} />
          </Animated.View>
        );
      })}
    </>
  );
});

/** A soft round (or oval) puff: a radial fade drawn once. */
function Puff({ id, r, rx = r, tone, alpha }: { id: string; r: number; rx?: number; tone: SemanticColor; alpha: number }) {
  return (
    <Svg width={rx * 2} height={r * 2}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={colors[tone]} stopOpacity={alpha} />
          <Stop offset="1" stopColor={colors[tone]} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={rx * 2} height={r * 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Lightning: a thin far bolt and its light, in three return strokes inside a third of a second, then a wait of 4 to
 * 9 seconds. The strokes run on the native thread; JavaScript only picks the next strike's place and time.
 */
const Lightning = memo(function Lightning({ width, edgeY, height, lite }: { width: number; edgeY: number; height: number; lite: boolean }) {
  const flash = useRef(new Animated.Value(0)).current;
  const bolt = useRef(new Animated.Value(0)).current;
  const [strike, setStrike] = useState({ x: width / 2, seed: 1 });
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const rnd = seeded(Date.now() & 0xffff);
    const next = (first: boolean) => {
      const wait = (first ? 1.2 + rnd() * 2 : LIGHTNING_GAP.min + rnd() * LIGHTNING_GAP.spread) * 1000;
      timer = setTimeout(() => {
        if (!live) return;
        setStrike({ x: 50 + rnd() * Math.max(1, width - 100), seed: Math.floor(rnd() * 1e6) });
        // Each stroke jumps bright and fades fast (about e^-20t); the bolt shows only with the first two.
        const seq: Animated.CompositeAnimation[] = [];
        let at = 0;
        for (const [start, peak] of LIGHTNING_STROKES) {
          const gap = Math.max(0, start - at) * 1000;
          if (gap > 0) seq.push(Animated.delay(gap));
          seq.push(Animated.timing(flash, { toValue: peak, duration: 16, useNativeDriver: true }));
          seq.push(Animated.timing(flash, { toValue: 0, duration: 110, easing: Easing.out(Easing.exp), useNativeDriver: true }));
          at = start + 0.126;
        }
        Animated.parallel([
          Animated.sequence(seq),
          Animated.sequence([
            Animated.timing(bolt, { toValue: 1, duration: 16, useNativeDriver: true }),
            Animated.delay(150),
            Animated.timing(bolt, { toValue: 0, duration: 90, useNativeDriver: true }),
          ]),
        ]).start(() => { if (live) next(false); });
      }, wait);
    };
    next(true);
    return () => { live = false; if (timer) clearTimeout(timer); flash.stopAnimation(); bolt.stopAnimation(); };
  }, [width, flash, bolt]);
  const d = useMemo(() => boltPath(strike.x, edgeY * 0.62, strike.seed), [strike, edgeY]);
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: flash }]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="flash" cx={strike.x} cy={0} r={330} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colors.skyFlash} stopOpacity={0.75} />
              <Stop offset="1" stopColor={colors.skyFlash} stopOpacity={0.15} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#flash)" />
        </Svg>
      </Animated.View>
      {lite ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: bolt }]}>
          <Svg width={width} height={edgeY}>
            <Path d={d} stroke={colors.skyFlash} strokeWidth={1.1} strokeLinejoin="round" strokeLinecap="round" fill="none" />
          </Svg>
        </Animated.View>
      )}
    </>
  );
});

/**
 * The rain. Each drop falls from above the top to where it lands at its own real speed: its place is the clock
 * through its own period, so no two drops keep step. A near drop that lands on the header leaves a crown ring that
 * opens and fades, a wet bead that stays a moment, and (over 0.8 mm) specks of spray on a gravity arc.
 */
const Rain = memo(function Rain({ weather, width, edgeY, lite, dark, clock }: {
  weather: SkyWeather; width: number; edgeY: number; lite: boolean; dark: boolean; clock: Animated.Value;
}) {
  const preset = rainPreset(weather);
  const drops = useMemo(() => (preset ? planRain(weather, width, edgeY, lite ? preset.liteDrops : preset.drops, 7) : []), [preset, weather, width, edgeY, lite]);
  const ink = dark ? colors.rainInkOnDark : colors.rainInk;
  // Spray and beads are capped so a heavy storm never draws more than this many extra pieces.
  let sprayLeft = lite ? 0 : 56;
  let beadLeft = lite ? 0 : 40;
  const rnd = seeded(11);
  return (
    <>
      {drops.map((d, i) => {
        const showBead = d.hits && d.landY < edgeY && beadLeft-- > 0;
        const specks = d.hits && sprayLeft > 0 ? Math.min(sprayCount(d.diameter), sprayLeft) : 0;
        sprayLeft -= specks;
        return <Drop key={i} d={d} clock={clock} ink={ink} bead={showBead} specks={specks} rnd={rnd} />;
      })}
    </>
  );
});

function Drop({ d, clock, ink, bead, specks, rnd }: { d: DropPlan; clock: Animated.Value; ink: string; bead: boolean; specks: number; rnd: () => number }) {
  const top = -24;
  const fall = d.landY - top;
  const angle = Math.atan2(d.vx, d.vy); // the slant: wind over falling speed
  const anim = useMemo(() => {
    const q = Animated.modulo(Animated.add(clock, d.phase), d.period); // seconds since it last landed
    const y = q.interpolate({ inputRange: [0, d.period], outputRange: [top, d.landY] });
    const x = q.interpolate({ inputRange: [0, d.period], outputRange: [d.x, d.x + (d.vx / d.vy) * fall] });
    const landX = d.x + (d.vx / d.vy) * fall;
    if (!d.hits) return { x, y, landX, q, ring: null, spray: [] as Array<{ tx: Animated.AnimatedInterpolation<number>; ty: Animated.AnimatedInterpolation<number>; o: Animated.AnimatedInterpolation<number>; r: number }> };
    // The impact, timed from the moment it lands (q = 0): a ring that opens and fades, a bright point at first.
    const ringT = Math.min(d.period * 0.9, 0.28 + d.diameter * 0.05);
    const ring = {
      scale: q.interpolate({ inputRange: [0, ringT], outputRange: [0.15, 1], extrapolate: 'clamp' }),
      opacity: q.interpolate({ inputRange: [0, ringT * 0.15, ringT, ringT + 0.001], outputRange: [0.75, 0.7, 0, 0], extrapolate: 'clamp' }),
      flash: q.interpolate({ inputRange: [0, ringT * 0.25, ringT * 0.25 + 0.001], outputRange: [0.9, 0, 0], extrapolate: 'clamp' }),
      bead: q.interpolate({ inputRange: [0, Math.min(d.period * 0.95, 1.1 + d.diameter * 0.25)], outputRange: [0.3, 0], extrapolate: 'clamp' }),
      w: 2 + d.diameter * 6.4,
      h: 1 + d.diameter * 1.8,
    };
    const spray = Array.from({ length: specks }, () => {
      const speed = Math.sqrt(9.65 - 10.3 * Math.exp(-0.6 * d.diameter)) * 0.42;
      const a = (0.25 + rnd()) * (rnd() < 0.5 ? -1 : 1);
      const T = Math.min(d.period * 0.9, sprayTime(speed, a));
      const arc = sprayArc(speed, a, 6);
      const inputs = arc.map((p) => p[0] * T);
      return {
        tx: q.interpolate({ inputRange: inputs, outputRange: arc.map((p) => p[1]), extrapolate: 'clamp' }),
        ty: q.interpolate({ inputRange: inputs, outputRange: arc.map((p) => p[2]), extrapolate: 'clamp' }),
        o: q.interpolate({ inputRange: [0, T * 0.9, T, T + 0.001], outputRange: [0.6, 0.6, 0, 0], extrapolate: 'clamp' }),
        r: 0.45 + d.diameter * 0.16,
      };
    });
    return { x, y, landX, q, ring, spray };
  }, [clock, d, fall, specks, rnd]);
  return (
    <>
      <Animated.View
        style={[styles.abs, {
          left: -d.width / 2, top: -d.length, width: d.width, height: d.length, borderRadius: d.width, backgroundColor: ink, opacity: d.opacity,
          transform: [{ translateX: anim.x }, { translateY: anim.y }, { rotate: `${-angle}rad` }],
        }]}
      />
      {anim.ring ? (
        <>
          <Animated.View style={[styles.abs, styles.ring, { borderColor: ink, left: anim.landX - anim.ring.w / 2, top: d.landY - anim.ring.h / 2, width: anim.ring.w, height: anim.ring.h, borderRadius: anim.ring.w, opacity: anim.ring.opacity, transform: [{ scale: anim.ring.scale }] }]} />
          <Animated.View style={[styles.abs, styles.hit, { left: anim.landX - 1, top: d.landY - 1, opacity: anim.ring.flash }]} />
          {bead ? <Animated.View style={[styles.abs, { left: anim.landX - (0.7 + d.diameter * 0.45), top: d.landY - (0.45 + d.diameter * 0.25), width: 2 * (0.7 + d.diameter * 0.45), height: 2 * (0.45 + d.diameter * 0.25), borderRadius: 4, backgroundColor: ink, opacity: anim.ring.bead }]} /> : null}
          {anim.spray.map((s, k) => (
            <Animated.View key={k} style={[styles.abs, { left: anim.landX - s.r, top: d.landY - s.r, width: s.r * 2, height: s.r * 2, borderRadius: s.r, backgroundColor: ink, opacity: s.o, transform: [{ translateX: s.tx }, { translateY: s.ty }] }]} />
          ))}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  abs: { position: 'absolute' },
  star: { position: 'absolute', backgroundColor: colors.skyStar },
  ring: { borderWidth: StyleSheet.hairlineWidth * 2, backgroundColor: 'transparent' },
  hit: { width: 2, height: 2, borderRadius: 1, backgroundColor: colors.rainHit },
});
