import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { tapFeedback } from '../lib/haptics';
import { color as colors, radius, space, touchTarget, type SemanticColor } from '@nel/shared';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';

const LOOK: Record<ButtonVariant, { bg: string; border: string; text: SemanticColor }> = {
  primary: { bg: colors.primary, border: colors.primary, text: 'textOnPrimary' },
  accent: { bg: colors.accent, border: colors.accent, text: 'textOnAccent' },
  secondary: { bg: colors.surface, border: colors.borderStrong, text: 'text' },
  ghost: { bg: 'transparent', border: 'transparent', text: 'text' },
  danger: { bg: colors.surface, border: colors.danger, text: 'danger' },
};

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  accessibilityHint?: string;
  /** When the visible label is not enough on its own ("Approve" next to a name: "Approve Suresh"). */
  accessibilityLabel?: string;
  style?: ViewStyle;
}

export function Button({ label, onPress, variant = 'primary', size = 'md', icon, loading, disabled, full, accessibilityHint, accessibilityLabel, style }: ButtonProps) {
  const look = LOOK[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => {
        tapFeedback('light');
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: look.bg,
          borderColor: look.border,
          minHeight: size === 'lg' ? 56 : Math.max(48, touchTarget),
          alignSelf: full ? 'stretch' : 'flex-start',
          opacity: off ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !off ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={colors[look.text]} />
        ) : (
          <>
            {icon ? <Icon name={icon} size={20} tone={look.text} /> : null}
            <Txt variant="bodyStrong" tone={look.text} numberOfLines={2} align="center">
              {label}
            </Txt>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
