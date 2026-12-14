import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

/** Web: a backdrop-filter blur of whatever is underneath. */
export const GLASS_HAS_BLUR = true;

export function GlassBackdrop({ style }: { style?: ViewStyle; path: string }) {
  return <BlurView tint="light" intensity={60} style={[StyleSheet.absoluteFill, style]} />;
}

export function GlassTarget({ style, children }: { path: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}
