import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

/** Web: a CSS backdrop blur with a saturation lift, the way system materials look. */
export function useGlassBlur(_path: string): boolean {
  return true;
}

const BACKDROP = 'blur(24px) saturate(180%)';

export function GlassBackdrop({ radius = 0 }: { path: string; radius?: number }) {
  const style = {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, overflow: 'hidden',
    backdropFilter: BACKDROP, WebkitBackdropFilter: BACKDROP,
  } as unknown as ViewStyle;
  return <View style={style} />;
}

export function GlassTarget({ style, children }: { path: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}

/** Local glass (see Glass.tsx): a CSS backdrop blur over the strip. */
export function LocalGlassScope({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function LocalGlassTarget({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View style={style}>{children}</View>;
}

export const LOCAL_BLUR = true;

const LOCAL_BACKDROP = 'blur(10px) saturate(160%)';

export function LocalGlassBackdrop() {
  const style = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backdropFilter: LOCAL_BACKDROP, WebkitBackdropFilter: LOCAL_BACKDROP } as unknown as ViewStyle;
  return <View testID="local-glass" style={style} />;
}
