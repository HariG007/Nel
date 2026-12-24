import { memo, useMemo } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { CERT_METAL, font, sealGeometry, type CertRank } from '@nel/shared';

/**
 * The certificate's medal in the app (S47b): the same rosette as on the page, in gold, silver or bronze, with the
 * place in the middle. Decorative unless `label` is given.
 */
export const MedalSeal = memo(function MedalSeal({ rank, size = 96, ordinal, label }: { rank: CertRank; size?: number; ordinal: string; label?: string }) {
  const g = useMemo(() => sealGeometry(size), [size]);
  const m = CERT_METAL[rank];
  const id = `m${rank}s${size}`;
  return (
    <Svg
      width={size}
      height={g.height}
      viewBox={`0 0 ${size} ${g.height}`}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!label}
    >
      <Defs>
        <LinearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={m.hi} /><Stop offset="0.5" stopColor={m.mid} /><Stop offset="1" stopColor={m.lo} />
        </LinearGradient>
        <RadialGradient id={`${id}b`} cx="0.35" cy="0.3" r="0.8">
          <Stop offset="0" stopColor={m.hi} /><Stop offset="0.7" stopColor={m.mid} /><Stop offset="1" stopColor={m.lo} />
        </RadialGradient>
      </Defs>
      {g.ribbons.map((r) => (
        <G key={r.rotate} rotation={r.rotate} origin={`${r.cx}, ${r.cy}`}>
          <Path d={r.body} fill={m.lo} />
          <Path d={r.shade} fill={m.mid} opacity={0.55} />
        </G>
      ))}
      <Path d={g.rim} fill={`url(#${id}a)`} />
      <Circle cx={g.c} cy={g.c} r={g.disc} fill={`url(#${id}b)`} stroke={m.hi} strokeWidth={1} strokeOpacity={0.8} />
      <Circle cx={g.c} cy={g.c} r={g.ring} fill="none" stroke={m.ink} strokeOpacity={0.35} strokeWidth={1} />
      <SvgText x={g.c} y={g.c + size * 0.11} textAnchor="middle" fontFamily={font.display} fontSize={size * 0.32} fill={m.ink}>{String(rank)}</SvgText>
      {ordinal.length <= 2 ? (
        <SvgText x={g.c + size * 0.1} y={g.c - size * 0.03} fontFamily={font.display} fontSize={size * 0.12} fill={m.ink}>{ordinal}</SvgText>
      ) : null}
    </Svg>
  );
});
