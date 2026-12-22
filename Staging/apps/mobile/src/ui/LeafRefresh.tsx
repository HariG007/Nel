import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useT } from '../lib/i18n';
import { selectFeedback, tapFeedback } from '../lib/haptics';
import { playCue } from '../lib/sound';
import { LEAF_PATH } from './logoGeometry';
import { useStill } from './Motion';
import { Txt } from './Text';

/** How far the page has to travel before letting go refreshes it, and where it rests while refreshing. */
const ARM = 72;
const HOLD = 64;
const MAX = 128;
/** A refresh shows for at least this long, so a fast answer does not flash; and never longer than the cap. */
const MIN_MS = 900;
const CAP_MS = 10_000;
const FALL_MS = 1500;

/** The logo's leaf, on its own: the falling leaves and the pull leaf are the brand leaf. */
function Leaf({ size, fill }: { size: number; fill: string }) {
  return (
    <Svg width={size} height={size} viewBox="611 134 72 72">
      <Path d={LEAF_PATH} fill={fill} />
    </Svg>
  );
}

/**
 * Rubber band: the page follows the finger, then more and more slowly, and never past MAX. About 115 px of finger
 * travel reaches the refresh point; a long pull settles near 115 px.
 */
function rubber(dy: number): number {
  return MAX * Math.tanh((dy * 0.7) / MAX);
}

type Phase = 'idle' | 'pulling' | 'refreshing' | 'done';

/** The finger's page position: on phones the event has it; on the web it sits on the first touch. */
function point(e: GestureResponderEvent): { x: number; y: number } {
  const n = e.nativeEvent as unknown as { pageX?: number; pageY?: number; touches?: ArrayLike<{ pageX: number; pageY: number }>; changedTouches?: ArrayLike<{ pageX: number; pageY: number }> };
  if (typeof n.pageX === 'number' && typeof n.pageY === 'number') return { x: n.pageX, y: n.pageY };
  const t = n.touches?.[0] ?? n.changedTouches?.[0];
  return { x: t?.pageX ?? 0, y: t?.pageY ?? 0 };
}

/**
 * Pull to refresh, the Nel way (all screens with onRefresh). Pulling at the top of a page lowers it and a leaf comes
 * in, turning as you pull; at the point where letting go refreshes, it settles with one light tick. While the page
 * refreshes, three leaves drift down and sway behind it. When it is done the page springs back, "Refreshed" shows
 * for a moment with a quiet sound. Lite mode and Reduce Motion keep a still leaf and no sound.
 *
 * Touch-driven on every platform (Android has no overscroll), the page moves by a transform on the native driver.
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
  const fall = useRef(new Animated.Value(0)).current;
  const toast = useRef(new Animated.Value(0)).current;
  const [phase, setPhase] = useState<Phase>('idle');
  const [doneText, setDoneText] = useState('');
  const g = useRef({ startX: 0, startY: 0, tracking: false, locked: false, armed: false, dist: 0, since: 0 }).current;
  const phaseRef = useRef<Phase>('idle');
  const set = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  const springTo = (v: number) => Animated.spring(pull, { toValue: v, useNativeDriver: true, damping: 22, stiffness: 220, mass: 0.9 }).start();

  // While refreshing: the leaves fall in a loop.
  useEffect(() => {
    if (phase !== 'refreshing' || still) return;
    fall.setValue(0);
    const loop = Animated.loop(Animated.timing(fall, { toValue: 1, duration: FALL_MS, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [phase, still, fall]);

  // Done when the screen's data has come back (and the minimum time has passed), or at the cap.
  useEffect(() => {
    if (phase !== 'refreshing') return;
    const elapsed = Date.now() - g.since;
    if (refreshing && elapsed < CAP_MS) {
      const cap = setTimeout(() => finish(), CAP_MS - elapsed);
      return () => clearTimeout(cap);
    }
    const wait = setTimeout(() => finish(), Math.max(0, MIN_MS - elapsed));
    return () => clearTimeout(wait);
  }, [phase, refreshing]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = () => {
    if (phaseRef.current !== 'refreshing') return;
    set('done');
    setDoneText(offline ? t('rf.offline') : t('rf.done'));
    springTo(0);
    if (!offline) {
      tapFeedback('light', lite);
      if (!still) playCue('refresh');
    }
    toast.setValue(0);
    Animated.sequence([
      Animated.timing(toast, { toValue: 1, duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
      Animated.delay(1100),
      Animated.timing(toast, { toValue: 0, duration: 240, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
    ]).start(() => { if (phaseRef.current === 'done') set('idle'); });
  };

  if (!onRefresh) return <>{children}</>;

  const onTouchStart = (e: GestureResponderEvent) => {
    if (phaseRef.current === 'refreshing') return;
    const p0 = point(e);
    g.startX = p0.x; g.startY = p0.y;
    g.tracking = atTop(); g.locked = false; g.armed = false; g.dist = 0;
  };
  const onTouchMove = (e: GestureResponderEvent) => {
    if (!g.tracking) return;
    const p1 = point(e);
    const dx = p1.x - g.startX;
    const dy = p1.y - g.startY;
    if (!g.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      // A sideways swipe (a row of chips) or a push up (scrolling) is not a pull.
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || !atTop()) { g.tracking = false; return; }
      g.locked = true;
      set('pulling');
    }
    g.dist = rubber(Math.max(0, dy));
    pull.setValue(g.dist);
    if (!g.armed && g.dist >= ARM) { g.armed = true; selectFeedback(lite); }
    else if (g.armed && g.dist < ARM - 8) g.armed = false;
  };
  const onTouchEnd = () => {
    if (!g.tracking || !g.locked) { g.tracking = false; return; }
    g.tracking = false;
    if (g.armed) {
      g.since = Date.now();
      set('refreshing');
      springTo(HOLD);
      onRefresh();
    } else {
      set('idle');
      springTo(0);
    }
  };

  // The pull leaf: comes in with the pull and turns towards upright; it gives way to the falling ones.
  const pullLeaf = {
    opacity: phase === 'refreshing' && !still ? 0 : pull.interpolate({ inputRange: [10, ARM * 0.7], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: pull.interpolate({ inputRange: [0, ARM, MAX], outputRange: [-14, 0, 10], extrapolate: 'clamp' }) },
      { rotate: still ? '0deg' : pull.interpolate({ inputRange: [0, ARM], outputRange: ['-70deg', '0deg'], extrapolate: 'clamp' }) },
      { scale: pull.interpolate({ inputRange: [0, ARM - 1, ARM, MAX], outputRange: [0.7, 0.96, 1.08, 1.08], extrapolate: 'clamp' }) },
    ],
  };

  return (
    <View style={styles.flex}>
      <View pointerEvents="none" style={[styles.layer, { top: inset, height: MAX }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.pullLeaf, pullLeaf]}><Leaf size={26} fill={colors.logoGreen} /></Animated.View>
        {phase === 'refreshing' && !still ? FALLERS.map((f) => {
          const p = Animated.modulo(Animated.add(fall, f.offset), 1);
          return (
            <Animated.View
              key={f.offset}
              style={[styles.faller, {
                opacity: p.interpolate({ inputRange: [0, 0.14, 0.72, 1], outputRange: [0, 1, 0.9, 0] }),
                transform: [
                  { translateX: p.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [f.x, f.x + f.sway, f.x, f.x - f.sway, f.x] }) },
                  { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [-6, HOLD - 18] }) },
                  { rotate: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${f.r0}deg`, `${f.r0 + 28}deg`, `${f.r0 + 10}deg`] }) },
                  { scale: f.scale },
                ],
              }]}
            >
              <Leaf size={18} fill={f.fill} />
            </Animated.View>
          );
        }) : null}
      </View>
      <Animated.View
        style={[styles.flex, { transform: [{ translateY: pull }] }]}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        testID="leaf-refresh"
      >
        {children}
      </Animated.View>
      {phase === 'done' ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.toastWrap, { top: inset + space.sm, opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] }]}
        >
          <View style={styles.toast} testID="refreshed">
            <Leaf size={14} fill={colors.logoGreen} />
            <Txt variant="smallStrong">{doneText}</Txt>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Three leaves, a third of a fall apart, each with its own lane, sway, turn and size. */
const FALLERS = [
  { offset: 0, x: -26, sway: 7, r0: -30, scale: 0.9, fill: colors.logoGreen },
  { offset: 0.34, x: 4, sway: 9, r0: 10, scale: 1, fill: colors.accent },
  { offset: 0.67, x: 28, sway: 6, r0: -10, scale: 0.78, fill: colors.logoGreen },
] as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  layer: { position: 'absolute', left: 0, right: 0, alignItems: 'center', overflow: 'hidden' },
  pullLeaf: { position: 'absolute', top: (HOLD - 26) / 2 },
  faller: { position: 'absolute', top: 0 },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 5 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
});
