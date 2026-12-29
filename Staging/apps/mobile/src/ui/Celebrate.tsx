import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { celebrate, color as colors, confettiBurst, radius, space, type ConfettiPiece, type StreakCellState } from '@nel/shared';
import { successFeedback, tapFeedback } from '../lib/haptics';
import { usePrefs } from '../state/prefs';
import { Icon } from './Icon';
import { useStill } from './Motion';
import { Txt } from './Text';

/**
 * The moment after a counted snap (PRD 5.2): paper confetti with real physics, and once a day the streak splash, the
 * streak's number in a glowing gold star on the deep brand green, the week's snap days as gold coins, and one button.
 * Everything runs on RN Animated with the native driver from a single clock per piece set: no per-frame JavaScript,
 * so it never stutters the phone. Lite mode and Reduce Motion show the final state with no confetti and no loops.
 */

const NATIVE = Platform.OS !== 'web';

/** Soft, pleasant confetti on green or beige: golds, leaf greens, a warm peach and white. */
export const CONFETTI_TONES = [colors.gold, colors.goldSoft, colors.leafLight, colors.dropMid, colors.potRim, colors.surface] as const;

// ── Confetti ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A burst of paper from `origin` (screen points). The pieces are planned once from the seed (same snap, same burst);
 * one Animated value drives all of them, interpolated on the native thread. Calls `onDone` when it has settled.
 */
export const Confetti = memo(function Confetti({ seed, origin, count = 64, seconds = 3.2, onDone }: {
  seed: number; origin: { x: number; y: number }; count?: number; seconds?: number; onDone?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const still = useStill();
  const clock = useRef(new Animated.Value(0)).current;
  const pieces = useMemo(
    () => confettiBurst({ count, width, height, seconds, tones: CONFETTI_TONES.length, seed }),
    // Planned once per burst: a rotation of the phone must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed],
  );
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (still) { done.current?.(); return undefined; }
    const run = Animated.timing(clock, { toValue: 1, duration: seconds * 1000, easing: Easing.linear, useNativeDriver: NATIVE });
    run.start(({ finished }) => { if (finished) done.current?.(); });
    return () => run.stop();
  }, [still, clock, seconds]);
  if (still) return null;
  return (
    <View pointerEvents="none" style={styles.layer} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pieces.map((p, i) => <Piece key={i} p={p} clock={clock} origin={origin} />)}
    </View>
  );
});

function Piece({ p, clock, origin }: { p: ConfettiPiece; clock: Animated.Value; origin: { x: number; y: number } }) {
  const style = useMemo(() => {
    const n = p.xs.length;
    const times = p.xs.map((_, i) => p.start + ((p.end - p.start) * i) / (n - 1));
    const life = p.end - p.start;
    const fadeIn = p.start + Math.min(0.02, life * 0.05);
    const fadeOut = p.end - life * 0.28;
    return {
      opacity: clock.interpolate({ inputRange: [p.start, fadeIn, fadeOut, p.end], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
      transform: [
        { translateX: clock.interpolate({ inputRange: times, outputRange: p.xs, extrapolate: 'clamp' }) },
        { translateY: clock.interpolate({ inputRange: times, outputRange: p.ys, extrapolate: 'clamp' }) },
        { rotate: clock.interpolate({ inputRange: times, outputRange: p.spins.map((d) => `${d}deg`), extrapolate: 'clamp' }) },
        { scaleY: clock.interpolate({ inputRange: times, outputRange: p.flips, extrapolate: 'clamp' }) },
      ],
    };
  }, [p, clock]);
  const tone = CONFETTI_TONES[p.tone] ?? colors.gold;
  const shape = p.shape === 'dot'
    ? { width: p.w, height: p.w, borderRadius: p.w / 2 }
    : p.shape === 'leaf'
      ? { width: p.w, height: p.h, borderTopLeftRadius: p.w, borderBottomRightRadius: p.w, borderTopRightRadius: 1.5, borderBottomLeftRadius: 1.5 }
      : { width: p.w, height: p.h, borderRadius: 1.5 };
  return (
    <Animated.View
      style={[
        styles.piece,
        { left: origin.x - p.w / 2, top: origin.y - p.h / 2, backgroundColor: tone },
        shape,
        p.tone === CONFETTI_TONES.length - 1 ? styles.whiteEdge : null,
        style,
      ]}
    />
  );
}

// ── The streak splash ────────────────────────────────────────────────────────────────────────────────────────────

export interface SplashDay { key: string; label: string; state: StreakCellState; today: boolean; a11y: string }
export interface SplashTheme { mid: string; deep: string }

/**
 * Full-screen, once a day after the first counted snap: the number counts up inside a glowing star, the week's coins
 * fill, confetti bursts from the star, and one white button closes it (Android Back does too).
 */
export function StreakSplash({ streak, from, title, body, note, cta, week, a11y, seed, theme, confetti = 64, onClose }: {
  streak: number;
  /** The number shown first; it counts up to `streak` (the same number when the streak did not move today). */
  from: number;
  title: string; body: string;
  /** One quiet chip under the title: a freeze that saved a day, a streak bonus. */
  note?: { icon: 'snow' | 'sparkles' | 'airplane'; text: string } | null;
  cta: string; week: SplashDay[]; a11y: string; seed: number; theme: SplashTheme; confetti?: number; onClose: () => void;
}) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const { width } = useWindowDimensions();
  const [shown, setShown] = useState(still ? streak : Math.max(0, from));
  const [burst, setBurst] = useState(false);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  const fade = useRef(new Animated.Value(still ? 1 : 0)).current;
  const star = useRef(new Animated.Value(still ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const rest = useRef(new Animated.Value(still ? 1 : 0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const coin = useRef(new Animated.Value(still ? 1 : 0)).current;
  const size = Math.min(232, width * 0.58);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(a11y);
    const back = Platform.OS === 'android'
      ? BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; })
      : { remove: () => undefined };
    if (still) return () => back.remove();
    const loops = [
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 48_000, easing: Easing.linear, useNativeDriver: NATIVE })),
      Animated.loop(Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
        Animated.timing(glow, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      ])),
    ];
    loops.forEach((l) => l.start());
    Animated.timing(fade, { toValue: 1, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
    Animated.spring(star, { toValue: 1, friction: 6, tension: 60, delay: 120, useNativeDriver: NATIVE }).start();
    Animated.timing(rest, { toValue: 1, duration: 420, delay: 380, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: NATIVE }).start();
    // The count goes up, with a pop, a success tap and the burst, as the star settles.
    const tick = setTimeout(() => {
      setShown(streak);
      successFeedback(lite);
      setBurst(true);
      pop.setValue(1.28);
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: NATIVE }).start();
      Animated.spring(coin, { toValue: 1, friction: 5, tension: 90, delay: 160, useNativeDriver: NATIVE }).start();
    }, 760);
    return () => { clearTimeout(tick); loops.forEach((l) => l.stop()); back.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { tapFeedback('light', lite); onClose(); };
  const rays = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <Animated.View style={[styles.splash, { backgroundColor: theme.deep, opacity: fade }]} accessibilityViewIsModal testID="streak-splash">
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="splashBg" cx="50%" cy="36%" r="75%">
            <Stop offset="0" stopColor={theme.mid} />
            <Stop offset="1" stopColor={theme.deep} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#splashBg)" />
      </Svg>

      <View style={styles.top}>
        <View
          style={[styles.starWrap, { width: size * 2.2, height: size * 2.2 }]}
          onLayout={(e) => {
            const { x, y, width: w, height: h } = e.nativeEvent.layout;
            if (!center) setCenter({ x: x + w / 2, y: y + h / 2 });
          }}
        >
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: rays }] }]}>
            <Rays size={size * 2.2} />
          </Animated.View>
          <Animated.View
            style={[
              styles.glow,
              { width: size * 1.5, height: size * 1.5, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.9] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) }] },
            ]}
          >
            <Glow size={size * 1.5} />
          </Animated.View>
          <Animated.View
            style={{
              width: size, height: size, alignItems: 'center', justifyContent: 'center',
              opacity: star,
              transform: [
                { scale: star.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
                { rotate: star.interpolate({ inputRange: [0, 1], outputRange: ['-24deg', '0deg'] }) },
              ],
            }}
          >
            <Star size={size} />
            <Animated.View style={[styles.num, { transform: [{ scale: pop }] }]}>
              <Txt variant="hero" fixed style={[styles.numText, { fontSize: size * 0.3, lineHeight: size * 0.34 }]} accessibilityElementsHidden>{String(shown)}</Txt>
            </Animated.View>
          </Animated.View>
          <Sparkles size={size} still={still} />
        </View>
      </View>

      <Animated.View style={[styles.bottom, { opacity: rest, transform: [{ translateY: rest.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
        <Txt variant="h1" align="center" style={styles.white} accessibilityRole="header">{title}</Txt>
        {note ? (
          <View style={styles.noteRow}>
            <View style={[styles.note, note.icon === 'snow' && styles.noteFrost]}>
              <Icon name={note.icon} size={14} tone={note.icon === 'snow' ? 'text' : 'goldInk'} />
              <Txt variant="smallStrong" fixed style={note.icon === 'snow' ? styles.frostInk : styles.goldInk} numberOfLines={2}>{note.text}</Txt>
            </View>
          </View>
        ) : null}
        <View style={[styles.week, { backgroundColor: theme.mid }]} accessible accessibilityLabel={week.map((d) => d.a11y).join(', ')}>
          {week.map((d) => (
            <View key={d.key} style={styles.day}>
              <Txt variant="caption" fixed style={d.today ? styles.white : styles.dim}>{d.label}</Txt>
              <Animated.View style={d.today ? { transform: [{ scale: coin.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }], opacity: coin } : undefined}>
                <DayCoin state={d.state} empty={theme.deep} />
              </Animated.View>
            </View>
          ))}
        </View>
        <Txt align="center" style={styles.soft}>{body}</Txt>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={cta}
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          testID="splash-close"
        >
          <Txt variant="bodyStrong" fixed>{cta}</Txt>
        </Pressable>
      </Animated.View>

      {burst && center && confetti > 0 ? <Confetti seed={seed} origin={center} count={confetti} /> : null}
    </Animated.View>
  );
}

/** Soft light rays: 14 thin wedges fading outwards. */
function Rays({ size }: { size: number }) {
  const r = size / 2;
  const n = 14;
  const wedges = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const half = (Math.PI / n) * 0.42;
    const p = (ang: number) => `${r + Math.cos(ang) * r} ${r + Math.sin(ang) * r}`;
    return `M${r} ${r} L${p(a - half)} L${p(a + half)} Z`;
  });
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="rayFade" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.surface} stopOpacity={0.15} />
          <Stop offset="1" stopColor={colors.surface} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <G>{wedges.map((d, i) => <Path key={i} d={d} fill="url(#rayFade)" />)}</G>
    </Svg>
  );
}

function Glow({ size }: { size: number }) {
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="starGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.goldSoft} stopOpacity={0.9} />
          <Stop offset="0.45" stopColor={colors.gold} stopOpacity={0.35} />
          <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#starGlow)" />
    </Svg>
  );
}

/** A plump five-point star with rounded tips: a gold body, a lighter top-left and a soft rim. */
const STAR_PATH = (() => {
  const pts: string[] = [];
  const outer = 46; const inner = 24;
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(50 + Math.cos(a) * r).toFixed(2)} ${(52 + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
})();

function Star({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="starBody" x1="0.2" y1="0.05" x2="0.8" y2="0.95">
          <Stop offset="0" stopColor={colors.goldSoft} />
          <Stop offset="0.5" stopColor={colors.gold} />
          <Stop offset="1" stopColor={colors.gold} />
        </LinearGradient>
      </Defs>
      <Path d={STAR_PATH} fill="url(#starBody)" stroke={colors.goldSoft} strokeWidth={5} strokeLinejoin="round" />
      <Path d={STAR_PATH} fill="none" stroke={colors.goldInk} strokeOpacity={0.12} strokeWidth={1} strokeLinejoin="round" />
    </Svg>
  );
}

/** Four little four-point sparkles twinkling around the star, out of step with each other. */
function Sparkles({ size, still }: { size: number; still: boolean }) {
  const spots = [
    { x: -0.62, y: -0.5, s: 22, d: 0 },
    { x: 0.66, y: -0.34, s: 16, d: 420 },
    { x: -0.58, y: 0.48, s: 14, d: 820 },
    { x: 0.6, y: 0.52, s: 20, d: 1200 },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {spots.map((p, i) => <Sparkle key={i} {...p} size={size} still={still} />)}
    </View>
  );
}

function Sparkle({ x, y, s, d, size, still }: { x: number; y: number; s: number; d: number; size: number; still: boolean }) {
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return undefined;
    const l = Animated.loop(Animated.sequence([
      Animated.delay(d),
      Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 900, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }),
      Animated.delay(600),
    ]));
    l.start();
    return () => l.stop();
  }, [still, v, d]);
  return (
    <Animated.View
      style={{
        position: 'absolute', left: '50%', top: '50%', width: s, height: s,
        marginLeft: x * size - s / 2, marginTop: y * size - s / 2,
        opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }],
      }}
    >
      <Svg width={s} height={s} viewBox="0 0 20 20">
        <Path d="M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0 Z" fill={colors.goldSoft} />
      </Svg>
    </Animated.View>
  );
}

/** A day in the splash's week: gold with a tick (snapped), frost with a snowflake (a freeze saved it), gold with a play
 * mark (repaired with videos), a quiet plane
 * (paused), a small cross (missed) or empty. */
function DayCoin({ state, empty }: { state: StreakCellState; empty: string }) {
  if (state === 'done') return <View style={styles.coin}><Icon name="checkmark" size={16} tone="goldInk" /></View>;
  if (state === 'frozen') return <View style={[styles.coin, styles.frost]}><Icon name="snow" size={15} tone="text" /></View>;
  if (state === 'repaired') return <View style={styles.coin}><Icon name="play" size={14} tone="goldInk" /></View>;
  return (
    <View style={[styles.empty, { backgroundColor: empty }]}>
      {state === 'paused' ? <Icon name="airplane" size={13} tone="textOnPrimary" /> : state === 'missed' ? <Icon name="close" size={13} tone="textOnPrimary" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50 },
  piece: { position: 'absolute' },
  whiteEdge: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.goldSoft },
  splash: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100, backgroundColor: colors.plusDeep },
  top: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  starWrap: { alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  num: { position: 'absolute', top: '22%', bottom: '14%', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  numText: { color: colors.goldInk, textAlign: 'center' },
  bottom: { paddingHorizontal: space.lg, paddingBottom: space.xl, paddingTop: space.sm, gap: space.md },
  white: { color: colors.plusInk },
  soft: { color: colors.plusInkMuted },
  dim: { color: colors.plusInkMuted },
  week: {
    flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.sm, paddingVertical: space.sm,
    borderRadius: radius.lg, borderCurve: 'continuous',
  },
  day: { alignItems: 'center', gap: 6, flex: 1 },
  empty: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', opacity: 0.85 },
  frost: { backgroundColor: celebrate.frost, borderColor: celebrate.frostInk },
  noteRow: { alignItems: 'center', marginTop: -4 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.goldSoft, maxWidth: '100%' },
  noteFrost: { backgroundColor: celebrate.frost },
  frostInk: { color: celebrate.frostInk },
  goldInk: { color: colors.goldInk },
  coin: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: colors.goldSoft, borderWidth: 2, borderColor: colors.gold,
    alignItems: 'center', justifyContent: 'center',
  },
  cta: {
    minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    marginTop: space.xs,
  },
  ctaPressed: { transform: [{ scale: 0.97 }], opacity: 0.94 },
});
