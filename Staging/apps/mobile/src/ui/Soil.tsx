import { memo, useId } from 'react';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, soil, type SoilBed, type SoilLayer, type SoilTone } from '@nel/shared';

const TONE: Record<SoilTone, string> = {
  deep: soil.deep, dark: soil.dark, mid: soil.mid, light: soil.light, sand: soil.sand, laterite: soil.laterite, pebble: soil.pebble, perlite: soil.perlite,
};
const ORDER: SoilTone[] = ['deep', 'dark', 'mid', 'light', 'laterite', 'sand', 'pebble', 'perlite'];

/** One layer of grains: their shadows, the grains by material, then their highlights. A dozen shapes at most. */
function Grains({ layer }: { layer: SoilLayer }) {
  return (
    <>
      {layer.shadow ? <Path d={layer.shadow} fill={soil.deep} fillOpacity={0.55} /> : null}
      {ORDER.map((t) => (layer.fills[t] ? <Path key={t} d={layer.fills[t]} fill={TONE[t]} /> : null))}
      {layer.shine ? <Path d={layer.shine} fill={soil.highlight} fillOpacity={0.3} /> : null}
      {layer.glint ? <Path d={layer.glint} fill={soil.highlight} fillOpacity={0.85} /> : null}
    </>
  );
}

/**
 * The soil the pot stands in (domain/stage.ts draws it): the back part is a mound of potting soil with its
 * contact shadow, shading and the grains behind the pot; the front part is only the grains in front of the pot's
 * base, drawn over the pot. Static and memoised, so it renders once. Every gradient lives in the same SVG that
 * uses it (a gradient from another SVG renders as solid black on Android).
 */
export const SoilBack = memo(function SoilBack({ bed }: { bed: SoilBed }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={bed.width} height={bed.height} viewBox={`0 0 ${bed.width} ${bed.height}`} pointerEvents="none">
      <Defs>
        <RadialGradient id={`ground${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colors.text} stopOpacity={0.22} />
          <Stop offset="0.6" stopColor={colors.text} stopOpacity={0.07} />
          <Stop offset="1" stopColor={colors.text} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={`bed${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={soil.light} />
          <Stop offset="0.45" stopColor={soil.mid} />
          <Stop offset="1" stopColor={soil.dark} />
        </LinearGradient>
        <RadialGradient id={`rim${id}`} cx="50%" cy="45%" r="55%">
          <Stop offset="0.55" stopColor={soil.deep} stopOpacity={0} />
          <Stop offset="1" stopColor={soil.deep} stopOpacity={0.75} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={bed.cx} cy={bed.cy + bed.ry * 0.7} rx={bed.rx * 1.08} ry={bed.ry * 1.1} fill={`url(#ground${id})`} />
      <Path d={bed.outline} fill={`url(#bed${id})`} />
      <Path d={bed.outline} fill={`url(#rim${id})`} />
      <Grains layer={bed.back} />
    </Svg>
  );
});

export const SoilFront = memo(function SoilFront({ bed }: { bed: SoilBed }) {
  return (
    <Svg width={bed.width} height={bed.height} viewBox={`0 0 ${bed.width} ${bed.height}`} pointerEvents="none">
      <Grains layer={bed.front} />
    </Svg>
  );
});
