import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';

export type CardTone = 'plain' | 'frost' | 'tinted' | 'today' | 'outline' | 'dashed';

const TONE: Record<CardTone, ViewStyle> = {
  plain: { backgroundColor: colors.surface, ...shadow.card },
  frost: { backgroundColor: colors.frost },
  tinted: { backgroundColor: colors.accentSoft },
  today: { backgroundColor: colors.today },
  outline: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  dashed: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.borderStrong, borderStyle: 'dashed' },
};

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
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [...base, { opacity: pressed ? 0.9 : 1 }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, gap: space.xs, overflow: 'visible' },
  padded: { padding: space.md },
});
