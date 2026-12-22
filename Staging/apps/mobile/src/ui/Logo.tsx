import Svg, { Path, Rect } from 'react-native-svg';
import { color as colors } from '@nel/shared';
import { BAR_PATH, INK_PATH, LEAF_PATH, LOGO_BOX, WORDMARK_BOX } from './logoGeometry';

/**
 * Nel's logo as vectors (sharp at any size): the pale pill, "ne" in black and the green "l" with its leaf.
 * `pill` (default) is the full logo; `wordmark` drops the pill for places that already have their own ground (the
 * credits card). On the beige page the pill takes the page shade (`ground="page"`), so it reads the way the brand
 * pill reads on its light ground. `mono` paints every part one colour (a muted card). Size by `height`.
 */
export function Logo({ height, variant = 'pill', ground = 'light', mono, accessibilityLabel = 'Nel', testID }: {
  height: number;
  variant?: 'pill' | 'wordmark';
  ground?: 'light' | 'page';
  mono?: string;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const box = variant === 'pill' ? { x: 0, y: 0, width: LOGO_BOX.width, height: LOGO_BOX.height } : WORDMARK_BOX;
  const width = (height * box.width) / box.height;
  const ink = mono ?? colors.logoInk;
  const green = mono ?? colors.logoGreen;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {variant === 'pill' ? (
        <Rect x={0} y={0} width={LOGO_BOX.width} height={LOGO_BOX.height} rx={LOGO_BOX.height / 2} fill={ground === 'page' ? colors.logoPillOnPage : colors.logoPill} />
      ) : null}
      <Path d={INK_PATH} fill={ink} fillRule="evenodd" />
      <Path d={BAR_PATH} fill={green} />
      <Path d={LEAF_PATH} fill={green} />
    </Svg>
  );
}
