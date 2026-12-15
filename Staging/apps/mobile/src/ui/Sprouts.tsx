import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import type { Reaction } from './Feed';
import { Splash } from './Splash';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';

/**
 * Pieces of the Today's Sprouts player (S09, PRD 6.1). Like the camera, it is a dark full-screen surface: the
 * plant fills the screen, white text sits on soft fades, controls are translucent rounds and pills. Magic Green
 * marks only progress, the vitality score and a chosen cheer.
 */

const NATIVE = Platform.OS !== 'web';

/**
 * Story-style progress, one bar per sprout. Bars before the current one are full; the current one fills with
 * `progress` (0 to 1). `still` shows the current bar full without motion (Lite mode, Reduce Motion).
 */
export function StoryBars({ count, index, progress, still }: { count: number; index: number; progress: Animated.Value; still: boolean }) {
  return (
    <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, k) => (
        <View key={k} style={styles.bar}>
          {k < index || (k === index && still) ? <View style={[styles.barFill, styles.full]} /> : null}
          {k === index && !still ? (
            <Animated.View style={[styles.barFill, styles.full, { transformOrigin: 'left', transform: [{ scaleX: progress }] }]} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

export interface LoopFrameView { day: number; source: ImageSourcePropType }

/**
 * One sprout's 3-second loop: its newest days played in order over `durationMs`, with a slow push-in so a loop of
 * stand-in pictures still reads as growth. Only the active sprout plays; `loop` false shows the newest day still.
 */
export function SproutLoop({ frames, active, playing, loop, durationMs, dayLabel }: {
  frames: LoopFrameView[]; active: boolean; playing: boolean; loop: boolean; durationMs: number; dayLabel: (day: number) => string;
}) {
  const [i, setI] = useState(frames.length - 1);
  const zoom = useRef(new Animated.Value(1)).current;
  const n = frames.length;
  const moving = active && playing && loop && n > 0;

  // Start each visit at the oldest day; an inactive or still sprout shows the newest.
  useEffect(() => { setI(active && loop ? 0 : Math.max(0, n - 1)); }, [active, loop, n]);
  useEffect(() => {
    if (!moving || n < 2) return;
    const id = setInterval(() => setI((x) => Math.min(n - 1, x + 1)), Math.max(200, Math.floor(durationMs / n)));
    return () => clearInterval(id);
  }, [moving, n, durationMs]);
  useEffect(() => {
    if (!active || !loop) { zoom.stopAnimation(); zoom.setValue(1); return; }
    if (!playing) { zoom.stopAnimation(); return; }
    const anim = Animated.timing(zoom, { toValue: 1.06, duration: durationMs, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE });
    anim.start();
    return () => anim.stop();
  }, [active, playing, loop, durationMs, zoom]);
  useEffect(() => { if (active) zoom.setValue(1); }, [active, zoom]);

  const f = frames[Math.min(i, n - 1)];
  if (!f) return <View style={[StyleSheet.absoluteFill, styles.empty]} />;
  return (
    <View style={[StyleSheet.absoluteFill, styles.empty, styles.clip]} pointerEvents="none">
      <Animated.Image source={f.source} resizeMode="cover" accessibilityIgnoresInvertColors style={[styles.fill, { transform: [{ scale: zoom }] }]} />
      {n > 1 && loop ? (
        <View style={styles.dayChip}><Txt variant="smallStrong" tone="onCamera" fixed>{dayLabel(f.day)}</Txt></View>
      ) : null}
    </View>
  );
}

/** Soft fade so white text reads on bright leaves, at the top or the bottom of a full-screen picture. */
export function CameraFade({ side, height }: { side: 'top' | 'bottom'; height: number }) {
  const stops = side === 'top'
    ? [colors.cameraScrimStrong, colors.cameraScrimClear] as const
    : [colors.cameraScrimClear, colors.cameraScrim, colors.cameraScrimStrong] as const;
  return <LinearGradient colors={stops} pointerEvents="none" style={[styles.fade, side === 'top' ? { top: 0 } : { bottom: 0 }, { height }]} />;
}

/** The green vitality score with its word: feedback on the plant, never a rank (PRD 6.1). */
export function VitalityChip({ score, word, label }: { score: number; word: string; label: string }) {
  return (
    <View style={styles.vital} accessible accessibilityLabel={label}>
      <Icon name="leaf" size={14} tone="textOnAccent" />
      <Txt variant="smallStrong" tone="textOnAccent" fixed>{`${score} · ${word}`}</Txt>
    </View>
  );
}

/** A pill button over the picture (Guess, Grow this too). */
export function CameraAction({ label, icon, onPress, accessibilityLabel }: { label: string; icon?: IconName; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={6}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      {icon ? <Icon name={icon} size={16} tone="onCamera" /> : null}
      <Txt variant="smallStrong" tone="onCamera" numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

/** The four cheer stickers over the picture. The chosen one turns Magic Green; the rest dim. */
export function CameraReactions({ reactions, picked, onReact }: { reactions: Reaction[]; picked?: string; onReact: (key: string) => void }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  return (
    <View style={styles.reactions}>
      {reactions.map((r) => {
        const on = picked === r.key;
        return (
          <Pressable
            key={r.key}
            onPress={() => onReact(r.key)}
            accessibilityRole="button"
            accessibilityLabel={r.label}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            hitSlop={2}
            style={({ pressed }) => [styles.react, on && styles.reactOn, { opacity: picked && !on ? 0.45 : pressed ? 0.7 : 1 }]}
          >
            {r.splash ? <Splash play={on} still={still} /> : null}
            <Icon name={on ? r.iconOn : r.icon} size={22} tone={on ? 'textOnAccent' : 'onCamera'} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Centre badge for a paused player, or a still that waits for a swipe. */
export function PlayerBadge({ icon, label }: { icon: IconName; label?: string }) {
  return (
    <View style={styles.badgeWrap} pointerEvents="none">
      <View style={styles.badge}>
        <Icon name={icon} size={40} tone="onCamera" />
      </View>
      {label ? <View style={styles.badgeNote}><Txt variant="small" tone="onCamera" align="center">{label}</Txt></View> : null}
    </View>
  );
}

/** A full-screen dark page inside the player (the end of today's sprouts). */
export function PlayerPage({ children }: { children: ReactNode }) {
  return <View style={styles.page}>{children}</View>;
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: 3 },
  bar: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.cameraControl },
  barFill: { backgroundColor: colors.onCamera },
  full: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  empty: { backgroundColor: colors.cameraBg },
  clip: { overflow: 'hidden' },
  // Explicit size: on the web an image's own pixel width would otherwise widen the page.
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  dayChip: {
    position: 'absolute', right: space.md, top: '40%', backgroundColor: colors.cameraControl, borderRadius: radius.pill,
    paddingHorizontal: space.sm, paddingVertical: 4,
  },
  fade: { position: 'absolute', left: 0, right: 0 },
  vital: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: colors.accent,
    borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 4,
  },
  action: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill,
    backgroundColor: colors.cameraControl, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.onCameraMuted,
  },
  pressed: { opacity: 0.7 },
  reactions: { flexDirection: 'row', gap: space.xs },
  react: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cameraControl },
  reactOn: { backgroundColor: colors.accent },
  badgeWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.xl },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cameraControl },
  badgeNote: { backgroundColor: colors.cameraControl, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.xs, maxWidth: 300 },
  page: { flex: 1, backgroundColor: colors.cameraBg, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.md },
});
