import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors } from '@nel/shared';
import { useStill } from './Motion';

/** The drawing's own proportions (a 6.1-inch Pro outline), and the size every screen inside is designed at. */
export const PHONE_RATIO = 446 / 216;
export const SCREEN_W = 200;
/** A touch taller than the drawing needs, so a dark screen never leaves a sliver at the bottom edge. */
export const SCREEN_H = 436;

/**
 * A continuous-curvature rounded rectangle (a superellipse corner, the way Apple draws its corners), as an SVG path.
 * `r` is how far along each edge the corner reaches. Pure and cheap: called once per size.
 */
export function squirclePath(x: number, y: number, w: number, h: number, r: number, n = 5, steps = 24): string {
  const pts: string[] = [];
  const corners: Array<[number, number, number, number]> = [
    [x + w - r, y + r, -Math.PI / 2, 0],
    [x + w - r, y + h - r, 0, Math.PI / 2],
    [x + r, y + h - r, Math.PI / 2, Math.PI],
    [x + r, y + r, Math.PI, 1.5 * Math.PI],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let k = 0; k <= steps; k++) {
      const t = a0 + ((a1 - a0) * k) / steps;
      const c = Math.cos(t);
      const s = Math.sin(t);
      pts.push(`${(cx + r * Math.abs(c) ** (2 / n) * Math.sign(c)).toFixed(2)} ${(cy + r * Math.abs(s) ** (2 / n) * Math.sign(s)).toFixed(2)}`);
    }
  }
  return `M${pts.join(' L')} Z`;
}

/**
 * A real-looking phone for Welcome (founder, 26 Dec 2026): continuous corners, a natural titanium rim with light on
 * its edges, the Action button, volume and side buttons, a black bezel and the Dynamic Island with its lens.
 *
 * The screen (`children`, drawn at SCREEN_W × SCREEN_H and scaled to fit) sits under the frame, and the frame is cut
 * out exactly along the screen's own curve, so the screen's corners are the frame's. The frame is vector art drawn
 * once per size; the only motion is the glint, a soft band of light that crosses the glass when `glint` changes
 * (a translate on the native thread). `frame` fades the rim, bezel and island away (the finale, where the phone
 * becomes the app). Hidden from screen readers: the caller says what the phone shows.
 */
export const PhoneFrame = memo(function PhoneFrame({ width, glint = 0, frame, children, dark }: {
  width: number;
  /** Change it to send one glint across the glass. */
  glint?: number;
  /** 1 = the full frame, 0 = gone. Defaults to 1. */
  frame?: Animated.AnimatedInterpolation<number> | Animated.Value;
  children?: ReactNode;
  dark?: boolean;
}) {
  const still = useStill();
  const g = useMemo(() => {
    const W = width;
    const H = Math.round(W * PHONE_RATIO);
    const k = W / 216;
    const R = W * 0.245;
    const rim = 2.6 * k;
    const bez = 5.6 * k;
    const sx = rim + bez;
    const outer = squirclePath(0, 0, W, H, R);
    const inner = squirclePath(rim, rim, W - 2 * rim, H - 2 * rim, R - rim);
    const screen = squirclePath(sx, sx, W - 2 * sx, H - 2 * sx, R - sx * 0.98);
    const line = squirclePath(rim * 0.45, rim * 0.45, W - rim * 0.9, H - rim * 0.9, R - rim * 0.45);
    const edge = squirclePath(rim + 0.6 * k, rim + 0.6 * k, W - 2 * rim - 1.2 * k, H - 2 * rim - 1.2 * k, R - rim - 0.6 * k);
    const btn = (y: number, h: number, right: boolean) => ({ x: right ? W - 0.2 * k : -2.4 * k, y: Math.round(H * y), h: Math.round(H * h), w: 2.6 * k });
    return {
      W, H, k, sx, outer, inner, screen, line, edge,
      sw: W - 2 * sx,
      sh: H - 2 * sx,
      // The screen view's corner must stay outside the frame's cut-out everywhere, so the bezel always covers it: a
      // circle of 0.4 of the curve's size reaches less far into the corner than the superellipse (no light or dark
      // sliver at the corners, founder 26 Dec 2026).
      sr: (R - sx) * 0.4,
      buttons: [btn(0.175, 0.045, false), btn(0.255, 0.085, false), btn(0.36, 0.085, false), btn(0.29, 0.13, true)],
    };
  }, [width]);

  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still || !glint) return;
    sweep.setValue(0);
    const a = Animated.timing(sweep, { toValue: 1, duration: 1000, delay: 180, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [glint, still, sweep]);

  const scale = g.sw / SCREEN_W;
  const frameStyle = frame ? { opacity: frame } : null;
  return (
    <View style={{ width: g.W, height: g.H }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.screen, { left: g.sx, top: g.sx, width: g.sw, height: g.sh, borderRadius: g.sr, backgroundColor: dark ? colors.primary : colors.surfaceMuted }]}>
        <View style={[styles.design, { transform: [{ scale }] }]}>
          {children}
        </View>
        <LinearGradient
          pointerEvents="none"
          colors={[colors.phoneGlare, colors.clear, colors.clear, colors.phoneGlareEnd]}
          locations={[0, 0.4, 0.72, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.8 }}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.glint, {
            width: g.sw * 0.4,
            height: g.sh * 1.4,
            top: -g.sh * 0.2,
            opacity: sweep.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 0] }),
            transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-g.sw * 0.6, g.sw * 1.2] }) }, { rotate: '14deg' }],
          }]}
        >
          <LinearGradient colors={[colors.clear, colors.phoneGlint, colors.clear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <Animated.View pointerEvents="none" style={[styles.frame, { left: -3 * g.k, width: g.W + 6 * g.k, height: g.H }, frameStyle]}>
        <Svg width={g.W + 6 * g.k} height={g.H} viewBox={`${-3 * g.k} 0 ${g.W + 6 * g.k} ${g.H}`}>
          <Defs>
            <SvgGradient id="ti" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.phoneRimMid} />
              <Stop offset="0.18" stopColor={colors.phoneRimHi} />
              <Stop offset="0.34" stopColor={colors.phoneRimLo} />
              <Stop offset="0.62" stopColor={colors.phoneRim} />
              <Stop offset="0.82" stopColor={colors.phoneRimHi} />
              <Stop offset="1" stopColor={colors.phoneRimDeep} />
            </SvgGradient>
            <SvgGradient id="bt" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.phoneRim} />
              <Stop offset="0.5" stopColor={colors.phoneRimLo} />
              <Stop offset="1" stopColor={colors.phoneRim} />
            </SvgGradient>
            <SvgGradient id="hl" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.surface} stopOpacity={0.95} />
              <Stop offset="0.25" stopColor={colors.surface} stopOpacity={0} />
              <Stop offset="0.75" stopColor={colors.surface} stopOpacity={0} />
              <Stop offset="1" stopColor={colors.surface} stopOpacity={0.7} />
            </SvgGradient>
          </Defs>
          {g.buttons.map((b, i) => <Rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={1.3 * g.k} fill="url(#bt)" />)}
          {/* Rim: the outline less the bezel; bezel: the inner outline less the screen. Even-odd cuts the holes. */}
          <Path d={`${g.outer} ${g.inner}`} fill="url(#ti)" fillRule="evenodd" />
          <Path d={g.line} fill="none" stroke="url(#hl)" strokeWidth={0.9 * g.k} />
          <Path d={`${g.inner} ${g.screen}`} fill={colors.phoneBezel} fillRule="evenodd" />
          <Path d={g.edge} fill="none" stroke={colors.phoneEdge} strokeWidth={0.8 * g.k} />
        </Svg>
        <View style={[styles.island, { top: g.sx + 9 * scale, width: 62 * scale, height: 18 * scale, borderRadius: 9 * scale, marginLeft: -31 * scale }]}>
          <View style={[styles.lens, { width: 10 * scale, height: 10 * scale, borderRadius: 5 * scale, right: 5 * scale }]}>
            <View style={[styles.lensGlow, { width: 2.4 * scale, height: 2 * scale, left: 2.4 * scale, top: 2.2 * scale }]} />
          </View>
        </View>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  screen: { position: 'absolute', overflow: 'hidden' },
  design: { position: 'absolute', left: 0, top: 0, width: SCREEN_W, height: SCREEN_H, transformOrigin: 'left top' },
  glint: { position: 'absolute', left: 0 },
  frame: { position: 'absolute', top: 0 },
  island: { position: 'absolute', left: '50%', backgroundColor: colors.phoneIsland, justifyContent: 'center' },
  lens: { position: 'absolute', backgroundColor: colors.phoneLens },
  lensGlow: { position: 'absolute', borderRadius: 2, backgroundColor: colors.phoneLensGlow },
});
