import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { color as colors, font, text as scale, bodyFontFor, displayFontFor, scriptLineHeight, type SemanticColor, type TextVariant } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useGlassTone } from './GlassChrome';

export interface TxtProps extends TextProps {
  variant?: TextVariant;
  tone?: SemanticColor;
  align?: TextStyle['textAlign'];
  /** Keep this size even when Large text is on (tab bar labels). */
  fixed?: boolean;
}

/** The only text component. Picks the right font for the language, grows with Large text, never clips Tamil or Kannada. */
export function Txt({ variant = 'body', tone = 'text', align, fixed, style, ...rest }: TxtProps) {
  const locale = usePrefs((s) => s.locale);
  const shown = useGlassTone(tone);
  const large = usePrefs((s) => s.largeText);
  const v = scale[variant];
  const k = large && !fixed ? 1.2 : 1;
  const family =
    v.family === 'display'
      ? displayFontFor(locale)
      : locale === 'en'
        ? font[v.family]
        : bodyFontFor(locale);
  const weight: TextStyle['fontWeight'] = locale !== 'en' && (v.family === 'bodySemibold' || v.family === 'display') ? '600' : undefined;
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={1.6}
      style={[
        {
          fontFamily: family,
          fontWeight: weight,
          fontSize: Math.round(v.size * k),
          lineHeight: scriptLineHeight(Math.round(v.lineHeight * k), locale),
          letterSpacing: locale === 'en' ? v.tracking * k : 0,
          color: colors[shown],
          textAlign: align,
        },
        style,
      ]}
      {...rest}
    />
  );
}
