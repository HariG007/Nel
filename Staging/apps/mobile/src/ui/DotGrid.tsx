import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Mask, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color as colors } from '@nel/shared';

/**
 * The quiet texture at the top of a page (after the founder's reference): a fine dot grid with a soft green glow,
 * fading out downwards so the content below sits on the plain page. One static SVG (a repeating pattern under a
 * gradient mask), drawn once and never animated. It sits behind the page's first content and takes no touches.
 */
export const DotGrid = memo(function DotGrid({ height = 300, gap = 14 }: { height?: number; gap?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View pointerEvents="none" style={[styles.box, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={height}>
        <Defs>
          <Pattern id={`dots${id}`} x="0" y="0" width={gap} height={gap} patternUnits="userSpaceOnUse">
            <Circle cx={gap / 2} cy={gap / 2} r={1.1} fill={colors.text} fillOpacity={0.16} />
          </Pattern>
          <LinearGradient id={`fade${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.textOnPrimary} stopOpacity={1} />
            <Stop offset="0.55" stopColor={colors.textOnPrimary} stopOpacity={0.55} />
            <Stop offset="1" stopColor={colors.textOnPrimary} stopOpacity={0} />
          </LinearGradient>
          <Mask id={`mask${id}`} x="0" y="0" width="100%" height={height}>
            <Rect x="0" y="0" width="100%" height={height} fill={`url(#fade${id})`} />
          </Mask>
          <RadialGradient id={`glow${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={0.2} />
            <Stop offset="0.6" stopColor={colors.accent} stopOpacity={0.06} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="82%" cy={height * 0.18} rx="62%" ry={height * 0.55} fill={`url(#glow${id})`} />
        <Rect x="0" y="0" width="100%" height={height} fill={`url(#dots${id})`} mask={`url(#mask${id})`} />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', top: 0, left: 0, right: 0 },
});
