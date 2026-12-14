import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex } from '@nel/shared';
import { usePrefs, useToast } from '../state/prefs';
import { Txt } from './Text';

/** Bottom sheet. Tapping outside or the Android back button closes it. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const lite = usePrefs((s) => s.lite);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={lite ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdropWrap}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: space.lg + insets.bottom }]} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Txt variant="h2">{title}</Txt>
          {children}
        </View>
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
      style={[styles.toast, top ? { top: insets.top + 56 } : { bottom: 104 + insets.bottom }]}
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
