import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { color as colors, radius, shadow, talkMaxWidth, talkPlace, talkSegments, talkWords, text as type, type TalkAnchor, type TalkSide } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';

/**
 * The plant talks (founder, 23 Dec 2026): every few seconds a short line ("Hey, sunshine!") comes out of the
 * illustration. A node lights up on a leaf, pulses like a voice, draws a fine line up to a bubble, and the line
 * is typed out with each letter sharpening out of a blur while small voice bars move. Then it all folds back and
 * the next line waits.
 *
 * - The points it speaks from belong to the illustration (photos.ts), as fractions of the art's box, so any art
 *   can bring its own. It speaks upwards from its top leaves into the band above the art, with a short callout, so
 *   the line always reads on ONE line: the bubble may use the stage's full width, and a line still too long (Large
 *   text, a long Tamil line) is set a little smaller to fit; only past that does it wrap. Placed by domain/stage.ts,
 *   always on the stage.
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
const DOT = 12;
/** The bubble's chrome around its words: padding (10 + 13), the voice bars (4 × 2.5 + 3 × 2) and their gap (8). */
const CHROME = 10 + 13 + 16 + 8 + 6; // + room for letters drawn one by one (no kerning across them)
/** A line may be set this much smaller to stay on one line; a longer one wraps instead. */
const MIN_FIT = 0.78;
/** The narrowest a bubble may be. */
const MIN_SIDE = 72;

export interface TalkGeometry { stageW: number; stageH: number; artLeft: number; artTop: number; artW: number; artH: number }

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
  // Always upwards (founder, 23 Dec 2026): the band above the art is wide enough for one line.
  const side: TalkSide = 'top';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Utterance key={msg.n} text={msg.text} point={point} side={side} stageW={geometry.stageW} stageH={geometry.stageH} still={still} onDone={done} />
    </View>
  );
});

/** One line: the node, the line to the bubble, the bubble with its voice bars and the typed words. */
function Utterance({ text, point, side, stageW, stageH, still, onDone }: {
  text: string; point: { x: number; y: number }; side: TalkSide; stageW: number; stageH: number; still: boolean; onDone: () => void;
}) {
  const words = useMemo(() => talkWords(text), [text]);
  const units = useMemo(() => words.flatMap((w) => w.units), [words]);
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
  // How much smaller the words are set to stay on one line (1 = their usual size); null until measured.
  const [fit, setFit] = useState<number | null>(null);
  const large = usePrefs((s) => s.largeText);
  const baseSize = Math.round(type.smallStrong.size * (large ? 1.2 : 1));
  const baseLine = Math.round(type.smallStrong.lineHeight * (large ? 1.2 : 1));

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

  const maxW = talkMaxWidth(side, point.x, stageW);
  const single = fit !== null && fit >= MIN_FIT;
  const fontStyle = single && fit! < 1 ? { fontSize: baseSize * fit!, lineHeight: baseLine * fit! } : null;
  const onMeasure = (e: LayoutChangeEvent) => {
    if (fit !== null) return;
    const natural = e.nativeEvent.layout.width;
    if (natural <= 0) return;
    setFit(Math.min(1, (maxW - CHROME) / natural));
  };
  const place = box ? talkPlace({ side, stageW, stageH, anchorX: point.x, anchorY: point.y, bubbleW: box.w, bubbleH: box.h }) : null;
  const segs = place ? talkSegments(place.points) : [];
  const end = place ? place.points[place.points.length - 1]! : null;
  const origin = place && box && end
    ? `${Math.round(Math.min(100, Math.max(0, ((end.x - place.left) / box.w) * 100)))}% ${Math.round(Math.min(100, Math.max(0, ((end.y - place.top) / box.h) * 100)))}%`
    : '50% 100%';
  // The bubble comes out of the callout: from the plant's side towards its place.
  const enter = side === 'top'
    ? { translateY: bubble.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }
    : { translateX: bubble.interpolate({ inputRange: [0, 1], outputRange: [side === 'left' ? 8 : -8, 0] }) };

  if (fit === null) {
    // First, the line's natural width on one line, unseen, so the bubble can be sized to keep it there.
    return (
      <View style={styles.measure} pointerEvents="none">
        <Txt variant="smallStrong" numberOfLines={1} onLayout={onMeasure}>{text}</Txt>
      </View>
    );
  }

  return (
    <>
      {place ? (
        <>
          {segs.map((sg, k) => (
            <Animated.View
              key={k}
              style={[
                styles.line,
                { left: sg.x, top: sg.y - 0.75, width: sg.length },
                {
                  opacity: line.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.6, 0.6] }),
                  // Drawn one piece after another, from the leaf outwards; folded back the other way.
                  transform: [
                    { rotate: `${sg.angle}rad` },
                    { scaleX: line.interpolate({ inputRange: [k / segs.length, (k + 1) / segs.length], outputRange: [0.001, 1], extrapolate: 'clamp' }) },
                  ],
                },
              ]}
            />
          ))}
          <Node x={point.x} y={point.y} v={dot} speaking={speaking} still={still} />
        </>
      ) : null}
      <Animated.View
        onLayout={onLayout}
        style={[
          styles.bubble,
          side === 'top' && single ? styles.bubbleTop : styles.bubbleSide,
          { maxWidth: Math.max(MIN_SIDE, maxW), left: place?.left ?? 0, top: place?.top ?? 0, transformOrigin: origin },
          {
            opacity: place ? bubble : 0,
            transform: [enter, { scale: bubble.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }],
          },
        ]}
      >
        <VoiceBars speaking={speaking} still={still} />
        <View style={[styles.words, single && styles.oneLine]} testID={single ? 'talk-words-one-line' : 'talk-words'}>
          {words.map((w) => (
            <View key={w.start} style={styles.word}>
              {w.units.map((u, j) => <TypedUnit key={j} text={u} v={typed[w.start + j]!} font={fontStyle} />)}
            </View>
          ))}
        </View>
      </Animated.View>
    </>
  );
}

/**
 * One letter (or word) of the line. Two copies stacked: a soft blurred one that blooms first and fades, and the
 * sharp one that rises into place, so each letter sharpens out of a blur as it is typed.
 */
const TypedUnit = memo(function TypedUnit({ text, v, font }: { text: string; v: Animated.Value; font: { fontSize: number; lineHeight: number } | null }) {
  return (
    <View>
      <Animated.View
        style={[styles.blur, { opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.75, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.18, 1] }) }] }]}
      >
        <Txt variant="smallStrong" style={[styles.blurText, font]}>{text}</Txt>
      </Animated.View>
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0.2, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [3, 0] }) }] }}>
        <Txt variant="smallStrong" style={font}>{text}</Txt>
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
    position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 10, paddingRight: 13, paddingVertical: 7,
    backgroundColor: colors.surface, ...shadow.raised,
  },
  bubbleTop: { borderRadius: radius.pill },
  // Beside the plant a bubble may wrap to two lines: a softer rounded box, not a pill.
  bubbleSide: { borderRadius: 16, borderCurve: 'continuous' },
  words: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1 },
  oneLine: { flexWrap: 'nowrap', flexShrink: 0 },
  // Wide and unseen, so the line measures at its natural width.
  measure: { position: 'absolute', top: 0, left: 0, width: 2000, flexDirection: 'row', alignItems: 'flex-start', opacity: 0 },
  word: { flexDirection: 'row', flexWrap: 'nowrap' },
  blur: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, filter: [{ blur: 2 }] },
  blurText: { textShadowColor: colors.text, textShadowRadius: 5, textShadowOffset: { width: 0, height: 0 } },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 14 },
  bar: { width: 2.5, borderRadius: 1.5, backgroundColor: colors.accent },
});
