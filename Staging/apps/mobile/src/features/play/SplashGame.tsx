import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { color as colors, SPLASH_MS, splashStage, type SplashDrop } from '@nel/shared';
import { Cloud, Drop, SeedlingPot } from '../../ui/Game';
import { playCue } from '../../lib/sound';
import { selectFeedback } from '../../lib/haptics';

/*
 * Splash's play area (S42). Drops fall from the cloud on a schedule the server chose; the player slides the pot to
 * catch them. Each drop falls on the native thread with a linear timing; where a drop is at any moment is known from
 * the schedule and the clock, so catches are worked out here each frame without reading animated values back.
 * The pot follows the finger anywhere in the play area. Pausing stops the clock and every drop; resuming carries on.
 */

const NATIVE = Platform.OS !== 'web';
const DROP = 26; // drop width, dp
const POT = 84; // pot width, dp
const CATCH_BAND = 26; // how deep into the pot's mouth a drop still counts, dp
const REACH = POT * 0.36 + DROP * 0.3; // how far from the pot's centre a drop is still caught (the rim, a little forgiving)

interface Live { d: SplashDrop; v: Animated.Value; caught: boolean }
interface Burst { id: number; x: number; y: number; v: Animated.Value; golden: boolean }

export interface SplashGameProps {
  schedule: readonly SplashDrop[];
  paused: boolean;
  /** Lite mode or Reduce Motion: no bursts or bounce, drops still fall. */
  still: boolean;
  lite: boolean;
  sounds: boolean;
  onScore: (score: number, combo: number) => void;
  onTick: (msLeft: number) => void;
  onEnd: (caught: number[], pausedMs: number) => void;
}

export function SplashGame({ schedule, paused, still, lite, sounds, onScore, onTick, onEnd }: SplashGameProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<Live[]>([]);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [stage, setStage] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [run, setRun] = useState(0); // bumped on resume, to restart the frame loop
  const potX = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const st = useRef({
    started: 0, pausedAt: 0, pausedMs: 0, next: 0, x: 0.5, caught: [] as number[], score: 0, combo: 0, done: false,
    live: [] as Live[], burstSeq: 0, lastTick: 0, missed: new Set<number>(),
  }).current;
  const cb = useRef({ onScore, onTick, onEnd });
  cb.current = { onScore, onTick, onEnd };

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize({ w: width, h: height });
    potX.setValue(st.x * width - POT / 2);
  }, [potX, st]);

  const moveTo = useCallback((x: number) => {
    if (!size.w) return;
    const half = POT / 2;
    const cx = Math.max(half, Math.min(size.w - half, x));
    st.x = cx / size.w;
    potX.setValue(cx - half);
  }, [size.w, potX, st]);

  const elapsed = () => (st.pausedAt ? st.pausedAt : Date.now()) - st.started - st.pausedMs;

  const fall = (l: Live, from: number) => {
    Animated.timing(l.v, { toValue: 1, duration: Math.max(1, (1 - from) * l.d.fall), easing: Easing.linear, useNativeDriver: NATIVE }).start();
  };

  // The clock: spawn, catch, miss, end.
  useEffect(() => {
    if (!size.h || st.done) return;
    if (!st.started) st.started = Date.now();
    let raf = 0;
    const potH = POT * 1.15;
    const potTop = size.h - potH + potH * (48 / 92); // the pot's mouth (the rim in the drawing)
    const step = () => {
      if (st.done || st.pausedAt) return;
      const t = elapsed();
      let changed = false;
      // New drops whose time has come.
      while (st.next < schedule.length && schedule[st.next]!.at <= t) {
        const d = schedule[st.next]!;
        const from = Math.min(0.99, Math.max(0, (t - d.at) / d.fall));
        const l: Live = { d, v: new Animated.Value(from), caught: false };
        st.live.push(l);
        fall(l, from);
        st.next += 1;
        changed = true;
      }
      // Catches and misses, from where each drop must be now.
      const span = size.h + DROP * 1.3;
      const keep: Live[] = [];
      for (const l of st.live) {
        const p = (t - l.d.at) / l.d.fall;
        const bottom = p * span; // the drop's lowest point, from the top of the area
        const dx = Math.abs(l.d.x * size.w - st.x * size.w);
        if (!l.caught && bottom >= potTop && bottom <= potTop + CATCH_BAND && dx <= REACH) {
          l.caught = true;
          l.v.stopAnimation();
          st.caught.push(l.d.id);
          st.combo += 1;
          st.score += l.d.golden ? 3 : 1;
          cb.current.onScore(st.score, st.combo);
          const s = splashStage(st.score);
          setStage((o) => (o === s ? o : s));
          if (sounds && !lite) playCue('refresh');
          selectFeedback(lite);
          if (!still) {
            const b: Burst = { id: ++st.burstSeq, x: l.d.x * size.w, y: potTop, v: new Animated.Value(0), golden: l.d.golden };
            setBursts((o) => [...o.slice(-5), b]);
            Animated.timing(b.v, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(() => {
              setBursts((o) => o.filter((x) => x.id !== b.id));
            });
            bob.setValue(0);
            Animated.sequence([
              Animated.timing(bob, { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
              Animated.spring(bob, { toValue: 0, stiffness: 300, damping: 11, mass: 1, useNativeDriver: NATIVE }),
            ]).start();
          }
          changed = true;
          continue;
        }
        if (!l.caught && !st.missed.has(l.d.id) && bottom > potTop + CATCH_BAND) {
          // Missed: the combo breaks, once per drop; the drop falls on out of sight.
          st.missed.add(l.d.id);
          if (st.combo) { st.combo = 0; cb.current.onScore(st.score, 0); }
        }
        if (p < 1.02 && !l.caught) keep.push(l);
        else changed = true;
      }
      st.live = keep;
      if (changed) setLive([...st.live]);
      // A few clock updates a second are enough for the timer.
      if (t - st.lastTick >= 100) { st.lastTick = t; cb.current.onTick(Math.max(0, SPLASH_MS - t)); }
      if (t >= SPLASH_MS) {
        st.done = true;
        cb.current.onTick(0);
        cb.current.onEnd([...st.caught], st.pausedMs);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [size.h, size.w, schedule, sounds, lite, still, run]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pause and resume: the clock stops, and so does every drop.
  useEffect(() => {
    if (!st.started || st.done) return;
    if (paused && !st.pausedAt) {
      st.pausedAt = Date.now();
      for (const l of st.live) l.v.stopAnimation();
    } else if (!paused && st.pausedAt) {
      st.pausedMs += Date.now() - st.pausedAt;
      st.pausedAt = 0;
      const t = elapsed();
      for (const l of st.live) fall(l, Math.min(0.999, Math.max(0, (t - l.d.at) / l.d.fall)));
      setLive([...st.live]);
      setRun((r) => r + 1);
    }
  }, [paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const span = size.h + DROP * 1.3;
  const potStyle = useMemo(() => ({
    transform: [
      { translateX: potX },
      { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) },
      { scaleX: bob.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
      { scaleY: bob.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) },
    ],
  }), [potX, bob]);

  return (
    <View
      style={styles.area}
      onLayout={onLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => moveTo(e.nativeEvent.locationX)}
      onResponderMove={(e) => moveTo(e.nativeEvent.locationX)}
      testID="splash-area"
    >
      <View pointerEvents="none" style={styles.cloud}><Cloud width={Math.min(260, size.w * 0.7 || 200)} /></View>
      {size.w > 0 ? live.map((l) => (
        <Animated.View
          key={l.d.id}
          pointerEvents="none"
          testID={`drop-${l.d.id}`}
          style={[
            styles.drop,
            {
              left: l.d.x * size.w - DROP / 2,
              transform: [{ translateY: l.v.interpolate({ inputRange: [0, 1], outputRange: [-DROP * 1.3, span - DROP * 1.3] }) }],
            },
          ]}
        >
          <Drop size={DROP} golden={l.d.golden} />
        </Animated.View>
      )) : null}
      {bursts.map((b) => (
        <View key={b.id} pointerEvents="none" style={[styles.burst, { left: b.x - 30, top: b.y - 30 }]}>
          {[0, 1, 2, 3, 4].map((i) => {
            const a = -Math.PI / 2 + ((i - 2) / 4) * Math.PI * 0.9;
            return (
              <Animated.View
                key={i}
                style={[
                  styles.spark,
                  { backgroundColor: b.golden ? colors.gold : colors.dropMid },
                  {
                    opacity: b.v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                    transform: [
                      { translateX: b.v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * 24] }) },
                      { translateY: b.v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * 22] }) },
                      { scale: b.v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>
      ))}
      <Animated.View pointerEvents="none" style={[styles.pot, potStyle]} testID="splash-pot">
        <SeedlingPot width={POT} stage={stage} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, overflow: 'hidden' },
  cloud: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  drop: { position: 'absolute', top: 0, width: DROP },
  burst: { position: 'absolute', width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  spark: { position: 'absolute', width: 7, height: 7, borderRadius: 3.5 },
  pot: { position: 'absolute', bottom: 0, left: 0, width: POT },
});
