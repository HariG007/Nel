import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex, type MessageKey } from '@nel/shared';
import { tapFeedback } from '../lib/haptics';
import { useT } from '../lib/i18n';
import { usePrefs } from '../state/prefs';
import { useTabBarState } from '../state/tabBar';
import { useSystemFlag } from '../lib/a11y';
import { GLASS_HAS_BLUR, GlassBackdrop } from './Glass';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

/**
 * Only `state` is read from the navigator's tab bar props. Navigation goes through expo-router's
 * `router`, because the navigator's own `navigation` object is not passed to custom tab bars in
 * every Expo Router version (it was undefined in SDK 58 and crashed every tab tap).
 */
export interface TabBarProps {
  state: { index: number; routes: Array<{ key: string; name: string }> };
  onSnap: () => void;
}

const TABS: Record<string, { icon: IconName; iconOn: IconName; label: MessageKey }> = {
  watch: { icon: 'eye-outline', iconOn: 'eye', label: 'tab.watch' },
  garden: { icon: 'leaf-outline', iconOn: 'leaf', label: 'tab.gardenShort' },
  snap: { icon: 'camera-outline', iconOn: 'camera', label: 'tab.snap' },
  play: { icon: 'game-controller-outline', iconOn: 'game-controller', label: 'tab.play' },
  profile: { icon: 'person-outline', iconOn: 'person', label: 'tab.profile' },
};

const PAD = 6;

/** Strong ease-out for the solid-to-glass cross-fade. */
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const FADE_MS = 200;

/**
 * Minimal floating tab bar: white pill, icon over label, and a soft green highlight that glides
 * to the selected tab. Lite mode moves the highlight without animation.
 *
 * At the top of a tab it is the solid white pill. Once that tab's content scrolls under it, the solid layer
 * fades out over a glass backdrop (Liquid Glass on iOS 26, the system blur elsewhere) with a light veil, so
 * labels stay AA over any photo. Reduce Transparency and Lite mode keep it solid; Reduce Motion swaps instantly.
 */
export function TabBar({ state, onSnap }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const itemW = width > 0 ? width / count : 0;
  const x = useRef(new Animated.Value(0)).current;

  const path = `/${state.routes[state.index]?.name ?? ''}`;
  const under = useTabBarState((s) => s.under[path] ?? false);
  const reduceTransparency = useSystemFlag('reduceTransparency');
  const reduceMotion = useSystemFlag('reduceMotion');
  const glassAllowed = !lite && !reduceTransparency;
  const glass = under && glassAllowed;
  // The glass is only mounted once it is first needed, then kept so switching back and forth costs nothing.
  const [armed, setArmed] = useState(false);
  if (glass && !armed) setArmed(true);
  const solid = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const to = glass ? 0 : 1;
    if (lite || reduceMotion) {
      solid.setValue(to);
      return;
    }
    const anim = Animated.timing(solid, { toValue: to, duration: FADE_MS, easing: EASE_OUT, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [glass, lite, reduceMotion, solid]);

  useEffect(() => {
    if (!itemW) return;
    const to = state.index * itemW;
    if (lite) {
      x.setValue(to);
      return;
    }
    const anim = Animated.spring(x, { toValue: to, useNativeDriver: true, damping: 22, stiffness: 240, mass: 0.9 });
    anim.start();
    return () => anim.stop();
  }, [state.index, itemW, lite, x]);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, space.sm) + space.xs }]}>
      <View
        testID={glass ? 'tab-bar-glass' : 'tab-bar-solid'}
        style={styles.bar}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - PAD * 2 - 2)}
      >
        {armed && glassAllowed ? (
          <View pointerEvents="none" style={styles.glass}>
            <GlassBackdrop style={styles.round} />
            <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: GLASS_HAS_BLUR ? colors.glassVeil : colors.glassVeilNoBlur }]} />
          </View>
        ) : null}
        <Animated.View pointerEvents="none" style={[styles.solid, { opacity: solid }]} />
        {itemW > 0 ? <Animated.View pointerEvents="none" style={[styles.highlight, { width: itemW, transform: [{ translateX: x }] }]} /> : null}
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const isSnap = route.name === 'snap';
          const on = !isSnap && state.index === i;
          const label = t(tab.label);
          return (
            <Pressable
              key={route.key}
              accessibilityRole={isSnap ? 'button' : 'tab'}
              accessibilityState={isSnap ? undefined : { selected: on }}
              aria-selected={isSnap ? undefined : on}
              accessibilityLabel={label}
              onPress={() => {
                tapFeedback('light', lite);
                if (isSnap) onSnap();
                else if (!on) router.navigate(`/${route.name}`);
              }}
              style={({ pressed }) => [styles.item, { width: itemW || undefined, flex: itemW ? undefined : 1, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed && !lite ? 0.96 : 1 }] }]}
            >
              <Icon name={on ? tab.iconOn : tab.icon} size={22} tone={on || isSnap ? 'accentText' : glass ? 'textOnGlass' : 'textMuted'} />
              <Txt variant="caption" fixed tone={on ? 'accentText' : glass ? 'textOnGlass' : 'textMuted'} numberOfLines={1} allowFontScaling={false}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: zIndex.tabBar },
  // The bar itself is see-through: the solid pill and the glass are layers under the tabs. The outset
  // shadow is drawn outside the pill only, so it never shows through the glass.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: PAD,
    ...shadow.card,
  },
  round: { borderRadius: radius.pill },
  solid: { ...StyleSheet.absoluteFillObject, top: -1, left: -1, right: -1, bottom: -1, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  glass: { ...StyleSheet.absoluteFillObject, top: -1, left: -1, right: -1, bottom: -1, borderRadius: radius.pill, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  highlight: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  item: { alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 58, paddingHorizontal: 2 },
});
