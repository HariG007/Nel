/**
 * "Now open" (founder's pick 12, 2 Jan 2027): when a step opens, a small dark card drops in at the top, a gold
 * padlock on it clicks open with a little glitter, and the card tucks itself away. Tapping it goes to what opened.
 *
 * The padlock is a real one: the long leg stays in its hole while the short leg lifts out and the shackle swings a
 * little on it. Body and shackle are two drawings so the shackle moves on the native driver (transform only); the
 * glitter is a dozen static stars moved by one progress value. Lite mode and Reduce Motion show the card with the
 * lock already open and no glitter; a screen reader gets it read out and twice the time.
 */
import { memo, useEffect, useId, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color as colors, radius, seeded, shadow, space } from '@nel/shared';
import { Txt } from './Text';

/** Where the padlock's parts sit, for a lock `s` wide (the drawing is 1.18 s tall). */
function lockGeometry(s: number) {
  const t = s * 0.115; // the shackle's thickness
  const R = s * 0.21 + t / 2; // its centre line's radius
  const cx = s * 0.5;
  const by = s * 0.5; // the top of the body
  return { t, R, cx, by, lx: cx - R, rx: cx + R, top: s * 0.33, leg: by + s * 0.05, longLeg: by + s * 0.3, h: s * 1.18 };
}

/** The shackle on its own (behind the body), so it can lift and swing. */
const Shackle = memo(function Shackle({ s, id }: { s: number; id: string }) {
  const g = lockGeometry(s);
  const d = `M${g.lx} ${g.longLeg} V${g.top} A${g.R} ${g.R} 0 0 1 ${g.rx} ${g.top} V${g.leg}`;
  // A metal rod: dark edges, a bright line a little left of centre.
  const stops: [number, string][] = [[0, colors.lockShade], [0.08, colors.lockGold], [0.14, colors.lockHi], [0.22, colors.lockMid], [0.5, colors.lockGold], [0.78, colors.lockMid], [0.86, colors.lockHi], [0.92, colors.lockGold], [1, colors.lockShade]];
  return (
    <Svg width={s} height={g.h} viewBox={`0 0 ${s} ${g.h}`}>
      <Defs>
        <LinearGradient id={`s${id}`} x1={g.lx - g.t / 2} y1="0" x2={g.rx + g.t / 2} y2="0" gradientUnits="userSpaceOnUse">
          {stops.map(([o, c]) => <Stop key={o} offset={o} stopColor={c} />)}
        </LinearGradient>
      </Defs>
      <Path d={d} fill="none" stroke={`url(#s${id})`} strokeWidth={g.t} />
      <Path d={d} fill="none" stroke={colors.lockShine} strokeOpacity={0.5} strokeWidth={g.t * 0.16} transform={`translate(${-g.t * 0.2} 0)`} />
      <Rect x={g.rx - g.t / 2} y={g.leg - s * 0.07} width={g.t} height={s * 0.022} fill={colors.lockRim} opacity={0.55} />
    </Svg>
  );
});

/** The body: bevelled, lit from the top left, with an engraved keyhole and the two holes the shackle sits in. */
const LockBody = memo(function LockBody({ s, id }: { s: number; id: string }) {
  const g = lockGeometry(s);
  const bx = s * 0.1, bw = s * 0.8, bh = s * 0.62, r = s * 0.15, ky = g.by + bh * 0.44;
  return (
    <Svg width={s} height={g.h} viewBox={`0 0 ${s} ${g.h}`} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={`b${id}`} x1="0" y1="0" x2="0.35" y2="1">
          <Stop offset="0" stopColor={colors.lockHi} />
          <Stop offset="0.28" stopColor={colors.lockGold} />
          <Stop offset="0.72" stopColor={colors.lockMid} />
          <Stop offset="1" stopColor={colors.lockLo} />
        </LinearGradient>
        <RadialGradient id={`g${id}`} cx="0.3" cy="0.18" r="0.7">
          <Stop offset="0" stopColor={colors.lockShine} stopOpacity={0.75} />
          <Stop offset="0.45" stopColor={colors.lockShine} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={`k${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.lockKey} />
          <Stop offset="1" stopColor={colors.lockKeyLo} />
        </LinearGradient>
      </Defs>
      <Ellipse cx={g.lx} cy={g.by + s * 0.012} rx={g.t * 0.55} ry={s * 0.022} fill={colors.lockRim} opacity={0.85} />
      <Ellipse cx={g.rx} cy={g.by + s * 0.012} rx={g.t * 0.55} ry={s * 0.022} fill={colors.lockRim} opacity={0.85} />
      <Rect x={bx} y={g.by} width={bw} height={bh} rx={r} fill={`url(#b${id})`} />
      <Rect x={bx + s * 0.012} y={g.by + s * 0.012} width={bw - s * 0.024} height={bh - s * 0.024} rx={r - s * 0.012} fill="none" stroke={colors.lockShine} strokeOpacity={0.5} strokeWidth={s * 0.012} />
      <Rect x={bx} y={g.by} width={bw} height={bh} rx={r} fill={`url(#g${id})`} />
      <Circle cx={g.cx} cy={ky} r={s * 0.068} fill={`url(#k${id})`} />
      <Path d={`M${g.cx - s * 0.03} ${ky + s * 0.03} L${g.cx + s * 0.03} ${ky + s * 0.03} L${g.cx + s * 0.045} ${ky + s * 0.17} L${g.cx - s * 0.045} ${ky + s * 0.17} Z`} fill={`url(#k${id})`} />
    </Svg>
  );
});

/**
 * The padlock. `open` is 0 (shut) to 1 (open): the shackle lifts 17% and swings 9° on its long leg; `jiggle` adds
 * a few degrees either way (the try before it gives).
 */
export function Padlock({ size, open, jiggle }: { size: number; open: Animated.Value; jiggle?: Animated.Value }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const g = lockGeometry(size);
  const deg = useMemo(() => {
    const swing = Animated.multiply(open, -9);
    const total = jiggle ? Animated.add(swing, jiggle) : swing;
    return total.interpolate({ inputRange: [-30, 30], outputRange: ['-30deg', '30deg'] });
  }, [open, jiggle]);
  const lift = useMemo(() => open.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.17] }), [open, size]);
  return (
    <View style={{ width: size, height: g.h }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${g.lx}px ${g.by + size * 0.04}px`, transform: [{ translateY: lift }, { rotate: deg }] }]}>
        <Shackle s={size} id={id} />
      </Animated.View>
      <LockBody s={size} id={id} />
    </View>
  );
}

const STAR = 'M0 -1C.12 -.12 .12 -.12 1 0 .12 .12 .12 .12 0 1 -.12 .12 -.12 .12 -1 0 -.12 -.12 -.12 -.12 0 -1Z';
const GLITTER = 12;

/** A dozen gold and white stars that burst from the lock, drift down a little and fade (one progress value). */
const Glitter = memo(function Glitter({ p }: { p: Animated.Value }) {
  const bits = useMemo(() => {
    const r = seeded(20270102);
    return Array.from({ length: GLITTER }, (_, i) => {
      const a = r() * Math.PI * 2, d = 18 + r() * 26;
      return {
        key: i, size: 5 + r() * 7, fill: i % 3 === 0 ? colors.glitterWhite : i % 3 === 1 ? colors.glitterGold : colors.accent,
        dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.8, fall: 6 + r() * 10, spin: (r() - 0.5) * 160, at: r() * 0.12,
      };
    });
  }, []);
  return (
    <>
      {bits.map((b) => {
        const s0 = b.at, s1 = Math.min(0.95, b.at + 0.3);
        return (
          <Animated.View
            key={b.key}
            pointerEvents="none"
            style={[styles.bit, {
              width: b.size, height: b.size, marginLeft: -b.size / 2, marginTop: -b.size / 2,
              opacity: p.interpolate({ inputRange: [0, s0, s1, 0.7, 1], outputRange: [0, 0, 1, 0.9, 0], extrapolate: 'clamp' }),
              transform: [
                { translateX: p.interpolate({ inputRange: [0, s0, s1, 1], outputRange: [0, 0, b.dx * 0.9, b.dx * 1.05], extrapolate: 'clamp' }) },
                { translateY: p.interpolate({ inputRange: [0, s0, s1, 1], outputRange: [0, 0, b.dy * 0.9, b.dy + b.fall], extrapolate: 'clamp' }) },
                { scale: p.interpolate({ inputRange: [0, s0, s1, 0.75, 1], outputRange: [0.2, 0.2, 1, 0.6, 0.3], extrapolate: 'clamp' }) },
                { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.spin}deg`] }) },
              ],
            }]}
          >
            <Svg width={b.size} height={b.size} viewBox="-1 -1 2 2"><Path d={STAR} fill={b.fill} /></Svg>
          </Animated.View>
        );
      })}
    </>
  );
});

const LOCK = 30;
const HIDDEN = -180;

/**
 * The card. It drops in under the status bar, the lock tries once and opens, then after `holdMs` it tucks back up
 * and calls onDone. A tap calls onAction and tucks it away at once.
 */
export function UnlockedCard({ title, line, actionLabel, onAction, onDone, top, still = false, lite = false, holdMs = 3600, onOpen, testID }: {
  title: string; line: string; actionLabel: string; onAction: () => void; onDone: () => void;
  /** The safe-area top inset. */
  top: number;
  /** Reduce Motion: no spring, no glitter, the lock already open. */
  still?: boolean;
  /** Lite mode: the same as still. */
  lite?: boolean;
  holdMs?: number;
  /** The moment the shackle gives (for one light haptic). */
  onOpen?: () => void;
  testID?: string;
}) {
  const calm = still || lite;
  const y = useRef(new Animated.Value(calm ? 0 : HIDDEN)).current;
  const fade = useRef(new Animated.Value(calm ? 0 : 1)).current;
  const open = useRef(new Animated.Value(calm ? 1 : 0)).current;
  const jig = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const gone = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cbs = useRef({ onDone, onOpen });
  cbs.current = { onDone, onOpen };

  const tuck = () => {
    if (gone.current) return;
    gone.current = true;
    if (timer.current) clearTimeout(timer.current);
    const out = calm
      ? Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: true })
      : Animated.timing(y, { toValue: HIDDEN, duration: 260, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true });
    out.start(() => cbs.current.onDone());
  };

  useEffect(() => {
    const native = { useNativeDriver: true } as const;
    let anim: Animated.CompositeAnimation;
    if (calm) {
      anim = Animated.timing(fade, { toValue: 1, duration: 180, ...native });
    } else {
      anim = Animated.sequence([
        Animated.spring(y, { toValue: 0, speed: 14, bounciness: 7, ...native }),
        Animated.sequence([-2.5, 2.5, -1.5, 0].map((v) => Animated.timing(jig, { toValue: v, duration: 60, easing: Easing.inOut(Easing.quad), ...native }))),
      ]);
    }
    anim.start(({ finished }) => {
      if (!finished || gone.current) return;
      if (!calm) {
        cbs.current.onOpen?.();
        Animated.parallel([
          Animated.spring(open, { toValue: 1, speed: 16, bounciness: 9, ...native }),
          Animated.timing(burst, { toValue: 1, duration: 1400, easing: Easing.bezier(0.23, 1, 0.32, 1), ...native }),
        ]).start();
      }
      timer.current = setTimeout(tuck, holdMs);
    });
    return () => {
      anim.stop();
      if (timer.current) clearTimeout(timer.current);
    };
    // Plays once per card; a new unlock mounts a new card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View pointerEvents="box-none" style={[styles.wrap, { top: top + space.xs, opacity: fade, transform: [{ translateY: y }] }]}>
      <Pressable
        onPress={() => { onAction(); tuck(); }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${line}`}
        accessibilityHint={actionLabel}
        accessibilityLiveRegion="polite"
        testID={testID}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        <View style={styles.lock}>
          <Padlock size={LOCK} open={open} jiggle={jig} />
          {calm ? null : <View style={styles.burst} pointerEvents="none"><Glitter p={burst} /></View>}
        </View>
        <View style={styles.text}>
          <Txt variant="bodyStrong" tone="onUnlockCard" numberOfLines={1}>{title}</Txt>
          <Txt variant="small" tone="onUnlockCardMuted" numberOfLines={1}>{line}</Txt>
        </View>
        <Txt variant="bodyStrong" tone="glitterGold" numberOfLines={1}>{actionLabel}</Txt>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: 50 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: space.sm, paddingLeft: space.md, paddingRight: space.lg,
    borderRadius: radius.group, borderCurve: 'continuous', backgroundColor: colors.unlockCard,
    ...shadow.float,
  },
  pressed: { transform: [{ scale: 0.98 }] },
  lock: { width: LOCK + 4, height: LOCK * 1.18, alignItems: 'center', justifyContent: 'flex-end' },
  burst: { position: 'absolute', left: (LOCK + 4) / 2, top: LOCK * 0.55, width: 0, height: 0, overflow: 'visible' },
  bit: { position: 'absolute', left: 0, top: 0 },
  text: { flex: 1, minWidth: 0, gap: 1 },
});
