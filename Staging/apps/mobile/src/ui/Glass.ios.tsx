import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';

/** iOS: Liquid Glass where the system has it (iOS 26), otherwise the system's chrome blur material. */
export const GLASS_HAS_BLUR = true;

let liquid: boolean | null = null;
function hasLiquidGlass(): boolean {
  if (liquid === null) {
    try { liquid = isLiquidGlassAvailable(); } catch { liquid = false; }
  }
  return liquid;
}

export function GlassBackdrop({ style }: { style?: ViewStyle; path: string }) {
  // Never give either view an opacity below 1: Liquid Glass stops rendering. The caller fades a layer above it.
  if (hasLiquidGlass()) return <GlassView glassEffectStyle="regular" style={[StyleSheet.absoluteFill, style]} />;
  return <BlurView tint="systemChromeMaterialLight" intensity={80} style={[StyleSheet.absoluteFill, style]} />;
}

/** iOS blurs whatever is underneath, so a tab screen needs no target. */
export function GlassTarget({ style, children }: { path: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}
