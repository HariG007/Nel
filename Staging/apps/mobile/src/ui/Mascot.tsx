import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PixelRatio, Platform, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useFocusEffect } from 'expo-router';
import type { MascotId } from '@nel/shared';
import { LOOK_CENTRE, MASCOT_ART, MOOD } from '../lib/mascots';
import { useAppActive, useLatest } from '../lib/live';
import { selectFeedback, tapFeedback } from '../lib/haptics';
import { usePrefs } from '../state/prefs';
import { useStill } from './Motion';

/**
 * Your mascot instead of a photo (founder, 24 Dec 2026; characters and behaviour from page-mascot, MIT). It looks
 * around and blinks on its own, turns its head towards your finger (touch and hold, then drag; a mouse just
 * hovers), and a tap boops it: a blink, then a heart, sparkle or grin with a small squash. Four quick boops make
 * it dizzy; left alone for a while it dozes off until you touch it.
 *
 * Each frame is one cell of a 3 × 3 sprite sheet, shown by moving the sheet behind a clipped box: no decoding per
 * frame, no re-layout, and both sheets stay mounted so a change never flashes. The idle loop runs only while the
 * screen is in front and the app is open; Lite mode and Reduce motion keep it still (a boop still answers).
 */

const NATIVE = Platform.OS !== 'web';
/** The 360 px cell, and the square inside it that holds the head and shoulders. */
const CELL = 360, CROP_X = 28, CROP_Y = 6, CROP = 304;
/** Within this share of the radius it looks straight at you. */
const DEAD = 0.22;
/** Radians of slack between two directions, so it does not flicker on a border. */
const SLACK = 0.12;
/** The direction cell for each eighth of a turn, from "right" going clockwise (screen y points down). */
const SECTOR_CELL = [5, 8, 7, 6, 3, 0, 1, 2] as const;
const GLANCES = [3, 5, 1, 0, 2, 7] as const;
const PAYOFFS = [MOOD.heart, MOOD.sparkle, MOOD.delighted] as const;
const DIZZY_BOOPS = 4, DIZZY_WINDOW = 1600, DIZZY_MS = 1100;
const SLEEP_AFTER = 45_000;

const px = (v: number) => PixelRatio.roundToNearestPixel(v);

export const Mascot = memo(function Mascot({ id, size, interactive = false, label, hint, testID }: {
  id: MascotId;
  size: number;
  /** Touch, boop, idle motion. Off: a still portrait (lists, a blocked profile). */
  interactive?: boolean;
  label: string;
  /** What a tap does, for screen readers ("Double tap to boop"). */
  hint?: string;
  testID?: string;
}) {
  const art = MASCOT_ART[id] ?? MASCOT_ART.frog;
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const active = useAppActive();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const alive = interactive && focused && active && !still;

  const [look, setLook] = useState<number>(LOOK_CENTRE);
  const [mood, setMood] = useState<number | null>(null);
  const squash = useRef(new Animated.Value(0)).current;

  // Timers belong to the mascot: all are cleared when it goes away. `seq` cancels a running boop when a new one starts.
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((ms: number, fn: () => void) => {
    const h = setTimeout(() => { timers.current.delete(h); fn(); }, ms);
    timers.current.add(h);
  }, []);
  useEffect(() => () => { for (const h of timers.current) clearTimeout(h); timers.current.clear(); }, []);
  const seq = useRef(0);
  const busyUntil = useRef(0);
  const touching = useRef(false);
  const lastTouch = useRef(Date.now());
  const asleep = useRef(false);
  const sector = useRef(-1);
  const boops = useRef<number[]>([]);
  const payoff = useRef(0);

  const show = useCallback((m: number | null, forMs?: number) => {
    const s = ++seq.current;
    setMood(m);
    if (forMs) later(forMs, () => { if (seq.current === s) setMood(null); });
    return s;
  }, [later]);

  // Idle: a blink most of the time, sometimes a glance; asleep after a long quiet spell.
  useEffect(() => {
    if (!alive) return;
    lastTouch.current = Date.now();
    asleep.current = false;
    setMood(null);
    let h: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = Date.now();
      if (!touching.current && now >= busyUntil.current && !asleep.current) {
        if (now - lastTouch.current > SLEEP_AFTER) {
          asleep.current = true;
          setLook(LOOK_CENTRE);
          show(MOOD.sleepy);
        } else if (Math.random() < 0.62) {
          busyUntil.current = now + 400;
          const s = show(MOOD.blink, 140);
          if (Math.random() < 0.2) later(260, () => { if (seq.current === s) show(MOOD.blink, 120); });
        } else {
          const c = GLANCES[Math.floor(Math.random() * GLANCES.length)]!;
          const hold = 800 + Math.random() * 500;
          busyUntil.current = now + hold + 200;
          setLook(c);
          later(hold, () => { if (!touching.current) setLook(LOOK_CENTRE); });
        }
      }
      h = setTimeout(tick, 2600 + Math.random() * 2400);
    };
    h = setTimeout(tick, 1800);
    return () => clearTimeout(h);
  }, [alive, later, show]);

  /** Wakes a dozing mascot; true when this touch was spent on waking it. */
  const wake = () => {
    lastTouch.current = Date.now();
    if (!asleep.current) return false;
    asleep.current = false;
    show(MOOD.surprised, 420);
    return true;
  };

  const lookAt = (x: number, y: number) => {
    const dx = x - size / 2, dy = y - size * 0.45;
    if (Math.hypot(dx, dy) < (DEAD * size) / 2) { sector.current = -1; setLook(LOOK_CENTRE); return; }
    const a = Math.atan2(dy, dx);
    let s = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
    if (sector.current >= 0 && s !== sector.current) {
      const centre = sector.current * (Math.PI / 4);
      const off = Math.abs(Math.atan2(Math.sin(a - centre), Math.cos(a - centre)));
      if (off < Math.PI / 8 + SLACK) s = sector.current;
    }
    sector.current = s;
    setLook(SECTOR_CELL[s]!);
  };

  const touchStart = (x: number, y: number) => {
    touching.current = true;
    if (wake()) return;
    if (mood === null || mood === MOOD.blink) lookAt(x, y);
  };
  const touchEnd = () => {
    touching.current = false;
    lastTouch.current = Date.now();
    // A short wait: a tap that turns into a drag ends one gesture and starts the next in the same moment.
    later(90, () => { if (!touching.current) { sector.current = -1; setLook(LOOK_CENTRE); } });
  };

  const boop = () => {
    const now = Date.now();
    lastTouch.current = now;
    if (asleep.current) { wake(); return; }
    if (!still) {
      squash.setValue(0);
      Animated.timing(squash, { toValue: 1, duration: 420, easing: Easing.linear, useNativeDriver: NATIVE }).start();
    }
    boops.current = [...boops.current.filter((t) => now - t < DIZZY_WINDOW), now];
    if (boops.current.length >= DIZZY_BOOPS) {
      boops.current = [];
      busyUntil.current = now + DIZZY_MS + 200;
      tapFeedback('light', lite);
      show(MOOD.dizzy, DIZZY_MS);
      return;
    }
    selectFeedback(lite);
    busyUntil.current = now + 700;
    const p = PAYOFFS[payoff.current++ % PAYOFFS.length]!;
    const s = show(MOOD.blink);
    later(120, () => { if (seq.current === s) show(p, 440); });
  };

  // Built once; the handlers read the latest closures, so a re-render never drops a touch in progress.
  const live = useLatest({ lookAt, touchStart, touchEnd, boop });
  const gesture = useMemo(() => {
    const tap = Gesture.Tap().runOnJS(true).maxDistance(14)
      .onBegin((e) => live.current.touchStart(e.x, e.y))
      .onEnd((_e, ok) => { if (ok) live.current.boop(); })
      .onFinalize(() => live.current.touchEnd());
    const follow = Gesture.Pan().runOnJS(true).activateAfterLongPress(180)
      .onStart((e) => { live.current.touchStart(e.x, e.y); live.current.lookAt(e.x, e.y); })
      .onUpdate((e) => live.current.lookAt(e.x, e.y))
      .onFinalize(() => live.current.touchEnd());
    const hover = Gesture.Hover().runOnJS(true)
      .onUpdate((e) => live.current.lookAt(e.x, e.y))
      .onEnd(() => live.current.touchEnd());
    return Gesture.Simultaneous(hover, Gesture.Race(follow, tap));
  }, [live]);

  const k = px((size * CELL) / CROP);
  const sheet = { width: k * 3, height: k * 3 };
  const at = (cell: number) => ({
    transform: [
      { translateX: px(-((cell % 3) * k + (CROP_X * k) / CELL)) },
      { translateY: px(-(Math.floor(cell / 3) * k + (CROP_Y * k) / CELL)) },
    ],
  });
  const squashStyle = {
    transformOrigin: '50% 78%',
    transform: [
      { scaleX: squash.interpolate({ inputRange: [0, 0.3, 0.6, 0.8, 1], outputRange: [1, 1.1, 0.95, 1.03, 1] }) },
      { scaleY: squash.interpolate({ inputRange: [0, 0.3, 0.6, 0.8, 1], outputRange: [1, 0.86, 1.08, 0.97, 1] }) },
    ],
  };

  const body = (
    <View
      testID={testID}
      style={{ width: size, height: size }}
      accessible
      accessibilityRole={interactive ? 'button' : 'image'}
      accessibilityLabel={label}
      accessibilityHint={interactive ? hint : undefined}
      accessibilityActions={interactive ? [{ name: 'activate' }] : undefined}
      onAccessibilityAction={interactive ? (e: AccessibilityActionEvent) => { if (e.nativeEvent.actionName === 'activate') boop(); } : undefined}
    >
      <Animated.View style={[styles.clip, squashStyle]}>
        <Image source={art.looks} style={[styles.sheet, sheet, at(look), mood !== null && styles.hidden]} fadeDuration={0} accessibilityIgnoresInvertColors />
        <Image source={art.moods} style={[styles.sheet, sheet, at(mood ?? 0), mood === null && styles.hidden]} fadeDuration={0} accessibilityIgnoresInvertColors />
      </Animated.View>
    </View>
  );
  return interactive ? <GestureDetector gesture={gesture}>{body}</GestureDetector> : body;
});

/** The mascot's face, still and small: lists, the drawer, a chat row. */
export const MascotFace = memo(function MascotFace({ id, size }: { id: MascotId; size: number }) {
  const art = MASCOT_ART[id] ?? MASCOT_ART.frog;
  return <Image source={art.face} style={{ width: size, height: size }} fadeDuration={0} accessibilityIgnoresInvertColors />;
});

const styles = StyleSheet.create({
  clip: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  sheet: { position: 'absolute', top: 0, left: 0 },
  hidden: { opacity: 0 },
});
