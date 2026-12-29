import { memo, useState, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { squirclePath } from '@nel/shared';

/**
 * Smooth ("continuous") corners on every card, the way iOS draws them.
 *
 * iOS draws them natively (`borderCurve: 'continuous'`). Android and the web have no such curve, so there the card's
 * own background and border go transparent (the border keeps its width, so the layout is identical) and
 * `SmoothFill` paints the smooth shape behind the content as one SVG path, sized to the card. Until the card has
 * been measured it paints the plain rounded shape, so nothing ever flashes. The smooth shape lies inside the plain one
 * of the same radius, so the card's clip and shadow (which follow the plain radius) never cut it.
 *
 * Use one spec per kind of card: `style={[styles.card, smoothBox(SPEC)]}` with `<SmoothFill {...SPEC} />` as the
 * first child, or simply `<SmoothView spec={SPEC} style={styles.card}>`.
 */
export type SmoothSpec = {
  radius: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dashed?: boolean;
};

const DRAW = Platform.OS !== 'ios';

/**
 * The drawing's size, down to whole device pixels. Android cuts an SVG to whole pixels, so on a card whose height
 * lands between two (the Hall of Fame winner card), an outline half a pixel inside the true edge was trimmed off
 * the bottom. Drawn on the pixel grid, the whole outline always lies inside.
 */
function onGrid(v: number): number {
  const s = PixelRatio.get() || 1;
  return Math.max(0, Math.floor(v * s + 0.001) / s);
}
const CLEAR = 'transparent';

/** The card's own corner, background and border for this spec (iOS: the real thing; elsewhere: layout only). */
export function smoothBox({ radius, fill, stroke, strokeWidth = 0, dashed }: SmoothSpec): ViewStyle {
  if (DRAW) return { borderRadius: radius, backgroundColor: CLEAR, borderWidth: strokeWidth, borderColor: CLEAR };
  return {
    borderRadius: radius,
    borderCurve: 'continuous',
    backgroundColor: fill ?? CLEAR,
    borderWidth: strokeWidth,
    borderColor: stroke ?? CLEAR,
    borderStyle: dashed ? 'dashed' : 'solid',
  };
}

/** Paints the smooth card shape behind a card's content (renders nothing on iOS). Place it first, inside the card. */
export const SmoothFill = memo(function SmoothFill({ radius, fill, stroke, strokeWidth = 0, dashed }: SmoothSpec) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  if (!DRAW) return null;
  const px = 1 / (PixelRatio.get() || 1);
  // The canvas reaches PAD device pixels past the card on every side and the shape is drawn inside that margin, so
  // whatever Android rounds or trims at the canvas's own edge is only empty margin: the outline is never cut, and its
  // bottom matches its sides (the Hall of Fame winner card, 29 Dec 2026).
  const pad = 2 * px;
  const out = -strokeWidth - pad;   // absolute children sit inside the border: reach back out over it, and the margin
  const line = stroke && strokeWidth > 0;
  // The stroke in whole device pixels, so all four sides land on the pixel grid alike.
  const sw = line ? Math.max(px, Math.round(strokeWidth / px) * px) : 0;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.fill, { top: out, left: out, right: out, bottom: out }]}
      onLayout={(e) => {
        const w = onGrid(e.nativeEvent.layout.width);
        const h = onGrid(e.nativeEvent.layout.height);
        setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
      }}
    >
      {size ? (
        <Svg width={size.w} height={size.h}>
          <G transform={`translate(${pad} ${pad})`}>
            {fill ? <Path d={squirclePath(size.w - 2 * pad, size.h - 2 * pad, radius)} fill={fill} /> : null}
            {line ? (
              <Path
                d={squirclePath(size.w - 2 * pad, size.h - 2 * pad, radius, { inset: sw / 2 })}
                fill="none"
                stroke={stroke}
                strokeWidth={sw}
                strokeDasharray={dashed ? [sw * 3, sw * 2.4] : undefined}
              />
            ) : null}
          </G>
        </Svg>
      ) : (
        <View
          style={[
            styles.plain,
            { margin: pad, borderRadius: radius, backgroundColor: fill ?? CLEAR, borderWidth: strokeWidth, borderColor: stroke ?? CLEAR, borderStyle: dashed ? 'dashed' : 'solid' },
          ]}
        />
      )}
    </View>
  );
});

/** A View with smooth corners: the card's spec, its layout style, and its content. */
export function SmoothView({ spec, style, children, ...rest }: ViewProps & { spec: SmoothSpec; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <View {...rest} style={[style, smoothBox(spec)]}>
      <SmoothFill {...spec} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute' },
  plain: { flex: 1 },
});
