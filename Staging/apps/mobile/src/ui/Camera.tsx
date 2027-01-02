import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, Platform, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, space, touchTarget } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';

/**
 * Pieces of the camera screen (S30). The camera is the one dark surface in the app: white text and translucent
 * controls over the live picture, no shadows. Magic Green only marks progress.
 */

/** Round 48 px control over the picture (close, outline toggle). */
export function CameraButton({ icon, label, onPress, selected, disabled }: { icon: IconName; label: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={selected === undefined ? 'button' : 'switch'}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      hitSlop={6}
      style={({ pressed }) => [styles.round, selected && styles.roundOn, disabled && styles.dim, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} tone={selected ? 'textOnAccent' : 'onCamera'} />
    </Pressable>
  );
}

/** A short label over the picture, with an optional second line. `onPress` makes it a button (the plant switcher). */
export function CameraPill({ label, sub, icon, tone = 'plain', onPress, accessibilityLabel }: {
  label: string; sub?: string; icon?: IconName; tone?: 'plain' | 'today'; onPress?: () => void; accessibilityLabel?: string;
}) {
  const fg = tone === 'today' ? 'textOnAccent' : 'onCamera';
  const body = (
    <>
      {icon ? <Icon name={icon} size={16} tone={fg} /> : null}
      <View style={styles.shrink}>
        <Txt variant="smallStrong" tone={fg} numberOfLines={1}>{label}</Txt>
        {sub ? <Txt variant="caption" tone={tone === 'today' ? 'textOnAccent' : 'onCameraMuted'} numberOfLines={1}>{sub}</Txt> : null}
      </View>
      {onPress ? <Icon name="chevron-down" size={16} tone={fg} /> : null}
    </>
  );
  const style = [styles.pill, sub ? styles.pillTall : null, tone === 'today' && styles.pillToday];
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={({ pressed }) => [...style, pressed && styles.pressed]}>{body}</Pressable>
  ) : (
    <View style={style} accessible accessibilityLabel={accessibilityLabel ?? (sub ? `${label}, ${sub}` : label)}>{body}</View>
  );
}

/** Text that sits on the picture, on a scrim so it reads on bright leaves. */
export function CameraNote({ children, sub, icon }: { children: ReactNode; sub?: string; icon?: IconName }) {
  return (
    <View style={styles.note}>
      {icon ? <Icon name={icon} size={16} tone="onCamera" /> : null}
      <View style={styles.shrink}>
        <Txt variant="small" tone="onCamera">{children}</Txt>
        {sub ? <Txt variant="caption" tone="onCameraMuted">{sub}</Txt> : null}
      </View>
    </View>
  );
}

/** Yesterday's snap, faint, filling the picture the way it was taken, so the tray can be lined up (PRD 5.1). */
export function GhostLayer({ source }: { source: ImageSourcePropType }) {
  return <Image source={source} style={[StyleSheet.absoluteFill, styles.ghost]} resizeMode="cover" accessibilityIgnoresInvertColors pointerEvents="none" />;
}

/**
 * The framing guide between the controls. Dashed when there is no outline yet: the Day-1 anchor asks for a wide
 * shot of the tray and its surroundings (PRD 13.2).
 */
export function GuideFrame({ dashed }: { dashed: boolean }) {
  return <View style={[styles.frame, dashed && styles.frameDashed]} pointerEvents="none" />;
}

/** Reduced motion: the countdown text stays, the moving fill goes. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setReduced(v); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { live = false; sub.remove(); };
  }, []);
  return reduced;
}

const TRACK = 160;

/**
 * Hold-to-capture shutter (PRD 5.1: hold for 3 seconds). Feedback on press-in; a linear fill under it shows the
 * hold. Screen readers cannot hold, so their "activate" runs the whole 3 seconds by itself.
 */
export function ShutterButton({ holding, durationMs, disabled, label, hint, status, onHoldStart, onHoldEnd, onActivate }: {
  holding: boolean;
  durationMs: number;
  disabled?: boolean;
  label: string;
  hint: string;
  status: string; // line under the button: "Hold for 3 seconds" or "Keep holding… 2"
  onHoldStart: () => void;
  onHoldEnd: () => void;
  onActivate: () => void;
}) {
  const reduced = useReducedMotion();
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fill.stopAnimation();
    if (holding && !reduced) {
      fill.setValue(0);
      Animated.timing(fill, { toValue: 1, duration: durationMs, easing: Easing.linear, useNativeDriver: Platform.OS !== 'web' }).start();
    } else {
      fill.setValue(0);
    }
  }, [holding, reduced, durationMs, fill]);
  const translateX = fill.interpolate({ inputRange: [0, 1], outputRange: [-TRACK, 0] });

  return (
    <View style={styles.shutterWrap}>
      <Pressable
        onPressIn={disabled ? undefined : onHoldStart}
        onPressOut={disabled ? undefined : onHoldEnd}
        disabled={disabled}
        pressRetentionOffset={40}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled, busy: holding }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate' && !disabled) onActivate(); }}
        style={[styles.shutter, disabled && styles.dim]}
      >
        <View style={[styles.shutterCore, holding && styles.shutterCoreOn]} />
      </Pressable>
      <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.trackFill, { transform: [{ translateX }] }]} />
      </View>
      <Txt variant="smallStrong" tone="onCamera" align="center" accessibilityLiveRegion="polite">{status}</Txt>
    </View>
  );
}

/** Covers the picture while the snap is checked and sent (under a second, PRD 5.1). */
export function CameraBusy({ label }: { label: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.busy]} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={colors.onCamera} />
      <Txt variant="bodyStrong" tone="onCamera">{label}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, backgroundColor: colors.cameraControl, alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: colors.accent },
  pressed: { transform: [{ scale: 0.96 }] },
  dim: { opacity: 0.45 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: colors.cameraControl, maxWidth: '100%' },
  pillTall: { minHeight: touchTarget, paddingHorizontal: space.md, borderRadius: radius.md },
  pillToday: { backgroundColor: colors.today },
  shrink: { flexShrink: 1 },
  note: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'flex-start', gap: space.xs, backgroundColor: colors.cameraScrim, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: space.xs },
  ghost: { opacity: 0.34 },
  frame: { flex: 1, minHeight: 120, marginVertical: space.sm, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.onCameraMuted },
  frameDashed: { borderStyle: 'dashed' },
  shutterWrap: { alignItems: 'center', gap: space.sm },
  shutter: { width: 84, height: 84, borderRadius: 42, borderWidth: 4, borderColor: colors.onCamera, alignItems: 'center', justifyContent: 'center' },
  shutterCore: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.onCamera },
  shutterCoreOn: { backgroundColor: colors.accent, transform: [{ scale: 0.9 }] },
  track: { width: TRACK, height: 4, borderRadius: 2, backgroundColor: colors.cameraControl, overflow: 'hidden' },
  trackFill: { position: 'absolute', top: 0, bottom: 0, left: 0, width: TRACK, backgroundColor: colors.accent },
  busy: { backgroundColor: colors.cameraScrim, alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
