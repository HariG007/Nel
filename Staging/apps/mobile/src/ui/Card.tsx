import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

export type CardTone = 'plain' | 'soft' | 'frost' | 'tinted' | 'today' | 'outline' | 'dashed';

/** Each tone's surface, drawn with smooth corners (see Smooth). */
const SURFACE: Record<CardTone, SmoothSpec> = {
  plain: { radius: radius.lg, fill: colors.surface },
  soft: { radius: radius.lg, fill: colors.surface },
  frost: { radius: radius.lg, fill: colors.frost },
  tinted: { radius: radius.lg, fill: colors.accentSoft },
  today: { radius: radius.lg, fill: colors.today },
  outline: { radius: radius.lg, fill: colors.surface, stroke: colors.border, strokeWidth: 1 },
  dashed: { radius: radius.lg, fill: colors.surface, stroke: colors.borderStrong, strokeWidth: 1.5, dashed: true },
};
const TONE = Object.fromEntries(
  (Object.keys(SURFACE) as CardTone[]).map((k) => [k, { ...smoothBox(SURFACE[k]), ...(k === 'plain' ? shadow.card : k === 'soft' ? shadow.soft : null) }]),
) as Record<CardTone, ViewStyle>;

export interface CardProps {
  children: ReactNode;
  tone?: CardTone;
  onPress?: () => void;
  accessibilityLabel?: string;
  padded?: boolean;
  style?: ViewStyle;
}

export function Card({ children, tone = 'plain', onPress, accessibilityLabel, padded = true, style }: CardProps) {
  const base = [styles.card, TONE[tone], padded ? styles.padded : null, style];
  const fill = <SmoothFill {...SURFACE[tone]} />;
  if (!onPress) return <View style={base}>{fill}{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [...base, { opacity: pressed ? 0.9 : 1 }]}>
      {fill}
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs, overflow: 'visible' },
  padded: { padding: space.md },
});
