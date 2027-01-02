import { Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, touchTarget, type SemanticColor } from '@nel/shared';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

export type PillTone = 'neutral' | 'accent' | 'warning' | 'danger' | 'dark' | 'today';

const PILL: Record<PillTone, { bg: string; fg: SemanticColor; border: string }> = {
  neutral: { bg: colors.surface, fg: 'textMuted', border: colors.border },
  accent: { bg: colors.accentSoft, fg: 'accentText', border: colors.accentSoft },
  warning: { bg: colors.warningSoft, fg: 'warningText', border: colors.warningSoft },
  danger: { bg: colors.dangerSoft, fg: 'danger', border: colors.dangerSoft },
  dark: { bg: colors.primary, fg: 'textOnInk', border: colors.primary },
  today: { bg: colors.today, fg: 'textOnAccent', border: colors.today }, // black on lime in both themes
};

/** Small status label: "Snap today", "On track", "Partner". Not tappable. */
export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: PillTone; icon?: IconName }) {
  const p = PILL[tone];
  return (
    <View style={[styles.pill, { backgroundColor: p.bg, borderColor: p.border }]}>
      {icon ? <Icon name={icon} size={12} tone={p.fg} /> : null}
      <Txt variant="caption" tone={p.fg}>{label}</Txt>
    </View>
  );
}

/** Tappable filter or choice. Selected chips are black. */
export function Chip({ label, selected, onPress, icon, disabled, accessibilityLabel, testID }: { label: string; selected?: boolean; onPress: () => void; icon?: IconName; disabled?: boolean; accessibilityLabel?: string; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      aria-selected={!!selected}
      aria-disabled={!!disabled}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
      ]}
    >
      {icon ? <Icon name={icon} size={16} tone={selected ? 'textOnInk' : 'text'} /> : null}
      <Txt variant="small" tone={selected ? 'textOnInk' : 'text'} style={disabled ? styles.struck : undefined}>{label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  struck: { textDecorationLine: 'line-through' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: touchTarget - 8, justifyContent: 'center' },
});
