import { memo, useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { bannerInk as INK } from '@nel/shared';

/**
 * The Garden banners' illustrations (founder, 24 Dec 2026), drawn as vectors so they show at once with the banner
 * (no image to load or decode) and stay sharp at any size: a camera (Daily snap), a speech bubble wearing a straw hat
 * (Ask a farmer) and a gold cup on a green block (Leaderboards). Clay-style gradients lit from the upper left, like
 * the podium; colours from `bannerInk`.
 *
 * Each drawing keeps its gradients in its own <Svg> (a gradient referenced across SVGs renders black on Android), and
 * each instance gets its own ids, so the copies at either end of the endless banner row never clash.
 */
export type BannerArtKind = 'camera' | 'farmer' | 'trophy';

/** Width / height of each drawing. */
export const BANNER_ART_RATIO: Record<BannerArtKind, number> = {
  camera: 168 / 124,
  farmer: 168 / 146,
  trophy: 124 / 156,
};

export const BannerArt = memo(function BannerArt({ kind, height }: { kind: BannerArtKind; height: number }) {
  // useId gives ":r1:"-style ids; keep letters and digits so url(#…) works everywhere.
  const k = useId().replace(/[^a-zA-Z0-9]/g, '');
  const width = height * BANNER_ART_RATIO[kind];
  return (
    <Svg width={width} height={height} viewBox={VIEW[kind]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {kind === 'camera' ? <Camera k={k} /> : kind === 'farmer' ? <Farmer k={k} /> : <Trophy k={k} />}
    </Svg>
  );
});

const VIEW: Record<BannerArtKind, string> = {
  camera: '0 0 168 124',
  farmer: '0 0 168 146',
  trophy: '0 0 124 156',
};

function Camera({ k }: { k: string }) {
  return (
    <>
      <Defs>
      <LinearGradient id={`cb${k}`} x1="0" y1="0" x2="0.35" y2="1"><Stop offset="0" stopColor={INK.camera1}/><Stop offset="0.55" stopColor={INK.camera2}/><Stop offset="1" stopColor={INK.camera3}/></LinearGradient>
      <LinearGradient id={`cs${k}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={INK.camera4}/><Stop offset="1" stopColor={INK.camera5}/></LinearGradient>
      <LinearGradient id={`cg${k}`} x1="0" y1="0" x2="0.2" y2="1"><Stop offset="0" stopColor={INK.camera6}/><Stop offset="0.5" stopColor={INK.camera7}/><Stop offset="1" stopColor={INK.camera8}/></LinearGradient>
      <RadialGradient id={`cl${k}`} cx="0.4" cy="0.35" r="0.7"><Stop offset="0" stopColor={INK.camera9}/><Stop offset="0.7" stopColor={INK.camera10}/><Stop offset="1" stopColor={INK.camera11}/></RadialGradient>
      <LinearGradient id={`cr${k}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={INK.camera12}/><Stop offset="0.45" stopColor={INK.camera13}/><Stop offset="1" stopColor={INK.camera14}/></LinearGradient>
      <RadialGradient id={`cy${k}`} cx="0.42" cy="0.4" r="0.62"><Stop offset="0" stopColor={INK.camera15}/><Stop offset="0.62" stopColor={INK.camera16}/><Stop offset="0.8" stopColor={INK.camera17}/><Stop offset="1" stopColor={INK.camera18}/></RadialGradient>
      <LinearGradient id={`co${k}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={INK.camera19}/><Stop offset="1" stopColor={INK.camera20}/></LinearGradient>
      <LinearGradient id={`ch${k}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={INK.camera12} stopOpacity="0.85"/><Stop offset="1" stopColor={INK.camera12} stopOpacity="0"/></LinearGradient>
      <ClipPath id={`cc${k}`}><Rect x="8" y="34" width="146" height="80" rx="24"/></ClipPath>
      </Defs>
      <Rect x="34" y="20" width="50" height="24" rx="9" fill={`url(#cs${k})`}/>
      <Rect x="31" y="17" width="50" height="24" rx="9" fill={`url(#cb${k})`}/>
      <Ellipse cx="126" cy="32" rx="13" ry="6" fill={INK.camera14}/>
      <Rect x="113" y="25" width="26" height="7" fill={INK.camera24}/>
      <Ellipse cx="126" cy="25" rx="13" ry="6" fill={`url(#cr${k})`}/>
      <Ellipse cx="126" cy="23" rx="9.5" ry="4.2" fill={`url(#co${k})`}/>
      <Rect x="13" y="39" width="146" height="80" rx="24" fill={`url(#cs${k})`}/>
      <G clipPath={`url(#cc${k})`}>
      <Rect x="8" y="34" width="146" height="80" fill={`url(#cb${k})`}/>
      <Rect x="8" y="62" width="146" height="34" fill={`url(#cg${k})`}/>
      <Rect x="8" y="62" width="146" height="2" fill={INK.camera12} opacity="0.25"/>
      </G>
      <Rect x="14" y="37" width="134" height="20" rx="10" fill={`url(#ch${k})`} opacity="0.7"/>
      <Rect x="116" y="44" width="26" height="13" rx="5" fill={INK.camera26}/>
      <Rect x="116" y="43" width="26" height="12" rx="5" fill={INK.camera27}/>
      <Circle cx="69" cy="82" r="36" fill={INK.camera28} opacity="0.35"/>
      <Circle cx="66" cy="79" r="35" fill={`url(#cl${k})`}/>
      <Circle cx="66" cy="79" r="27.5" fill="none" stroke={`url(#cr${k})`} strokeWidth="6"/>
      <Circle cx="66" cy="79" r="23" fill={`url(#cy${k})`}/>
      <Ellipse cx="57" cy="69" rx="7" ry="4.6" fill={INK.camera12} opacity="0.9" transform="rotate(-30 57 69)"/>
      <Circle cx="75" cy="88" r="2.6" fill={INK.camera12} opacity="0.5"/>
    </>
  );
}

function Farmer({ k }: { k: string }) {
  return (
    <>
      <Defs>
      <LinearGradient id={`fb${k}`} x1="0" y1="0" x2="0.3" y2="1"><Stop offset="0" stopColor={INK.farmer1}/><Stop offset="0.6" stopColor={INK.farmer2}/><Stop offset="1" stopColor={INK.farmer3}/></LinearGradient>
      <LinearGradient id={`fs${k}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={INK.farmer4}/><Stop offset="1" stopColor={INK.farmer5}/></LinearGradient>
      <RadialGradient id={`fd${k}`} cx="0.35" cy="0.3" r="0.75"><Stop offset="0" stopColor={INK.farmer6}/><Stop offset="0.55" stopColor={INK.camera7}/><Stop offset="1" stopColor={INK.farmer8}/></RadialGradient>
      <LinearGradient id={`fh${k}`} x1="0" y1="0" x2="0.4" y2="1"><Stop offset="0" stopColor={INK.farmer9}/><Stop offset="0.5" stopColor={INK.farmer10}/><Stop offset="1" stopColor={INK.farmer11}/></LinearGradient>
      <LinearGradient id={`fu${k}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={INK.farmer12}/><Stop offset="1" stopColor={INK.farmer13}/></LinearGradient>
      <LinearGradient id={`fg${k}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={INK.camera6}/><Stop offset="1" stopColor={INK.camera8}/></LinearGradient>
      <LinearGradient id={`fw${k}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={INK.camera12} stopOpacity="0.9"/><Stop offset="1" stopColor={INK.camera12} stopOpacity="0"/></LinearGradient>
      </Defs>
      <Path d="M44 50 H112 A32 32 0 0 1 144 82 V94 A32 32 0 0 1 112 126 H60 C52 134 40 139 27 138 C33 133 36 127 36 120 A32 32 0 0 1 12 94 V82 A32 32 0 0 1 44 50 Z" fill={`url(#fs${k})`} transform="translate(5 6)"/>
      <Path d="M44 50 H112 A32 32 0 0 1 144 82 V94 A32 32 0 0 1 112 126 H60 C52 134 40 139 27 138 C33 133 36 127 36 120 A32 32 0 0 1 12 94 V82 A32 32 0 0 1 44 50 Z" fill={`url(#fb${k})`}/>
      <Rect x="22" y="53" width="112" height="22" rx="11" fill={`url(#fw${k})`} opacity="0.65"/>
      <Circle cx="56" cy="91" r="8.5" fill={INK.farmer18} opacity="0.08" transform="translate(1.5 2)"/>
      <Circle cx="80" cy="91" r="8.5" fill={INK.farmer18} opacity="0.08" transform="translate(1.5 2)"/>
      <Circle cx="104" cy="91" r="8.5" fill={INK.farmer18} opacity="0.08" transform="translate(1.5 2)"/>
      <Circle cx="56" cy="90" r="8" fill={`url(#fd${k})`}/><Circle cx="80" cy="90" r="8" fill={`url(#fd${k})`}/><Circle cx="104" cy="90" r="8" fill={`url(#fd${k})`}/>
      <Circle cx="53.5" cy="87" r="2.2" fill={INK.camera12} opacity="0.75"/><Circle cx="77.5" cy="87" r="2.2" fill={INK.camera12} opacity="0.75"/><Circle cx="101.5" cy="87" r="2.2" fill={INK.camera12} opacity="0.75"/>
      <G transform="rotate(-14 120 40)">
      <Ellipse cx="120" cy="45" rx="47" ry="13" fill={`url(#fu${k})`}/>
      <Ellipse cx="120" cy="42" rx="47" ry="12.5" fill={`url(#fh${k})`}/>
      <Path d="M96 41 c0 -16 8 -30 24 -30 s24 14 24 30 c-8 4 -40 4 -48 0 z" fill={`url(#fh${k})`}/>
      <Path d="M110 14 c4 3 16 3 20 0" stroke={INK.farmer12} strokeWidth="2" fill="none" opacity="0.5" strokeLinecap="round"/>
      <Path d="M96.5 35 c8 4 39 4 47 0 l0.5 6 c-8 4 -40 4 -48 0 z" fill={`url(#fg${k})`}/>
      <Path d="M103 22 c4 -6 10 -9 17 -9" stroke={INK.camera12} strokeWidth="3" fill="none" opacity="0.45" strokeLinecap="round"/>
      <Path d="M80 44 c10 5 70 5 80 0 M86 48 c10 4 58 4 68 0" stroke={INK.farmer12} strokeWidth="1" fill="none" opacity="0.35"/>
      </G>
    </>
  );
}

function Trophy({ k }: { k: string }) {
  return (
    <>
      <Defs>
      <LinearGradient id={`tg${k}`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={INK.trophy1}/><Stop offset="0.28" stopColor={INK.trophy2}/><Stop offset="0.5" stopColor={INK.trophy3}/><Stop offset="1" stopColor={INK.trophy4}/></LinearGradient>
      <LinearGradient id={`ti${k}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={INK.trophy5}/><Stop offset="1" stopColor={INK.trophy6}/></LinearGradient>
      <LinearGradient id={`tt${k}`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={INK.trophy7}/><Stop offset="1" stopColor={INK.trophy8}/></LinearGradient>
      <LinearGradient id={`tb${k}`} x1="0" y1="0" x2="0.3" y2="1"><Stop offset="0" stopColor={INK.trophy9}/><Stop offset="1" stopColor={INK.trophy10}/></LinearGradient>
      <LinearGradient id={`tp${k}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={INK.trophy11}/><Stop offset="1" stopColor={INK.trophy12}/></LinearGradient>
      <LinearGradient id={`tl${k}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={INK.farmer6}/><Stop offset="1" stopColor={INK.trophy14}/></LinearGradient>
      </Defs>
      <Path d="M18 116 l12 -10 h68 l12 10 z" fill={`url(#tp${k})`}/>
      <Rect x="18" y="116" width="92" height="34" rx="7" fill={`url(#tb${k})`}/>
      <Rect x="18" y="116" width="92" height="3" fill={INK.camera12} opacity="0.2"/>
      <Rect x="44" y="126" width="40" height="13" rx="2.5" fill={`url(#tg${k})`}/>
      <Ellipse cx="64" cy="112" rx="27" ry="6.5" fill={INK.trophy16}/>
      <Rect x="37" y="104" width="54" height="8" fill={`url(#tg${k})`}/>
      <Ellipse cx="64" cy="104" rx="27" ry="6.5" fill={`url(#tt${k})`}/>
      <Rect x="57" y="82" width="14" height="22" fill={`url(#tg${k})`}/>
      <Ellipse cx="64" cy="86" rx="13" ry="5" fill={`url(#tg${k})`}/>
      <Path d="M30 30 c-14 -2 -22 6 -20 18 c2 12 14 18 26 18" stroke={`url(#tg${k})`} strokeWidth="7.5" fill="none" strokeLinecap="round"/>
      <Path d="M98 30 c14 -2 22 6 20 18 c-2 12 -14 18 -26 18" stroke={`url(#tg${k})`} strokeWidth="7.5" fill="none" strokeLinecap="round"/>
      <Path d="M24 24 c0 34 16 58 40 58 s40 -24 40 -58 z" fill={`url(#tg${k})`}/>
      <Ellipse cx="64" cy="24" rx="40" ry="10" fill={`url(#tt${k})`}/>
      <Ellipse cx="64" cy="25" rx="35" ry="7.5" fill={`url(#ti${k})`}/>
      <Ellipse cx="40" cy="44" rx="4.5" ry="14" fill={INK.camera12} opacity="0.45" transform="rotate(-12 40 44)"/>
      <Path d="M64 38 c10 6 12 18 0 28 c-12 -10 -10 -22 0 -28 z" fill={`url(#tl${k})`}/>
      <Path d="M64 41 v28" stroke={INK.farmer8} strokeWidth="1.4" strokeLinecap="round" opacity="0.6"/>
    </>
  );
}
