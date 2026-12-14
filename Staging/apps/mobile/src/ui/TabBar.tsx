import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex, type MessageKey } from '@nel/shared';
import { tapFeedback } from '../lib/haptics';
import { useT } from '../lib/i18n';
import { usePrefs } from '../state/prefs';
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

/**
 * Minimal floating tab bar: white pill, icon over label, and a soft green highlight that glides
 * to the selected tab. Lite mode moves the highlight without animation.
 */
export function TabBar({ state, onSnap }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const itemW = width > 0 ? width / count : 0;
  const x = useRef(new Animated.Value(0)).current;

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
      <View style={styles.bar} onLayout={(e) => setWidth(e.nativeEvent.layout.width - PAD * 2 - 2)}>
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
              <Icon name={on ? tab.iconOn : tab.icon} size={22} tone={on || isSnap ? 'accentText' : 'textMuted'} />
              <Txt variant="caption" fixed tone={on ? 'accentText' : 'textMuted'} numberOfLines={1} allowFontScaling={false}>{label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: zIndex.tabBar },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: PAD,
    ...shadow.card,
  },
  highlight: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  item: { alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 58, paddingHorizontal: 2 },
});
