import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { color as colors, space } from '@nel/shared';
import { Txt } from './Text';
import { Icon } from './Icon';
import { GlassLayers, OnGlassProvider, useGlassState } from './GlassChrome';

/** Height of the header bar below the status bar. Screens under a header pad by this plus the top inset. */
export const HEADER_BAR = 52;

/** The parts of the stack's header props this header reads. */
export interface GlassHeaderProps {
  options: { title?: string; headerBackTitle?: string; headerRight?: (p: { tintColor?: string }) => ReactNode };
  back?: { title?: string } | undefined;
}

/**
 * Stack header for every pushed screen: back arrow, centred title, optional right action. It floats over the
 * screen (headerTransparent) so the content can scroll under it: the page colour at the top, glass once
 * scrolled (GlassChrome).
 */
export function GlassHeader({ options, back }: GlassHeaderProps) {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const state = useGlassState(path);
  const title = options.title ?? '';
  return (
    <View testID={state.glass ? 'header-glass' : 'header-solid'} style={{ height: insets.top + HEADER_BAR, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <GlassLayers path={path} state={state} solid={styles.solid} glassEdge="bottom" />
      <OnGlassProvider value={state.glass}>
        <View style={styles.row}>
          <View style={styles.side}>
            {back ? (
              <Pressable
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/garden'))}
                accessibilityRole="button"
                accessibilityLabel={options.headerBackTitle ?? 'Back'}
                hitSlop={8}
                style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="chevron-back" size={26} />
              </Pressable>
            ) : null}
          </View>
          <Txt variant="bodyStrong" numberOfLines={1} align="center" accessibilityRole="header" style={styles.title}>{title}</Txt>
          <View style={[styles.side, styles.right]}>{options.headerRight ? options.headerRight({ tintColor: colors.text }) : null}</View>
        </View>
      </OnGlassProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  solid: { backgroundColor: colors.bg },
  row: { height: HEADER_BAR, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs },
  side: { width: 56, flexDirection: 'row', alignItems: 'center' },
  right: { justifyContent: 'flex-end' },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
});
