import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { LOCAL_BLUR, LocalGlassBackdrop, LocalGlassScope, LocalGlassTarget } from './Glass';
import { Icon } from './Icon';
import { Txt } from './Text';

/** The soft edge where scrolling chips fade into the fixed button's glass. */
const FADE = 24;

/**
 * One row of quick filter chips that scrolls sideways, with a Filters button fixed at the right edge. Chips that
 * scroll under the button fade into a small frosted patch (a real blur on Android 12+, iOS and the web; Lite mode
 * and Reduce Transparency draw the page colour instead), so the button always reads clearly and the last chip
 * can still scroll fully into view beside it.
 */
export function FilterBar({ children, action }: { children: ReactNode; action: ReactNode }) {
  const lite = usePrefs((s) => s.lite);
  const reduceTransparency = useSystemFlag('reduceTransparency');
  const glass = LOCAL_BLUR && !lite && !reduceTransparency;
  const [actionW, setActionW] = useState(0);
  return (
    <LocalGlassScope>
      <View style={styles.row}>
        <LocalGlassTarget style={styles.flex}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.chips, { paddingRight: actionW + space.xs }]}
          >
            {children}
          </ScrollView>
        </LocalGlassTarget>
        <View
          style={styles.slot}
          pointerEvents="box-none"
          onLayout={(e) => setActionW(Math.round(e.nativeEvent.layout.width))}
        >
          <View pointerEvents="none" style={styles.fill}>
            <LinearGradient colors={[colors.pageClear, glass ? colors.pageVeil : colors.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fade} />
            <View style={styles.patch}>
              {glass ? <LocalGlassBackdrop /> : null}
              <View style={[styles.fill, { backgroundColor: glass ? colors.pageVeil : colors.bg }]} />
            </View>
          </View>
          <View style={styles.action}>{action}</View>
        </View>
      </View>
    </LocalGlassScope>
  );
}

/** The fixed Filters button: an icon, a label and how many filters are on. */
export function FilterButton({ label, count, accessibilityLabel, onPress }: { label: string; count: number; accessibilityLabel: string; onPress: () => void }) {
  const on = count > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [styles.button, on && styles.buttonOn, pressed && styles.pressed]}
    >
      <Icon name="options-outline" size={18} tone={on ? 'textOnPrimary' : 'text'} />
      <Txt variant="smallStrong" tone={on ? 'textOnPrimary' : 'text'}>{label}</Txt>
      {on ? (
        <View style={styles.badge}><Txt variant="caption" tone="textOnAccent" fixed>{String(count)}</Txt></View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  chips: { gap: space.xs, paddingLeft: space.gutter, paddingVertical: space.xxs },
  slot: { position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingLeft: FADE, paddingRight: space.gutter },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' },
  fade: { width: FADE },
  patch: { flex: 1, overflow: 'hidden' },
  action: { paddingLeft: space.xxs },
  button: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: space.sm,
    borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong,
  },
  buttonOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  pressed: { opacity: 0.8 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
});
