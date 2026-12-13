import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tapFeedback } from '../lib/haptics';
import { color as colors, radius, shadow, space, zIndex, type MessageKey } from '@nel/shared';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

/** Minimal shape of the props React Navigation passes to a custom tab bar. */
export interface TabBarProps {
  state: { index: number; routes: Array<{ key: string; name: string }> };
  navigation: { navigate: (name: string) => void; emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  onSnap: () => void;
}

const TABS: Record<string, { icon: IconName; iconOn: IconName; label: MessageKey }> = {
  watch: { icon: 'eye-outline', iconOn: 'eye', label: 'tab.watch' },
  garden: { icon: 'leaf-outline', iconOn: 'leaf', label: 'tab.garden' },
  play: { icon: 'game-controller-outline', iconOn: 'game-controller', label: 'tab.play' },
  profile: { icon: 'person-outline', iconOn: 'person', label: 'tab.profile' },
};

/** Dark floating pill (from the field-app reference): active tab is a white pill with its label, Snap is a raised green button. */
export function TabBar({ state, navigation, onSnap }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, space.sm) + space.xs }]}>
      <View style={styles.bar}>
        {state.routes.map((route, i) => {
          if (route.name === 'snap') {
            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityLabel={t('tab.snap')}
                onPress={() => {
                  tapFeedback('medium');
                  onSnap();
                }}
                style={({ pressed }) => [styles.snap, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}
              >
                <Icon name="camera" size={24} tone="textOnAccent" />
              </Pressable>
            );
          }
          const tab = TABS[route.name];
          if (!tab) return null;
          const on = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t(tab.label)}
              onPress={() => {
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(route.name);
              }}
              style={[styles.tab, on ? styles.tabOn : styles.tabOff]}
            >
              <Icon name={on ? tab.iconOn : tab.icon} size={20} tone={on ? 'text' : 'textOnPrimary'} />
              {on ? <Txt variant="caption" tone="text" numberOfLines={1}>{t(tab.label)}</Txt> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.md, right: space.md, zIndex: zIndex.tabBar, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.primary, borderRadius: radius.pill, padding: 6, gap: 4, alignSelf: 'stretch', ...shadow.float },
  tab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, minWidth: 48, borderRadius: radius.pill, flexShrink: 1 },
  tabOn: { backgroundColor: colors.surface, paddingHorizontal: 16 },
  tabOff: { backgroundColor: 'rgba(255,255,255,0.10)', width: 48 },
  snap: { width: 58, height: 58, marginVertical: -8, borderRadius: 29, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.primary },
});
