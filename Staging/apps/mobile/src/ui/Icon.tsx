import { Text } from 'react-native';
import { color as colors, font, type SemanticColor } from '@nel/shared';
import { ICON_GLYPHS, type IconName } from './iconGlyphs';

export type { IconName };

/**
 * One icon from Nel's set: Material Symbols Rounded at weight 300, outline for names ending in -outline,
 * filled for the rest. The set is a small font built from assets/icons/icon-map.json by
 * scripts/build-icons.py, so only the icons we use ship with the app. Icons are decorative: the control
 * around them carries the label.
 */
export function Icon({ name, size = 22, tone = 'text' }: { name: IconName; size?: number; tone?: SemanticColor }) {
  const glyph = ICON_GLYPHS[name];
  return (
    <Text
      allowFontScaling={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      aria-hidden
      selectable={false}
      style={{
        fontFamily: glyph.fill ? font.iconFill : font.icon,
        fontSize: size,
        lineHeight: size,
        width: size,
        height: size,
        textAlign: 'center',
        color: colors[tone],
        includeFontPadding: false,
      }}
    >
      {String.fromCodePoint(glyph.cp)}
    </Text>
  );
}
