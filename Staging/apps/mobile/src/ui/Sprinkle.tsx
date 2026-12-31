import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { color as colors } from '@nel/shared';
import { useStill } from './Motion';

/*
 * A cheer's confetti (founder, 31 Dec 2026: "just mild enough"): ten tiny pieces of paper, dots and short strips in
 * the brand greens and a soft gold, tossed up from where you tapped, drifting down a little as they fade. About
 * two thirds of a second, one Animated value on the native thread, nothing left mounted after. Lite mode and
 * Reduce Motion show none: the button's own change says it worked.
 */

const TONES = [colors.accent, colors.leafLight, colors.accentTint, colors.goldSoft] as const;
const MS = 640;

interface Bit { dx: number; dy: number; fall: number; spin: number; w: number; h: number; tone: string; round: boolean }

/** Pieces fanned upward (-165° to -15°), a fixed, even spread with a little variety: the same tap looks the same. */
function plan(count: number, reach: number): Bit[] {
  return Array.from({ length: count }, (_, i) => {
    const k = count > 1 ? i / (count - 1) : 0.5;
    const a = ((-165 + 150 * k + (((i * 37) % 7) - 3) * 2) * Math.PI) / 180;
    const d = reach * (0.7 + (((i * 53) % 10) / 10) * 0.45);
    const round = i % 3 === 0;
    return {
      dx: Math.cos(a) * d,
      dy: Math.sin(a) * d,
      fall: 6 + ((i * 29) % 5) * 2,
      spin: (i % 2 ? 1 : -1) * (120 + ((i * 41) % 6) * 30),
      w: round ? 4 : 2.5,
      h: round ? 4 : 6,
      tone: TONES[i % TONES.length]!,
      round,
    };
  });
}

/** Mild confetti around (x, y) of its parent; calls onDone once it has faded. */
/**
 * `duration` and `drop` (extra fall, px) let a bigger moment (an unlock) toss the same paper a little longer and
 * further; both are clamped so a bad value never hangs or flings it off screen.
 */
export const Sprinkle = memo(function Sprinkle({ x, y, count = 10, reach = 30, duration = MS, drop = 0, onDone }: {
  x: number; y: number; count?: number; reach?: number; duration?: number; drop?: number; onDone?: () => void;
}) {
  const still = useStill();
  const t = useRef(new Animated.Value(0)).current;
  const ms = Number.isFinite(duration) ? Math.max(300, Math.min(2000, duration)) : MS;
  const extra = Number.isFinite(drop) ? Math.max(0, Math.min(200, drop)) : 0;
  const bits = useMemo(() => plan(Math.max(1, Math.min(16, Math.round(count))), Math.max(8, Math.min(220, reach))).map((b) => ({ ...b, fall: b.fall + extra })), [count, reach, extra]);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (still) { done.current?.(); return undefined; }
    const a = Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start(({ finished }) => { if (finished) done.current?.(); });
    return () => a.stop();
  }, [still, t, ms]);
  if (still) return null;
  return (
    <View pointerEvents="none" style={[styles.layer, { left: x, top: y }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bit,
            { width: b.w, height: b.h, marginLeft: -b.w / 2, marginTop: -b.h / 2, borderRadius: b.round ? b.w / 2 : 1, backgroundColor: b.tone },
            {
              opacity: t.interpolate({ inputRange: [0, 0.08, 0.6, 1], outputRange: [0, 1, 0.9, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, b.dx] }) },
                { translateY: t.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, b.dy, b.dy + b.fall] }) },
                { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.spin}deg`] }) },
                { scale: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.4, 1, 0.8] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  layer: { position: 'absolute', width: 0, height: 0, zIndex: 8, elevation: 10 },
  bit: { position: 'absolute', left: 0, top: 0 },
});
