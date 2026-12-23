import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, touchTarget } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { useOnSurface } from './Shell';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const ROW: SmoothSpec = { radius: radius.group, fill: colors.surface };
const ROW_ON_SURFACE: SmoothSpec = { radius: radius.group, fill: colors.bg };

/*
 * On/off switch and the settings row around it. Pattern from React Native Reusables' Switch (MIT):
 * role "switch" with a checked state, the whole row toggles. Green track when on, the thumb glides on
 * the native thread; Lite mode jumps.
 */

const W = 52;
const H = 32;
const THUMB = 26;
const TRAVEL = W - THUMB - 6;

export function Switch({ value, disabled, leaf = false }: { value: boolean; disabled?: boolean; leaf?: boolean }) {
  const lite = usePrefs((s) => s.lite);
  const x = useRef(new Animated.Value(value ? TRAVEL : 0)).current;
  // A small leaf unfurls on the thumb when it turns on (consent switches), and folds away when it turns off.
  const sprout = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    if (lite) { x.setValue(value ? TRAVEL : 0); sprout.setValue(value ? 1 : 0); return; }
    Animated.spring(x, { toValue: value ? TRAVEL : 0, useNativeDriver: true, speed: 20, bounciness: 4 }).start();
    if (leaf) {
      if (value) Animated.sequence([Animated.delay(90), Animated.spring(sprout, { toValue: 1, useNativeDriver: true, tension: 180, friction: 7 })]).start();
      else Animated.timing(sprout, { toValue: 0, duration: 120, useNativeDriver: true }).start();
    }
  }, [value, lite, x, sprout, leaf]);
  return (
    <View style={[styles.track, { backgroundColor: value ? colors.accent : colors.borderStrong, opacity: disabled ? 0.5 : 1 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Animated.View style={[styles.thumb, styles.thumbCenter, { transform: [{ translateX: x }] }]}>
        {leaf ? (
          <Animated.View style={{ opacity: sprout, transform: [{ scale: sprout.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }, { rotate: sprout.interpolate({ inputRange: [0, 1], outputRange: ['-50deg', '0deg'] }) }] }}>
            <Icon name="leaf" size={14} tone="accentText" />
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** A labelled row with a switch: icon, title, one plain-language line, optional tag ("Needed to grow"). */
export function SwitchRow({ icon, label, body, tag, value, onChange, disabled, leaf }: {
  icon?: IconName; label: string; body?: string; tag?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean;
  /** The thumb grows a small leaf when on (the consent switches in onboarding). */
  leaf?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  const onSurface = useOnSurface();
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        tapFeedback('light', lite);
        onChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      aria-checked={value}
      accessibilityLabel={label}
      accessibilityHint={body}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}
    >
      <SmoothFill {...(onSurface ? ROW_ON_SURFACE : ROW)} />
      {icon ? <View style={[styles.icon, onSurface && styles.iconOnSurface]}><Icon name={icon} size={22} /></View> : null}
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Txt variant="bodyStrong">{label}</Txt>
          {tag ? <View style={styles.tag}><Txt variant="caption" numberOfLines={1}>{tag}</Txt></View> : null}
        </View>
        {body ? <Txt variant="small" tone="textMuted">{body}</Txt> : null}
      </View>
      <Switch value={value} disabled={disabled} leaf={leaf} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2, padding: 3, justifyContent: 'center' },
  thumb: { width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.surface },
  thumbCenter: { alignItems: 'center', justifyContent: 'center' },
  row: { ...smoothBox(ROW), minHeight: Math.max(72, touchTarget), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  iconOnSurface: { backgroundColor: colors.surface },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
});
