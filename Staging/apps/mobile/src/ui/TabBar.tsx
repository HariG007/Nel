import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex, type MessageKey } from '@nel/shared';
import { tapFeedback } from '../lib/haptics';
import { useT } from '../lib/i18n';
import { usePrefs } from '../state/prefs';
import { useChrome } from '../state/chrome';
import { useSystemFlag } from '../lib/a11y';
import { GlassLayers, useGlassState } from './GlassChrome';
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
  /** A small dot on a tab, with what it means for screen readers (Snap: plants waiting for today's snap). */
  dots?: Partial<Record<string, string>>;
}

const TABS: Record<string, { icon: IconName; iconOn: IconName; label: MessageKey }> = {
  watch: { icon: 'eye-outline', iconOn: 'eye', label: 'tab.watch' },
  garden: { icon: 'leaf-outline', iconOn: 'leaf', label: 'tab.gardenShort' },
  snap: { icon: 'camera-outline', iconOn: 'camera', label: 'tab.snap' },
  play: { icon: 'game-controller-outline', iconOn: 'game-controller', label: 'tab.play' },
  leaderboards: { icon: 'leaderboard-outline', iconOn: 'leaderboard', label: 'tab.ranks' },
};

const PAD = 6;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const HIDE_MS = 200;
const SHOW_MS = 240;
/** The floating bar's height (tab row plus its padding); pages pin footers just above it. */
export const TAB_BAR_HEIGHT = 58 + 2 * (PAD + 1);

/**
 * Minimal floating tab bar: white pill, icon over label, and a soft green highlight that glides
 * to the selected tab. Lite mode moves the highlight without animation.
 *
 * At the top of a tab it is the solid white pill; once that tab's content scrolls under it, it turns to glass
 * (GlassChrome), and grey labels turn black so they stay AA over any photo.
 *
 * A feed screen may tuck it away while scrolling down (useChrome.barHiddenAt, Watch only): it slides below the
 * screen edge on the native driver, takes no touches and leaves the screen reader while away. Lite mode and
 * Reduce Motion hide and show it at once; it only ever hides for the screen that asked, while that screen shows.
 */
export function TabBar({ state, onSnap, dots }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const itemW = width > 0 ? width / count : 0;
  const x = useRef(new Animated.Value(0)).current;

  const path = `/${state.routes[state.index]?.name ?? ''}`;
  const glassState = useGlassState(path);
  const glass = glassState.glass;
  const hidden = useChrome((s) => s.barHiddenAt === path);
  const reduceMotion = useSystemFlag('reduceMotion');
  const bottom = Math.max(insets.bottom, space.sm) + space.xs;
  // Far enough that the shadow is gone too.
  const away = TAB_BAR_HEIGHT + bottom + space.lg;
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const to = hidden ? 1 : 0;
    if (lite || reduceMotion) {
      slide.setValue(to);
      return;
    }
    const anim = Animated.timing(slide, { toValue: to, duration: hidden ? HIDE_MS : SHOW_MS, easing: EASE_OUT, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [hidden, lite, reduceMotion, slide]);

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
    <Animated.View
      testID={hidden ? 'tab-bar-hidden' : 'tab-bar-shown'}
      pointerEvents={hidden ? 'none' : 'box-none'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[styles.wrap, { bottom, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, away] }) }] }]}
    >
      <View
        testID={glass ? 'tab-bar-glass' : 'tab-bar-solid'}
        style={styles.bar}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - PAD * 2 - 2)}
      >
        <GlassLayers path={path} state={glassState} solid={styles.solid} glassEdge="around" radius={radius.pill} />
        {itemW > 0 ? <Animated.View pointerEvents="none" style={[styles.highlight, { width: itemW, transform: [{ translateX: x }] }]} /> : null}
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const isSnap = route.name === 'snap';
          const on = !isSnap && state.index === i;
          const label = t(tab.label);
          const dot = dots?.[route.name];
          return (
            <Pressable
              key={route.key}
              accessibilityRole={isSnap ? 'button' : 'tab'}
              accessibilityState={isSnap ? undefined : { selected: on }}
              aria-selected={isSnap ? undefined : on}
              accessibilityLabel={dot ?? label}
              onPress={() => {
                tapFeedback('light', lite);
                if (isSnap) onSnap();
                else if (!on) router.navigate(`/${route.name}`);
              }}
              style={({ pressed }) => [styles.item, { width: itemW || undefined, flex: itemW ? undefined : 1, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed && !lite ? 0.96 : 1 }] }]}
            >
              <View>
                <Icon name={on ? tab.iconOn : tab.icon} size={22} tone={on || (isSnap && !glass) ? 'accentText' : glass ? 'textOnGlass' : 'textMuted'} />
                {dot ? <View testID={`tab-dot-${route.name}`} style={styles.dot} /> : null}
              </View>
              <Txt variant="caption" fixed tone={on ? 'accentText' : glass ? 'textOnGlass' : 'textMuted'} numberOfLines={1} allowFontScaling={false}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', top: -1, right: -3, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1, borderColor: colors.surface },
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: zIndex.tabBar },
  // The bar itself is see-through: the solid pill and the glass are layers under the tabs. Its 1 px of
  // extra padding stands in for the solid pill's border, so the size is unchanged. The outset shadow is drawn
  // outside the pill only, so it never shows through the glass.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    padding: PAD + 1,
    ...shadow.card,
  },
  solid: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  highlight: { position: 'absolute', top: PAD + 1, bottom: PAD + 1, left: PAD + 1, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  item: { alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 58, paddingHorizontal: 2 },
});
