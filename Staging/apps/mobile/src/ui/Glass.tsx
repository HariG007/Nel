import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurTargetView, BlurView } from 'expo-blur';
import { useTabBarState } from '../state/tabBar';

/**
 * Glass (Android). Android blurs a specific view, not "whatever is underneath": each tab screen wraps its
 * content in `GlassTarget`, and the tab bar's `GlassBackdrop` blurs the current tab's target. Android 12+
 * blurs efficiently; older versions draw no blur, so the caller uses the thicker veil there.
 * iOS: Glass.ios.tsx. Web: Glass.web.tsx.
 */
export const GLASS_HAS_BLUR = typeof Platform.Version === 'number' && Platform.Version >= 31;

export function GlassBackdrop({ style, path }: { style?: ViewStyle; path: string }) {
  const target = useTabBarState((s) => s.targets[path]);
  if (!GLASS_HAS_BLUR || !target) return null;
  return <BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" tint="light" intensity={60} style={[StyleSheet.absoluteFill, style]} />;
}

/** Wraps a tab screen's content so the tab bar can blur it. An empty path (no tab bar) is a plain view. */
export function GlassTarget({ path, style, children }: { path: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View> | null>(null);
  const setTarget = useTabBarState((s) => s.setTarget);
  useEffect(() => {
    if (!GLASS_HAS_BLUR || !path) return;
    setTarget(path, ref);
    return () => setTarget(path, null);
  }, [path, setTarget]);
  if (!GLASS_HAS_BLUR || !path) return <View style={style}>{children}</View>;
  return <BlurTargetView ref={ref} style={style}>{children}</BlurTargetView>;
}
