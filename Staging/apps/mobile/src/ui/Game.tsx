import { memo, useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color as colors } from '@nel/shared';

/*
 * Splash's art (PRD 8.4): drawn in SVG on Nel's tokens, no image files. A glassy green-tinted drop with a glint,
 * a golden drop worth 3, a soft cloud, and a terracotta pot whose seedling grows with the points (stages 0 to 4).
 */

/** SVG ids are global on the web: each drawing gets its own, or a second copy would paint with the first's (hidden) gradient. */
function useSvgId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/** A water drop: rounded at the bottom, pointed at the top, lit from the upper left. */
export const Drop = memo(function Drop({ size, golden = false }: { size: number; golden?: boolean }) {
  const id = useSvgId(golden ? 'dropGold' : 'drop');
  return (
    <Svg width={size} height={size * 1.3} viewBox="0 0 20 26">
      <Defs>
        <LinearGradient id={`${id}Fill`} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={golden ? colors.goldSoft : colors.dropLight} />
          <Stop offset="0.55" stopColor={golden ? colors.gold : colors.dropMid} />
          <Stop offset="1" stopColor={golden ? colors.goldInk : colors.dropDeep} />
        </LinearGradient>
      </Defs>
      <Path d="M10 1 C10 1 2 11.5 2 16.6 A8 8 0 0 0 18 16.6 C18 11.5 10 1 10 1 Z" fill={`url(#${id}Fill)`} stroke={golden ? colors.goldInk : colors.dropEdge} strokeOpacity={golden ? 0.45 : 1} strokeWidth={0.8} />
      <Path d="M6.2 15.2 C6.4 12.6 7.8 10.4 9 8.8" stroke={colors.leafGlint} strokeOpacity={0.85} strokeWidth={1.4} strokeLinecap="round" fill="none" />
      <Circle cx={6.4} cy={18.4} r={1.1} fill={colors.leafGlint} opacity={0.7} />
    </Svg>
  );
});

/** A soft cloud the drops fall from. */
export const Cloud = memo(function Cloud({ width }: { width: number }) {
  const id = useSvgId('cloud');
  const h = width * 0.42;
  return (
    <Svg width={width} height={h} viewBox="0 0 120 50">
      <Defs>
        <LinearGradient id={`${id}Fill`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.cloud} />
          <Stop offset="1" stopColor={colors.cloud} stopOpacity={0.86} />
        </LinearGradient>
      </Defs>
      <Path d="M18 44 C6 44 2 34 9 28 C6 18 17 11 26 16 C30 5 47 2 55 12 C62 4 80 5 84 17 C95 13 108 20 104 31 C114 33 114 44 104 44 Z" fill={colors.cloudShade} transform="translate(0 3)" />
      <Path d="M18 44 C6 44 2 34 9 28 C6 18 17 11 26 16 C30 5 47 2 55 12 C62 4 80 5 84 17 C95 13 108 20 104 31 C114 33 114 44 104 44 Z" fill={`url(#${id}Fill)`} />
    </Svg>
  );
});

/**
 * The pot and its seedling. Stage 0 is a seed in the soil; each stage adds height and a pair of leaves; `drink`
 * (0 to 1) tilts the leaves up for a moment after a catch (the parent animates the whole pot).
 */
export const SeedlingPot = memo(function SeedlingPot({ width, stage }: { width: number; stage: 0 | 1 | 2 | 3 | 4 }) {
  const id = useSvgId('pot');
  const h = width * 1.15;
  const stem = [0, 10, 18, 26, 34][stage]!;
  const top = 46 - stem;
  return (
    <View style={{ width, height: h }}>
      <Svg width={width} height={h} viewBox="0 0 80 92">
        <Defs>
          <LinearGradient id={`${id}potFill`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.potLight} />
            <Stop offset="1" stopColor={colors.potDark} />
          </LinearGradient>
          <LinearGradient id={`${id}leafFill`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.leafLight} />
            <Stop offset="1" stopColor={colors.leafDark} />
          </LinearGradient>
          <RadialGradient id={`${id}soilFill`} cx="50%" cy="40%" r="60%">
            <Stop offset="0" stopColor={colors.soilCrumb} stopOpacity={0.85} />
            <Stop offset="1" stopColor={colors.soilCrumb} />
          </RadialGradient>
        </Defs>
        {/* The seedling, behind the rim. */}
        {stage === 0 ? (
          <Ellipse cx={40} cy={47} rx={4} ry={3} fill={colors.seed} />
        ) : (
          <G>
            <Path d={`M40 50 C39 ${44 - stem / 2} 41 ${top + 6} 40 ${top}`} stroke={colors.leafDark} strokeWidth={2.4} fill="none" strokeLinecap="round" />
            <Path d={`M40 ${top + 2} C33 ${top - 8} 22 ${top - 4} 20 ${top + 2} C27 ${top + 8} 35 ${top + 8} 40 ${top + 2} Z`} fill={`url(#${id}leafFill)`} />
            <Path d={`M40 ${top + 2} C47 ${top - 8} 58 ${top - 4} 60 ${top + 2} C53 ${top + 8} 45 ${top + 8} 40 ${top + 2} Z`} fill={`url(#${id}leafFill)`} />
            {stage >= 3 ? (
              <G>
                <Path d={`M40 ${top + 16} C35 ${top + 10} 27 ${top + 12} 25 ${top + 17} C31 ${top + 21} 36 ${top + 20} 40 ${top + 16} Z`} fill={`url(#${id}leafFill)`} opacity={0.9} />
                <Path d={`M40 ${top + 16} C45 ${top + 10} 53 ${top + 12} 55 ${top + 17} C49 ${top + 21} 44 ${top + 20} 40 ${top + 16} Z`} fill={`url(#${id}leafFill)`} opacity={0.9} />
              </G>
            ) : null}
            {stage === 4 ? <Circle cx={40} cy={top - 1} r={2.4} fill={colors.today} /> : null}
          </G>
        )}
        {/* Soil, rim and pot. */}
        <Ellipse cx={40} cy={50} rx={25} ry={5} fill={`url(#${id}soilFill)`} />
        <Rect x={11} y={50} width={58} height={9} rx={4} fill={colors.potRim} />
        <Path d="M15 58 L65 58 L59 88 C58.4 90.4 56.6 91.5 54 91.5 L26 91.5 C23.4 91.5 21.6 90.4 21 88 Z" fill={`url(#${id}potFill)`} />
        <Path d="M21 64 L59 64" stroke={colors.leafGlint} strokeOpacity={0.18} strokeWidth={1.2} />
      </Svg>
    </View>
  );
});
