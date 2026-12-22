import { ActivityIndicator, Animated, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { tapFeedback } from '../lib/haptics';
import { color as colors, radius, space, touchTarget, type SemanticColor } from '@nel/shared';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { useWater, useWaterButtons, WaterBoundary, type WaterTone } from './WaterButton';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';

const LOOK: Record<ButtonVariant, { bg: string; border: string; text: SemanticColor }> = {
  primary: { bg: colors.primary, border: colors.primary, text: 'textOnPrimary' },
  accent: { bg: colors.accent, border: colors.accent, text: 'textOnAccent' },
  secondary: { bg: colors.surface, border: colors.borderStrong, text: 'text' },
  ghost: { bg: 'transparent', border: 'transparent', text: 'text' },
  danger: { bg: colors.surface, border: colors.danger, text: 'danger' },
};

/** The two main-action looks get the water press; the quieter buttons keep the plain one. */
const WATER: Partial<Record<ButtonVariant, WaterTone>> = { primary: 'ink', accent: 'green' };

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

/**
 * Nel's button. Primary and accent buttons press like a small pool of water (WaterButton); every other case, and any
 * time the water cannot run (Lite mode, Reduce Motion, disabled or loading, a struggling phone, an error in the
 * water layer), it is the plain button: same size, colour and label, a gentle 0.98 press.
 */
export function Button(props: ButtonProps) {
  const still = useStill();
  const waterOn = useWaterButtons();
  const tone = WATER[props.variant ?? 'primary'];
  const plain = <PlainButton {...props} />;
  if (!tone || still || !waterOn || props.disabled || props.loading) return plain;
  return <WaterBoundary fallback={plain}><WaterPressButton {...props} tone={tone} /></WaterBoundary>;
}

function Label({ label, icon, loading, text }: { label: string; icon?: IconName; loading?: boolean; text: SemanticColor }) {
  return loading ? (
    <ActivityIndicator color={colors[text]} />
  ) : (
    <>
      {icon ? <Icon name={icon} size={20} tone={text} /> : null}
      <Txt variant="bodyStrong" tone={text} numberOfLines={2} align="center">{label}</Txt>
    </>
  );
}

function frame(size: ButtonProps['size'], full: boolean | undefined): ViewStyle {
  return { minHeight: size === 'lg' ? 56 : Math.max(48, touchTarget), alignSelf: full ? 'stretch' : 'flex-start' };
}

/** The plain button: also the fallback for the water one. */
function PlainButton({ label, onPress, variant = 'primary', size = 'md', icon, loading, disabled, full, accessibilityHint, accessibilityLabel, style }: ButtonProps) {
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
        frame(size, full),
        {
          backgroundColor: look.bg,
          borderColor: look.border,
          opacity: off ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !off ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.row}>
        <Label label={label} icon={icon} loading={loading} text={look.text} />
      </View>
    </Pressable>
  );
}

/** The water button: the hit area stays still; the body behind the label squashes, tilts, ripples and wobbles. */
function WaterPressButton({ label, onPress, variant = 'primary', size = 'md', icon, full, accessibilityHint, accessibilityLabel, style, tone }: ButtonProps & { tone: WaterTone }) {
  const look = LOOK[variant];
  const water = useWater(tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: false, busy: false }}
      onPressIn={water.onIn}
      onPressOut={water.onOut}
      onPress={() => {
        tapFeedback('light');
        onPress();
      }}
      style={[styles.base, styles.clear, frame(size, full), style]}
    >
      {water.layer}
      <Animated.View pointerEvents="none" style={[styles.row, water.label]}>
        <Label label={label} icon={icon} text={look.text} />
      </Animated.View>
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
  // The water body draws the colour; the pressable itself is a still, see-through hit area.
  // No border here (the plain one draws its border in the fill colour), so the padding carries its 1.5 px instead.
  clear: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: space.lg + 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
