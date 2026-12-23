import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { color as colors, radius, shadow, talkLayout, talkUnits, type TalkAnchor } from '@nel/shared';
import { Txt } from './Text';

/**
 * The plant talks (founder, 23 Dec 2026): every few seconds a short line ("Hey, sunshine!") comes out of the
 * illustration. A node lights up on a leaf, pulses like a voice, draws a fine line up to a bubble, and the line
 * is typed out with each letter sharpening out of a blur while small voice bars move. Then it all folds back and
 * the next line waits.
 *
 * - The points it speaks from belong to the illustration (photos.ts), as fractions of the art's box, so any art
 *   can bring its own; the bubble and line are placed by domain/stage.ts and always stay on the stage.
 * - Everything moves on the native thread; timers are cleared when the line ends, the page changes, the screen is
 *   covered or the app goes to the background, so nothing runs unseen and nothing can be left half way.
 * - Lite mode and Reduce Motion: the line shows still (no typing, no pulse) and changes now and then.
 * - It is decoration: screen readers skip it (the illustration keeps its own label).
 */

const NATIVE = Platform.OS !== 'web';
const EASE = Easing.bezier(0.23, 1, 0.32, 1);
const FIRST = 1400; // after the page settles
const GAP = 4600; // between lines
const HOLD = 2600; // a line stays this long once typed
const STILL_HOLD = 6000;
const UNIT_MS = 38; // typing speed, per letter (per word in Tamil and Kannada: see talkUnits)
const BUBBLE_TOP = 6;
const DOT = 12;

export interface TalkGeometry { stageW: number; artLeft: number; artTop: number; artW: number; artH: number }

/** True while the app is in the foreground. */
function useAppActive(): boolean {
  const [on, setOn] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setOn(s !== 'background'));
    return () => sub.remove();
  }, []);
  return on;
}

export const PlantTalk = memo(function PlantTalk({ lines, anchors, geometry, active, still, onTalking }: {
  /** The lines in the order they are said. */
  lines: readonly string[];
  anchors: readonly TalkAnchor[];
  geometry: TalkGeometry;
  /** The illustration is the page in front and the screen is on top. */
  active: boolean;
  still: boolean;
  /** The plant holds still while it talks (its sway would pull the leaf away from the line). */
  onTalking: (on: boolean) => void;
}) {
  const appOn = useAppActive();
  const on = active && appOn && lines.length > 0 && anchors.length > 0;
  const [msg, setMsg] = useState<{ n: number; text: string; anchor: TalkAnchor } | null>(null);
  const step = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const talking = useRef(onTalking);
  talking.current = onTalking;
  const data = useRef({ lines, anchors });
  data.current = { lines, anchors };

  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const say = useCallback(() => {
    const { lines: ls, anchors: as } = data.current;
    if (!ls.length || !as.length) return;
    const i = step.current++;
    setMsg({ n: i, text: ls[i % ls.length]!, anchor: as[i % as.length]! });
    talking.current(true);
  }, []);

  useEffect(() => {
    if (!on) {
      clear();
      setMsg(null);
      talking.current(false);
      return undefined;
    }
    timer.current = setTimeout(say, FIRST);
    return () => { clear(); setMsg(null); talking.current(false); };
  }, [on, say]);

  const done = useCallback(() => {
    setMsg(null);
    talking.current(false);
    clear();
    timer.current = setTimeout(say, GAP);
  }, [say]);

  if (!msg) return null;
  const a = msg.anchor;
  const point = { x: geometry.artLeft + a.x * geometry.artW, y: geometry.artTop + a.y * geometry.artH };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Utterance key={msg.n} text={msg.text} point={point} stageW={geometry.stageW} still={still} onDone={done} />
    </View>
  );
});

/** One line: the node, the line to the bubble, the bubble with its voice bars and the typed words. */
function Utterance({ text, point, stageW, still, onDone }: {
  text: string; point: { x: number; y: number }; stageW: number; still: boolean; onDone: () => void;
}) {
  const units = useMemo(() => talkUnits(text), [text]);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const dot = useRef(new Animated.Value(still ? 1 : 0)).current;
  const line = useRef(new Animated.Value(still ? 1 : 0)).current;
  const bubble = useRef(new Animated.Value(still ? 1 : 0)).current;
  const typed = useRef(units.map(() => new Animated.Value(still ? 1 : 0))).current;
  const [speaking, setSpeaking] = useState(false);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const finish = useRef(onDone);
  finish.current = onDone;
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  const measured = useRef(false);

  // Never wait for a measurement for long: a bubble not laid out in time ends this line quietly.
  useEffect(() => {
    later(() => { if (!measured.current) finish.current(); }, 800);
    return () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      [dot, line, bubble, ...typed].forEach((v) => v.stopAnimation());
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onLayout = (e: LayoutChangeEvent) => {
    if (measured.current) return;
    const { width, height } = e.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    measured.current = true;
    setBox({ w: Math.ceil(width), h: Math.ceil(height) });
  };

  // Once placed: node, line, bubble, then the words; hold; fold back.
  useEffect(() => {
    if (!box) return;
    if (still) {
      later(() => finish.current(), STILL_HOLD);
      return;
    }
    const t = (v: Animated.Value, to: number, ms: number, delay = 0) =>
      Animated.timing(v, { toValue: to, duration: ms, delay, easing: EASE, useNativeDriver: NATIVE });
    Animated.spring(dot, { toValue: 1, tension: 260, friction: 12, useNativeDriver: NATIVE }).start();
    t(line, 1, 300, 140).start();
    Animated.spring(bubble, { toValue: 1, tension: 220, friction: 16, delay: 360, useNativeDriver: NATIVE }).start();
    const typeStart = 440;
    Animated.sequence([Animated.delay(typeStart), Animated.stagger(UNIT_MS, typed.map((v) => t(v, 1, 300)))]).start();
    const typedBy = typeStart + UNIT_MS * Math.max(0, typed.length - 1) + 300;
    later(() => setSpeaking(true), typeStart - 80);
    later(() => setSpeaking(false), typedBy + 380);
    later(() => {
      t(bubble, 0, 220).start();
      t(line, 0, 240, 90).start();
      t(dot, 0, 200, 220).start();
    }, typedBy + HOLD);
    later(() => finish.current(), typedBy + HOLD + 460);
  }, [box]); // eslint-disable-line react-hooks/exhaustive-deps

  const place = box ? talkLayout({ stageW, anchorX: point.x, anchorY: point.y, bubbleW: box.w, bubbleH: box.h, top: BUBBLE_TOP }) : null;
  const originX = place && box ? Math.round(((place.line.x + Math.cos(place.line.angle) * place.line.length - place.left) / box.w) * 100) : 50;

  return (
    <>
      {place ? (
        <>
          <Animated.View
            style={[
              styles.line,
              { left: place.line.x, top: place.line.y - 0.75, width: place.line.length },
              { opacity: line.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.55, 0.55] }), transform: [{ rotate: `${place.line.angle}rad` }, { scaleX: line }] },
            ]}
          />
          <Node x={point.x} y={point.y} v={dot} speaking={speaking} still={still} />
        </>
      ) : null}
      <Animated.View
        onLayout={onLayout}
        style={[
          styles.bubble,
          { maxWidth: stageW - 24, left: place?.left ?? 0, top: BUBBLE_TOP, transformOrigin: `${Math.min(100, Math.max(0, originX))}% 100%` },
          {
            opacity: place ? bubble : 0,
            transform: [
              { translateY: bubble.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
              { scale: bubble.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) },
            ],
          },
        ]}
      >
        <VoiceBars speaking={speaking} still={still} />
        <View style={styles.words}>
          {units.map((u, i) => <TypedUnit key={i} text={u} v={typed[i]!} />)}
        </View>
      </Animated.View>
    </>
  );
}

/**
 * One letter (or word) of the line. Two copies stacked: a soft blurred one that blooms first and fades, and the
 * sharp one that rises into place, so each letter sharpens out of a blur as it is typed.
 */
const TypedUnit = memo(function TypedUnit({ text, v }: { text: string; v: Animated.Value }) {
  return (
    <View>
      <Animated.View
        style={[styles.blur, { opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.75, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.18, 1] }) }] }]}
      >
        <Txt variant="smallStrong" style={styles.blurText}>{text}</Txt>
      </Animated.View>
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0.2, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [3, 0] }) }] }}>
        <Txt variant="smallStrong">{text}</Txt>
      </Animated.View>
    </View>
  );
});

/** The node on the leaf: a green dot in a white ring, with two rings pulsing out while the plant speaks. */
function Node({ x, y, v, speaking, still }: { x: number; y: number; v: Animated.Value; speaking: boolean; still: boolean }) {
  const rings = useRef([new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (!speaking || still) return undefined;
    const loops = rings.map((r, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 550),
      Animated.timing(r, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(r, { toValue: 0, duration: 0, useNativeDriver: NATIVE }),
    ])));
    loops.forEach((l) => l.start());
    return () => { loops.forEach((l) => l.stop()); rings.forEach((r) => r.setValue(0)); };
  }, [speaking, still, rings]);
  return (
    <View style={[styles.nodeBox, { left: x - DOT, top: y - DOT }]}>
      {rings.map((r, i) => (
        <Animated.View
          key={i}
          style={[styles.ring, { opacity: r.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.6, 0] }), transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }]}
        />
      ))}
      <Animated.View style={[styles.dot, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}>
        <View style={styles.dotCore} />
      </Animated.View>
    </View>
  );
}

const BARS = [0.55, 1, 0.75, 0.9];
const BAR_MS = [230, 300, 260, 340];

/** Four small voice bars: they move while the words are typed and rest low after. */
function VoiceBars({ speaking, still }: { speaking: boolean; still: boolean }) {
  const vs = useRef(BARS.map(() => new Animated.Value(0.35))).current;
  useEffect(() => {
    if (still) return undefined;
    if (!speaking) {
      vs.forEach((v) => Animated.timing(v, { toValue: 0.35, duration: 220, easing: EASE, useNativeDriver: NATIVE }).start());
      return undefined;
    }
    const loops = vs.map((v, i) => Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: BAR_MS[i]!, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0.3, duration: BAR_MS[i]!, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [speaking, still, vs]);
  return (
    <View style={styles.bars}>
      {vs.map((v, i) => (
        <Animated.View key={i} style={[styles.bar, { height: 14 * BARS[i]!, transform: [{ scaleY: v }] }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { position: 'absolute', height: 1.5, borderRadius: 1, backgroundColor: colors.text, transformOrigin: '0% 50%' },
  nodeBox: { position: 'absolute', width: DOT * 2, height: DOT * 2, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 1.5, borderColor: colors.accent },
  dot: {
    width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    ...shadow.raised,
  },
  dotCore: { width: DOT - 5, height: DOT - 5, borderRadius: (DOT - 5) / 2, backgroundColor: colors.accent },
  bubble: {
    position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, paddingRight: 14, paddingVertical: 7,
    borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.raised,
  },
  words: { flexDirection: 'row', flexWrap: 'nowrap', flexShrink: 1, overflow: 'hidden' },
  blur: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, filter: [{ blur: 2 }] },
  blurText: { textShadowColor: colors.text, textShadowRadius: 5, textShadowOffset: { width: 0, height: 0 } },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 14 },
  bar: { width: 2.5, borderRadius: 1.5, backgroundColor: colors.accent },
});
