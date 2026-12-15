import type { ReactNode } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { color as colors, radius } from '@nel/shared';
import { drawerProgress, useDrawer } from '../../state/drawer';
import { usePrefs } from '../../state/prefs';
import { useSystemFlag } from '../../lib/a11y';

/** How far the app scene zooms out and slides while the side drawer is open (Claude-style depth). */
const SCENE_SCALE = 0.92;
const SCENE_SHIFT = 0.08; // of the screen width, towards the uncovered side

/**
 * Wraps the tab screens. While the side drawer opens, the whole scene (page, bars, tab bar) zooms out a little
 * and slides right with rounded corners, following the panel frame by frame on the native driver; closing plays
 * it back. Reduce Motion and Lite mode keep the scene still (the panel then fades or appears at once).
 */
export function DrawerScene({ children }: { children: ReactNode }) {
  const shown = useDrawer((s) => s.shown);
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const { width } = useWindowDimensions();
  const still = lite || reduceMotion;
  const scale = drawerProgress.interpolate({ inputRange: [0, 1], outputRange: [1, SCENE_SCALE] });
  const translateX = drawerProgress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.round(width * SCENE_SHIFT)] });
  return (
    <View style={styles.backdrop}>
      <Animated.View
        testID="app-scene"
        style={[styles.scene, shown && !still ? styles.zoomed : null, still ? null : { transform: [{ translateX }, { scale }] }]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.backdrop },
  scene: { flex: 1, backgroundColor: colors.bg },
  zoomed: { borderRadius: radius.panel, borderCurve: 'continuous', overflow: 'hidden' },
});
