import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { color as colors, type SemanticColor } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useChrome } from '../state/chrome';
import { useSystemFlag } from '../lib/a11y';
import { GlassBackdrop, useGlassBlur } from './Glass';

/**
 * Shared glass for every bar (tab bar, stack header, Watch header, status-bar strip). A bar is its solid self
 * while its screen sits at the top; once the content scrolls under it, the solid layer fades out over a blurred
 * backdrop and a thin white veil. Reduce Transparency and Lite mode keep it solid; Reduce Motion swaps at once.
 */

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const FADE_MS = 200;

export interface GlassState {
  glass: boolean;
  allowed: boolean;
  instant: boolean;
}

export function useGlassState(path: string): GlassState {
  const under = useChrome((s) => s.under[path] ?? false);
  const lite = usePrefs((s) => s.lite);
  const reduceTransparency = useSystemFlag('reduceTransparency');
  const reduceMotion = useSystemFlag('reduceMotion');
  const allowed = !lite && !reduceTransparency;
  return { glass: under && allowed, allowed, instant: lite || reduceMotion };
}

/** Grey text and icons inside a glass bar turn black, so they keep AA over any photo (see tokens). */
const OnGlass = createContext(false);

export function OnGlassProvider({ value, children }: { value: boolean; children: ReactNode }) {
  return <OnGlass.Provider value={value}>{children}</OnGlass.Provider>;
}

export function useGlassTone(tone: SemanticColor): SemanticColor {
  const on = useContext(OnGlass);
  return on && (tone === 'textMuted' || tone === 'textFaint') ? 'textOnGlass' : tone;
}

/**
 * The layers behind a bar's content: the glass (mounted the first time it is needed, then kept, and never
 * faded itself because Liquid Glass stops drawing below opacity 1) and the solid look on top of it.
 */
export function GlassLayers({ path, state, solid, glassEdge, radius = 0 }: {
  path: string;
  state: GlassState;
  /** The bar's look at the top of the page (background, border). */
  solid: ViewStyle;
  /** Hairline on the glass: around a pill, or along a bar's bottom edge. */
  glassEdge: 'around' | 'bottom' | 'none';
  radius?: number;
}) {
  const { glass, allowed, instant } = state;
  const blurred = useGlassBlur(path);
  const [armed, setArmed] = useState(glass);
  if (glass && !armed) setArmed(true);
  const solidOpacity = useRef(new Animated.Value(glass ? 0 : 1)).current;

  useEffect(() => {
    const to = glass ? 0 : 1;
    if (instant) {
      solidOpacity.setValue(to);
      return;
    }
    const anim = Animated.timing(solidOpacity, { toValue: to, duration: FADE_MS, easing: EASE_OUT, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [glass, instant, solidOpacity]);

  const edge = glassEdge === 'around' ? styles.edgeAround : glassEdge === 'bottom' ? styles.edgeBottom : null;
  return (
    <>
      {armed && allowed ? (
        <View pointerEvents="none" style={[styles.fill, { borderRadius: radius, overflow: 'hidden' }]}>
          <GlassBackdrop path={path} radius={radius} />
          <View style={[styles.fill, { backgroundColor: blurred ? colors.glassVeil : colors.glassVeilNoBlur }]} />
          {edge ? <View style={[styles.fill, { borderRadius: radius }, edge]} /> : null}
        </View>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.fill, { borderRadius: radius }, solid, { opacity: solidOpacity }]} />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  edgeAround: { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.glassEdge },
  edgeBottom: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.glassEdge },
});
