import { createContext, useContext, useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurTargetView, BlurView } from 'expo-blur';
import { useChrome } from '../state/chrome';

/**
 * Glass backdrop (Android). Android blurs a named view, not "whatever is underneath": each screen wraps its
 * scrolling content in `GlassTarget`, and its bars blur that view. Android 12+ blurs on the GPU; older
 * versions draw no blur. iOS: Glass.ios.tsx. Web: Glass.web.tsx.
 */
const CAN_BLUR = typeof Platform.Version === 'number' && Platform.Version >= 31;

/** True when the bar for this path will really be blurred (otherwise the caller uses the thicker veil). */
export function useGlassBlur(path: string): boolean {
  const target = useChrome((s) => s.targets[path]);
  return CAN_BLUR && !!target;
}

export function GlassBackdrop({ path, radius = 0 }: { path: string; radius?: number }) {
  const target = useChrome((s) => s.targets[path]);
  if (!CAN_BLUR || !target) return null;
  // Android divides intensity by blurReductionFactor (4): 100 gives the strongest blur the library draws.
  // borderRadius is not applied to a BlurView, so it clips itself with overflow.
  return (
    <BlurView
      blurTarget={target}
      blurMethod="dimezisBlurViewSdk31Plus"
      tint="default"
      intensity={100}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, overflow: 'hidden' }}
    />
  );
}

/** Wraps a screen's scrolling content so its bars can blur it. Bars must sit outside it. */
export function GlassTarget({ path, style, children }: { path: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View> | null>(null);
  const setTarget = useChrome((s) => s.setTarget);
  const dropTarget = useChrome((s) => s.dropTarget);
  useEffect(() => {
    if (!CAN_BLUR || !path) return;
    setTarget(path, ref);
    return () => dropTarget(path, ref);
  }, [path, setTarget, dropTarget]);
  if (!CAN_BLUR || !path) return <View style={style}>{children}</View>;
  return <BlurTargetView ref={ref} style={style}>{children}</BlurTargetView>;
}

/**
 * Local glass: a small blurred patch over one scrolling strip (a button fixed over sideways-scrolling chips). The
 * scope ties the strip (the target) to the patch (the backdrop) without a screen path.
 */
const LocalCtx = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);

export function LocalGlassScope({ children }: { children: ReactNode }) {
  const ref = useRef<ComponentRef<typeof View> | null>(null);
  return <LocalCtx.Provider value={ref}>{children}</LocalCtx.Provider>;
}

export function LocalGlassTarget({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const ref = useContext(LocalCtx);
  if (!CAN_BLUR || !ref) return <View style={style}>{children}</View>;
  return <BlurTargetView ref={ref} style={style}>{children}</BlurTargetView>;
}

/** True when the local patch really blurs (Android 12+); otherwise callers use a thicker veil. */
export const LOCAL_BLUR = CAN_BLUR;

export function LocalGlassBackdrop() {
  const ref = useContext(LocalCtx);
  if (!CAN_BLUR || !ref) return null;
  return (
    <BlurView
      blurTarget={ref}
      blurMethod="dimezisBlurViewSdk31Plus"
      tint="default"
      intensity={60}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}
    />
  );
}
