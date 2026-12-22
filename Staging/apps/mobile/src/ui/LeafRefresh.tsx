import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useT } from '../lib/i18n';
import { selectFeedback, tapFeedback } from '../lib/haptics';
import { playCue } from '../lib/sound';
import { LEAF_PATH } from './logoGeometry';
import { useStill } from './Motion';
import { Txt } from './Text';

/** How far the page travels before letting go refreshes it, where it rests while refreshing, and its limit. */
const ARM = 72;
const HOLD = 56;
const MAX = 128;
/** A refresh shows for at least this long, so a fast answer does not flash; and never longer than the cap. */
const MIN_MS = 900;
const CAP_MS = 10_000;

/** Rubber band: the page follows the finger, then more and more slowly, never past MAX (~115 px of pull arms it). */
function rubber(dy: number): number {
  return MAX * Math.tanh((dy * 0.7) / MAX);
}

// ── The leaf ────────────────────────────────────────────────────────────────

/**
 * A small curved leaf: a light-to-deep green body, a pale midrib and a short stem, drawn in a 24-unit box. Its glint
 * (a soft white streak) is a separate layer whose opacity follows how the leaf faces the light, so it flashes as the
 * leaf turns, like a leaf catching the sun.
 */
function LeafBody({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id="nelLeafBody" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <Stop offset="0" stopColor={colors.leafLight} />
          <Stop offset="1" stopColor={colors.leafDark} />
        </LinearGradient>
      </Defs>
      <Path d="M3.2 20.6C3 12.6 8.6 5.4 20.8 3.2C21.4 11.4 15.6 19.4 3.2 20.6Z" fill="url(#nelLeafBody)" />
      <Path d="M3.8 20C8.6 14.6 13.4 9.5 19.6 4.4" stroke={colors.leafRib} strokeWidth={0.9} strokeLinecap="round" fill="none" />
      <Path d="M3.3 20.5L1.7 22.1" stroke={colors.leafDark} strokeWidth={1.1} strokeLinecap="round" />
    </Svg>
  );
}

function LeafGlint({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <RadialGradient id="nelLeafGlint" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={colors.leafGlint} stopOpacity={0.95} />
          <Stop offset="1" stopColor={colors.leafGlint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={11.6} cy={10} rx={5.2} ry={1.5} fill="url(#nelLeafGlint)" transform="rotate(-40 11.6 10)" />
    </Svg>
  );
}

/** One leaf whose glint shows at `glint` (0 to 1). */
function Leaf({ size, glint }: { size: number; glint: Animated.AnimatedInterpolation<number> | number }) {
  return (
    <View style={{ width: size, height: size }}>
      <LeafBody size={size} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: glint }]}><LeafGlint size={size} /></Animated.View>
    </View>
  );
}

// ── How a leaf falls ────────────────────────────────────────────────────────

interface Track { input: number[]; x: number[]; y: number[]; rot: string[]; glint: number[]; opacity: number[] }

/**
 * A falling leaf, sampled: it swings like a pendulum (x = A·sin θ), tilts into each swing (tilt follows cos θ), drifts
 * in its spin, falls a little faster at the bottom of each swing and lifts slightly at its ends, starts slowly (drag),
 * fades in and out, and glints when its face turns to the light.
 */
function track(o: { x0: number; amp: number; swings: number; phase: number; tilt: number; spin: number; fall: number }): Track {
  const N = 28;
  const t: Track = { input: [], x: [], y: [], rot: [], glint: [], opacity: [] };
  for (let k = 0; k < N; k++) {
    const p = k / (N - 1);
    const th = 2 * Math.PI * o.swings * p + o.phase;
    const deg = o.tilt * Math.cos(th) + o.spin * p;
    t.input.push(p);
    t.x.push(o.x0 + o.amp * Math.sin(th));
    t.y.push(o.fall * (0.22 * p * p + 0.78 * p) - 1.6 * Math.sin(th) ** 2);
    t.rot.push(`${deg.toFixed(2)}deg`);
    t.glint.push(Math.max(0, (Math.cos(((deg - 16) * Math.PI) / 180) - 0.9) / 0.1));
    t.opacity.push(p < 0.12 ? p / 0.12 : p > 0.8 ? Math.max(0, (1 - p) / 0.2) : 1);
  }
  return t;
}

/** Five small leaves, each with its own lane, swing, size and pace, started a little apart. */
const FALLERS = [
  { size: 11, ms: 2100, delay: 0, t: track({ x0: -30, amp: 6, swings: 1.3, phase: 0.4, tilt: 34, spin: 25, fall: HOLD - 12 }) },
  { size: 9, ms: 2400, delay: 380, t: track({ x0: 22, amp: 5, swings: 1.1, phase: 2.1, tilt: 28, spin: -30, fall: HOLD - 14 }) },
  { size: 12, ms: 1900, delay: 760, t: track({ x0: -6, amp: 7, swings: 1.5, phase: 1.2, tilt: 38, spin: 18, fall: HOLD - 10 }) },
  { size: 8, ms: 2300, delay: 1150, t: track({ x0: 38, amp: 4, swings: 1.2, phase: 3.0, tilt: 30, spin: 35, fall: HOLD - 16 }) },
  { size: 10, ms: 2000, delay: 1500, t: track({ x0: -42, amp: 5, swings: 1.4, phase: 0.9, tilt: 32, spin: -22, fall: HOLD - 12 }) },
];

function Faller({ f }: { f: (typeof FALLERS)[number] }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: f.ms, easing: Easing.linear, useNativeDriver: true }));
    const start = setTimeout(() => loop.start(), f.delay);
    return () => { clearTimeout(start); loop.stop(); };
  }, [f, v]);
  const num = (out: number[]) => v.interpolate({ inputRange: f.t.input, outputRange: out });
  const rot = v.interpolate({ inputRange: f.t.input, outputRange: f.t.rot });
  return (
    <Animated.View style={[styles.faller, { opacity: num(f.t.opacity), transform: [{ translateX: num(f.t.x) }, { translateY: num(f.t.y) }, { rotate: rot }] }]}>
      <Leaf size={f.size} glint={num(f.t.glint)} />
    </Animated.View>
  );
}

// ── The interaction ─────────────────────────────────────────────────────────

type Phase = 'idle' | 'pulling' | 'refreshing' | 'done';

/**
 * Pull to refresh, the Nel way (every page with onRefresh). Pulling at the top of a page lowers it on a rubber band
 * and a small leaf comes in, turning upright and catching the light at the point where letting go refreshes (one
 * light tick). While the page refreshes, five small leaves fall and sway behind it. Then the page springs back and
 * "Refreshed" shows for a moment with a quiet sound. Lite mode and Reduce Motion keep a still leaf and no sound.
 *
 * On phones the pull is a gesture-handler pan that runs alongside the scroll view's own gesture, so Android's
 * scroller can never swallow it halfway: every pull ends in a refresh or a spring back. The web preview follows
 * touch events instead (browsers cancel pointers they scroll with).
 */
export function LeafRefresh({ onRefresh, refreshing, atTop, inset, children }: {
  onRefresh?: () => void;
  refreshing: boolean;
  /** Whether the scroll view is at its very top right now. */
  atTop: () => boolean;
  /** Where the page's content starts (below the status bar on pages without a header). */
  inset: number;
  children: ReactNode;
}) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const offline = usePrefs((s) => s.scenario === 'offline');
  const still = useStill();
  const pull = useRef(new Animated.Value(0)).current;
  const toast = useRef(new Animated.Value(0)).current;
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [doneText, setDoneText] = useState('');
  const phaseRef = useRef<Phase>('idle');
  const g = useRef({ startX: 0, startY: 0, ok: false, armed: false, since: 0 }).current;
  // The latest props for the gesture callbacks, which are made once.
  const live = useRef({ onRefresh, atTop, lite, still, offline, t });
  live.current = { onRefresh, atTop, lite, still, offline, t };

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const springTo = (v: number) => Animated.spring(pull, { toValue: v, useNativeDriver: true, damping: 24, stiffness: 240, mass: 0.9 }).start();

  const finish = () => {
    if (phaseRef.current !== 'refreshing') return;
    const L = live.current;
    setPhase('done');
    setDoneText(L.offline ? L.t('rf.offline') : L.t('rf.done'));
    springTo(0);
    if (!L.offline) {
      tapFeedback('light', L.lite);
      if (!L.still) playCue('refresh');
    }
    toast.setValue(0);
    Animated.sequence([
      Animated.timing(toast, { toValue: 1, duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
      Animated.delay(1100),
      Animated.timing(toast, { toValue: 0, duration: 240, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
    ]).start(() => { if (phaseRef.current === 'done') setPhase('idle'); });
  };

  // Done when the page's data is back (after the minimum time), or at the cap.
  useEffect(() => {
    if (phase !== 'refreshing') return;
    const elapsed = Date.now() - g.since;
    const wait = refreshing && elapsed < CAP_MS ? CAP_MS - elapsed : Math.max(0, MIN_MS - elapsed);
    const timer = setTimeout(finish, wait);
    return () => clearTimeout(timer);
  }, [phase, refreshing]); // eslint-disable-line react-hooks/exhaustive-deps

  const release = () => {
    if (phaseRef.current !== 'pulling') return;
    if (g.armed && live.current.onRefresh) {
      g.since = Date.now();
      setPhase('refreshing');
      springTo(HOLD);
      live.current.onRefresh();
    } else {
      setPhase('idle');
      springTo(0);
    }
  };
  const releaseRef = useRef(release);
  releaseRef.current = release;
  /** One step of a pull: the finger is `dy` below where it started. */
  const follow = (dy: number) => {
    const d = rubber(Math.max(0, dy));
    pull.setValue(d);
    if (!g.armed && d >= ARM) { g.armed = true; selectFeedback(live.current.lite); }
    else if (g.armed && d < ARM - 8) g.armed = false;
  };

  /*
   * The web preview: browsers claim a vertical drag for their own scrolling and cancel the pointer, so there the pull
   * follows plain touch events, which keep coming during the browser's pan.
   */
  const web = useRef({ tracking: false, locked: false }).current;
  const touchPoint = (e: GestureResponderEvent) => {
    const n = e.nativeEvent as unknown as { pageX?: number; pageY?: number; touches?: ArrayLike<{ pageX: number; pageY: number }>; changedTouches?: ArrayLike<{ pageX: number; pageY: number }> };
    if (typeof n.pageX === 'number' && typeof n.pageY === 'number') return { x: n.pageX, y: n.pageY };
    const p = n.touches?.[0] ?? n.changedTouches?.[0];
    return { x: p?.pageX ?? 0, y: p?.pageY ?? 0 };
  };
  const webTouch = Platform.OS === 'web' ? {
    onTouchStart: (e: GestureResponderEvent) => {
      const p = touchPoint(e);
      g.startX = p.x; g.startY = p.y; g.armed = false;
      web.tracking = phaseRef.current !== 'refreshing' && live.current.atTop(); web.locked = false;
    },
    onTouchMove: (e: GestureResponderEvent) => {
      if (!web.tracking) return;
      const p = touchPoint(e);
      const dx = p.x - g.startX, dy = p.y - g.startY;
      if (!web.locked) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (dy <= 0 || Math.abs(dy) <= Math.abs(dx) * 1.2 || !live.current.atTop()) { web.tracking = false; return; }
        web.locked = true;
        phaseRef.current = 'pulling'; setPhaseState('pulling');
      }
      follow(dy);
    },
    onTouchEnd: () => { if (web.locked) releaseRef.current(); web.tracking = false; web.locked = false; },
    onTouchCancel: () => { if (web.locked) releaseRef.current(); web.tracking = false; web.locked = false; },
  } : null;

  const followRef = useRef(follow);
  followRef.current = follow;
  const scrollGesture = useMemo(() => Gesture.Native(), []);
  const pullGesture = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .manualActivation(true)
    .simultaneousWithExternalGesture(scrollGesture)
    .onTouchesDown((e) => {
      const p = e.allTouches[0];
      g.startX = p?.absoluteX ?? 0; g.startY = p?.absoluteY ?? 0;
      g.ok = phaseRef.current !== 'refreshing' && live.current.atTop();
      g.armed = false;
    })
    .onTouchesMove((e, state) => {
      if (!g.ok) { state.fail(); return; }
      const p = e.allTouches[0];
      if (!p) return;
      const dx = p.absoluteX - g.startX, dy = p.absoluteY - g.startY;
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      // Only a downward drag at the very top is a pull; a sideways swipe or a scroll up is not.
      if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && live.current.atTop()) state.activate();
      else state.fail();
    })
    .onStart(() => { phaseRef.current = 'pulling'; setPhaseState('pulling'); })
    .onUpdate((e) => followRef.current(e.translationY))
    .onEnd(() => releaseRef.current())
    // Whatever happens to the gesture (cancelled, taken over), the page never stays half pulled.
    .onFinalize(() => { if (phaseRef.current === 'pulling') releaseRef.current(); }),
  [scrollGesture, g, pull]);

  if (!onRefresh) return <>{children}</>;

  // The pull leaf: in with the pull, turning upright, glinting as it reaches the refresh point.
  const pullLeaf = {
    opacity: phase === 'refreshing' && !still ? 0 : pull.interpolate({ inputRange: [10, ARM * 0.7], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: pull.interpolate({ inputRange: [0, ARM, MAX], outputRange: [-10, 0, 6], extrapolate: 'clamp' }) },
      { rotate: still ? '0deg' : pull.interpolate({ inputRange: [0, ARM, MAX], outputRange: ['-80deg', '-8deg', '0deg'], extrapolate: 'clamp' }) },
      { scale: pull.interpolate({ inputRange: [0, ARM - 1, ARM, ARM + 10], outputRange: [0.75, 0.95, 1.12, 1], extrapolate: 'clamp' }) },
    ],
  };
  const pullGlint = pull.interpolate({ inputRange: [ARM - 14, ARM, ARM + 16], outputRange: [0, 1, 0.25], extrapolate: 'clamp' });

  const body = (
      <View style={styles.flex} collapsable={false} {...(webTouch ?? {})}>
        <View pointerEvents="none" style={[styles.layer, { top: inset, height: HOLD + 8 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.pullLeaf, pullLeaf]}><Leaf size={14} glint={pullGlint} /></Animated.View>
          {phase === 'refreshing' && !still ? FALLERS.map((f, i) => <Faller key={i} f={f} />) : null}
        </View>
        <Animated.View style={[styles.flex, { transform: [{ translateY: pull }] }]} testID="leaf-refresh">
          {webTouch ? children : <GestureDetector gesture={scrollGesture}>{children}</GestureDetector>}
        </Animated.View>
        {phase === 'done' ? (
          <Animated.View
            pointerEvents="none"
            accessibilityLiveRegion="polite"
            style={[styles.toastWrap, { top: inset + space.sm, opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }]}
          >
            <View style={styles.toast} testID="refreshed">
              <Svg width={9} height={9} viewBox="611 134 72 72"><Path d={LEAF_PATH} fill={colors.logoGreen} /></Svg>
              <Txt variant="caption" tone="textMuted">{doneText}</Txt>
            </View>
          </Animated.View>
        ) : null}
      </View>
  );
  return webTouch ? body : <GestureDetector gesture={pullGesture}>{body}</GestureDetector>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  layer: { position: 'absolute', left: 0, right: 0, alignItems: 'center', overflow: 'hidden' },
  pullLeaf: { position: 'absolute', top: (HOLD - 14) / 2 },
  faller: { position: 'absolute', top: 2 },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 5 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3,
    borderRadius: radius.pill, backgroundColor: colors.notePill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.notePillEdge,
  },
});
