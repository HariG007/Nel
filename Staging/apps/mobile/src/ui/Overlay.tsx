import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex } from '@nel/shared';
import { usePrefs, useToast } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { HEADER_BAR, OnSurfaceProvider } from './Shell';

/** The iOS sheet curve for the panel; a strong ease-out for the scrim. Both run on the native driver. */
const SHEET_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const SCRIM_EASE = Easing.bezier(0.23, 1, 0.32, 1);
const OPEN_MS = 300;
const SCRIM_MS = 200;
const CLOSE_MS = 220;

/**
 * Bottom sheet. The scrim fades in place at one fixed intensity (`overlay`) while only the panel rises; closing
 * plays the same in reverse and can be interrupted. Tapping the scrim or the Android back button closes it.
 * Reduce Motion fades the panel instead of sliding it; Lite mode shows and hides it at once.
 */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [panelH, setPanelH] = useState(0);
  const scrim = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    const to = visible ? 1 : 0;
    if (lite) {
      scrim.setValue(to);
      lift.setValue(to);
      if (!visible) setMounted(false);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(scrim, { toValue: to, duration: visible ? SCRIM_MS : CLOSE_MS, easing: SCRIM_EASE, useNativeDriver: true }),
      Animated.timing(lift, { toValue: to, duration: visible ? (reduceMotion ? SCRIM_MS : OPEN_MS) : CLOSE_MS, easing: SHEET_EASE, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => anim.stop();
  }, [visible, mounted, lite, reduceMotion, scrim, lift]);

  // Until the panel is measured it waits a full screen below, so it never flashes in place.
  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [panelH || winH, 0] });
  const panelMotion = reduceMotion ? { opacity: lift } : { transform: [{ translateY }] };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdropWrap}>
        <Animated.View style={[styles.backdrop, { opacity: scrim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => setPanelH(Math.ceil(e.nativeEvent.layout.height))}
          style={[styles.sheet, { paddingBottom: space.lg + insets.bottom }, panelMotion]}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />
          <Txt variant="h2">{title}</Txt>
          <OnSurfaceProvider>{children}</OnSurfaceProvider>
        </Animated.View>
      </View>
    </Modal>
  );
}

/**
 * Rendered once at the root. Sits above the tab bar on tab screens; on full-screen flows (no tab bar, a main
 * button pinned at the bottom) it sits at the top so it never covers that button.
 */
export function ToastHost() {
  const message = useToast((s) => s.message);
  const clear = useToast((s) => s.clear);
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const top = path.startsWith('/onboarding') || path.startsWith('/camera') || path.startsWith('/check-in') || path.startsWith('/grow-next');
  if (!message) return null;
  return (
    <Pressable
      onPress={clear}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.toast, top ? { top: insets.top + HEADER_BAR + space.xxs } : { bottom: 104 + insets.bottom }]}
    >
      <Txt variant="small" tone="textOnPrimary">{message}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdropWrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, gap: space.md, maxHeight: '85%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  toast: { position: 'absolute', left: space.md, right: space.md, backgroundColor: colors.primary, borderRadius: radius.md, padding: space.md, zIndex: zIndex.toast, ...shadow.float },
});
