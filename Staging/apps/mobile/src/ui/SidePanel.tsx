import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';

const PANEL_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const SCRIM_EASE = Easing.bezier(0.23, 1, 0.32, 1);
const OPEN_MS = 280;
const CLOSE_MS = 200;
/**
 * The panel takes 88% of the phone's width on every phone size; a strip of the page stays visible to tap closed.
 * The cap only matters on tablets and wide windows.
 */
const PANEL_MAX = 440;
const PANEL_SHARE = 0.88;

/**
 * Side drawer from the left: the scrim fades while only the panel slides; closing plays it in reverse and can
 * be interrupted. Tapping the scrim or the Android back button closes it. Reduce Motion fades the panel
 * instead of sliding it; Lite mode shows and hides it at once.
 */
export function SidePanel({ visible, onClose, closeLabel, children, footer, progress, onShownChange }: {
  visible: boolean;
  /** Drive this value (0 closed, 1 open) instead of the panel's own, so the scene behind can follow it. */
  progress?: Animated.Value;
  /** True from the start of opening until closing has finished. */
  onShownChange?: (shown: boolean) => void;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
  /** Pinned under the scrolling part (version line). */
  footer?: ReactNode;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const width = Math.min(PANEL_MAX, Math.round(winW * PANEL_SHARE));
  const [mounted, setMounted] = useState(visible);
  const own = useRef(new Animated.Value(0)).current;
  const v = progress ?? own;

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);
  useEffect(() => {
    onShownChange?.(mounted);
  }, [mounted, onShownChange]);

  useEffect(() => {
    if (!mounted) return;
    const to = visible ? 1 : 0;
    if (lite) {
      v.setValue(to);
      if (!visible) setMounted(false);
      return;
    }
    const anim = Animated.timing(v, { toValue: to, duration: visible ? OPEN_MS : CLOSE_MS, easing: visible ? PANEL_EASE : SCRIM_EASE, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => anim.stop();
  }, [visible, mounted, lite, v]);

  const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [-width - insets.left, 0] });
  const motion = reduceMotion ? { opacity: v } : { transform: [{ translateX }] };

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.wrap}>
        <Animated.View style={[styles.scrim, { opacity: v }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
        </Animated.View>
        <Animated.View
          testID="side-panel"
          accessibilityViewIsModal
          style={[styles.panel, { width: width + insets.left, paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.sm, paddingLeft: insets.left }, motion]}
        >
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{children}</ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, flexDirection: 'row' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  panel: { height: '100%', backgroundColor: colors.bg, borderTopRightRadius: radius.xl, borderBottomRightRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden' },
  content: { paddingHorizontal: space.sm, paddingBottom: space.lg, gap: space.sm },
  footer: { paddingHorizontal: space.sm, paddingTop: space.xs, gap: space.xxs },
});
