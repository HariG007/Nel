import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { color as colors, type SemanticColor } from '@nel/shared';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, tone = 'text' }: { name: IconName; size?: number; tone?: SemanticColor }) {
  return <Ionicons name={name} size={size} color={colors[tone]} accessibilityElementsHidden importantForAccessibility="no" />;
}
