import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { color as colors, shadow } from '@nel/shared';
import { useStill } from './Motion';
import { Txt } from './Text';
import { StreakIcon, type StreakIconState } from './StreakIcon';

/*
 * The Garden header's streak pill (founder's pick "Glow" for the moment, 27 Dec 2026).
 *
 * At rest it is the header's white pill: the streak's icon, the number, and "day streak" when there is room.
 * The moment, only when the streak went up since the grower last saw it (the first visit after today's snap):
 *   0 ms     the pill turns ink with a warm halo (the Glow variant)
 *   320 ms   the embers light into fire, three sparks lift off
 *   560 ms   the number rolls up to the new streak
 *   3 s      it settles back to the white pill, and stays that way on later visits.
 * The ink and halo are a layer over the white one, so the change is an opacity on the native thread; the text has an
 * ink copy and a white copy crossfading with it. Lite mode and Reduce Motion skip the moment and show the result.
 */

const H = 48;
const ROLL_MS = 520;
const GLOW_IN = 260;
const LIGHT_AT = 320;
const ROLL_AT = 560;
const HOLD_UNTIL = 3000;
const GLOW_OUT = 450;
const EASE = Easing.bezier(0.65, 0, 0.35, 1);

export const StreakPill = memo(function StreakPill({ count, state, from, unit, label, hint, onPress, onMomentEnd, testID }: {
  /** The streak now; null while it loads (the pill keeps its place, with no number). */
  count: number | null;
  state: StreakIconState;
  /** Plays the moment from this streak up to `count`; null shows the pill at rest. */
  from: number | null;
  /** "day streak", or null where there is no room (Large text, a narrow phone). */
  unit: string | null;
  label: string;
  hint?: string;
  onPress: () => void;
  /** The moment finished, was skipped or was cut short: the caller remembers `count` as seen. */
  onMomentEnd: () => void;
  testID?: string;
}) {
  const still = useStill();
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const glow = useRef(new Animated.Value(0)).current;
  const roll = useRef(new Animated.Value(1)).current;
  const [lighting, setLighting] = useState(false);
  const [rollH, setRollH] = useState(22);
  const playing = from !== null && count !== null && from < count;
  const ended = useRef<() => void>(onMomentEnd);
  ended.current = onMomentEnd;

  useEffect(() => {
    if (!playing) { glow.setValue(0); roll.setValue(1); setLighting(false); return; }
    if (still) { glow.setValue(0); roll.setValue(1); ended.current(); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; ended.current(); } };
    glow.setValue(0);
    roll.setValue(0);
    setLighting(false);
    const light = setTimeout(() => setLighting(true), LIGHT_AT);
    const a = Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: GLOW_IN, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(roll, { toValue: 1, duration: ROLL_MS, delay: ROLL_AT - GLOW_IN, easing: EASE, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: GLOW_OUT, delay: HOLD_UNTIL - ROLL_AT - ROLL_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    a.start(({ finished }) => { if (finished) finish(); });
    // Cut short (left the screen, the streak changed again): the pill shows the result and the moment counts as seen.
    return () => { clearTimeout(light); a.stop(); glow.setValue(0); roll.setValue(1); setLighting(true); finish(); };
  }, [playing, from, count, still, glow, roll]);

  const iconState: StreakIconState = playing && !lighting && state === 'lit' ? 'waiting' : state;
  const old = playing ? String(from) : null;
  const now = count === null ? '' : String(count);
  const wide = old && old.length > now.length ? old : now;
  const up = roll.interpolate({ inputRange: [0, 1], outputRange: [rollH, 0] });
  const away = roll.interpolate({ inputRange: [0, 1], outputRange: [0, -rollH] });
  const inkOn = glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  // One copy of the text in ink and one in white, crossfading with the ink layer.
  const both = (text: string, variant: 'h3' | 'smallStrong', moving?: Animated.AnimatedInterpolation<number>, fade?: Animated.AnimatedInterpolation<number> | Animated.Value) => (
    <>
      <Animated.View style={[styles.abs, { opacity: fade ? Animated.multiply(inkOn, fade) : inkOn, transform: moving ? [{ translateY: moving }] : [] }]}>
        <Txt variant={variant} fixed numberOfLines={1}>{text}</Txt>
      </Animated.View>
      <Animated.View style={[styles.abs, { opacity: fade ? Animated.multiply(glow, fade) : glow, transform: moving ? [{ translateY: moving }] : [] }]}>
        <Txt variant={variant} tone="textOnPrimary" fixed numberOfLines={1}>{text}</Txt>
      </Animated.View>
    </>
  );

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={4}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      testID={testID}
    >
      {({ pressed }) => (
        <>
          <View style={[styles.fill, styles.calm, pressed && styles.calmPressed]} />
          <Animated.View pointerEvents="none" style={[styles.fill, styles.ink, { opacity: glow }]} testID={`${testID ?? 'streak'}-glow`} />
          <StreakIcon state={iconState} size={26} live={focused} ignite={playing} testID={`${testID ?? 'streak'}-icon-${iconState}`} />
          <View style={styles.num}>
            {/* Sizes the box to the wider number; the copies on top of it roll. */}
            <Txt variant="h3" fixed numberOfLines={1} style={styles.hidden} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== rollH) setRollH(h); }}>{wide || '0'}</Txt>
            {old ? both(old, 'h3', away, roll.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: 'clamp' })) : null}
            {now ? both(now, 'h3', old ? up : undefined, old ? roll.interpolate({ inputRange: [0.15, 1], outputRange: [0, 1], extrapolate: 'clamp' }) : undefined) : null}
          </View>
          {unit ? (
            <View>
              <Words text={unit} style={styles.hidden} />
              <Animated.View style={[styles.abs, { opacity: inkOn }]}><Words text={unit} /></Animated.View>
              <Animated.View style={[styles.abs, { opacity: glow }]}><Words text={unit} onInk /></Animated.View>
            </View>
          ) : null}
        </>
      )}
    </Pressable>
  );
});

/**
 * "day streak" with a set gap between its words: the face's own space is a hair at this size, so the words would read
 * as one. Works for any language's words.
 */
function Words({ text, onInk = false, style }: { text: string; onInk?: boolean; style?: object }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <View style={[styles.words, style]}>
      {words.map((w, i) => <Txt key={i} variant="smallStrong" tone={onInk ? 'textOnPrimary' : 'text'} fixed numberOfLines={1}>{w}</Txt>)}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { height: H, borderRadius: H / 2, paddingLeft: 11, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pressed: { transform: [{ scale: 0.96 }] },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: H / 2 },
  calm: { backgroundColor: colors.surface },
  calmPressed: { backgroundColor: colors.surfaceMuted },
  ink: { backgroundColor: colors.primary, ...shadow.ember },
  num: { overflow: 'hidden', justifyContent: 'center' },
  abs: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, justifyContent: 'center' },
  hidden: { opacity: 0 },
  words: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
