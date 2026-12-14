import type { ViewStyle } from 'react-native';

/**
 * Glass backdrop (Android). A real blur on Android needs the blurred content wrapped in a BlurTargetView,
 * which the tab navigator does not allow, so Android draws no blur and the caller uses the thicker veil.
 * iOS: Glass.ios.tsx (Liquid Glass on iOS 26, system blur before). Web: Glass.web.tsx.
 */
export const GLASS_HAS_BLUR = false;

export function GlassBackdrop(_props: { style?: ViewStyle }) {
  return null;
}
