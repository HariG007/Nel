import { Text, View } from 'react-native';
import { isLoaded } from 'expo-font';
import { color as colors, type SemanticColor } from '@nel/shared';
import { ICON_FONT, ICON_GLYPHS, type IconName } from './iconGlyphs';
import { useGlassTone } from './GlassChrome';

export type { IconName };

/**
 * One icon from Nel's set: Material Symbols Rounded at weight 300, outline for names ending in -outline,
 * filled for the rest. The set is a small font built from assets/icons/icon-map.json by
 * scripts/build-icons.py, so only the icons we use ship with the app. Icons are decorative: the control
 * around them carries the label.
 */
export function Icon({ name, size = 22, tone = 'text' }: { name: IconName; size?: number; tone?: SemanticColor }) {
  const glyph = ICON_GLYPHS[name];
  const shown = useGlassTone(tone);
  const family = glyph.fill ? ICON_FONT.fill : ICON_FONT.outline;
  // Until the icon font is in (or if it never loads), keep the space empty: a code point drawn in a system font
  // shows up as a stray character.
  if (!isLoaded(family)) return <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no" />;
  return (
    <Text
      allowFontScaling={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      aria-hidden
      selectable={false}
      style={{
        fontFamily: family,
        fontSize: size,
        lineHeight: size,
        width: size,
        height: size,
        textAlign: 'center',
        color: colors[shown],
        includeFontPadding: false,
      }}
    >
      {String.fromCodePoint(glyph.cp)}
    </Text>
  );
}
