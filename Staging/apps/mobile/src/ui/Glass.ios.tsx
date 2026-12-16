import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';

/** iOS: Liquid Glass where the system has it (iOS 26), otherwise the system's thin blur material. */
let liquid: boolean | null = null;
function hasLiquidGlass(): boolean {
  if (liquid === null) {
    try { liquid = isLiquidGlassAvailable(); } catch { liquid = false; }
  }
  return liquid;
}

export function useGlassBlur(_path: string): boolean {
  return true;
}

export function GlassBackdrop({ radius = 0 }: { path: string; radius?: number }) {
  const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, overflow: 'hidden' } as const;
  // Never give either view an opacity below 1: Liquid Glass stops rendering. The caller fades a layer above it.
  if (hasLiquidGlass()) return <GlassView glassEffectStyle="regular" style={fill} />;
  return <BlurView tint="systemUltraThinMaterialLight" intensity={100} style={fill} />;
}

/** iOS blurs whatever is underneath, so a screen needs no target. */
export function GlassTarget({ style, children }: { path: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}

/** Local glass (see Glass.tsx): iOS blurs whatever is underneath, so the scope and target are plain views. */
export function LocalGlassScope({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function LocalGlassTarget({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}

export const LOCAL_BLUR = true;

export function LocalGlassBackdrop() {
  return <BlurView tint="systemUltraThinMaterialLight" intensity={60} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />;
}
