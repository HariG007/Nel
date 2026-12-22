import { memo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { bodyFontFor, color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Avatar } from './Home';
import { Icon } from './Icon';
import { Txt } from './Text';

/**
 * Send a snap (S61) building blocks. A person is picked by tapping anywhere on them; the only signal is a filled
 * green check (and a green ring on recents). Rows already holding this snap say "Sent" and cannot be picked again.
 */

/** A recent person: the avatar with a ring when picked, the name under it. */
export const RecentPick = memo(function RecentPick({ name, picked, sent, sentLabel, onPress }: {
  name: string; picked: boolean; sent: boolean; sentLabel: string; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={sent}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked, disabled: sent }}
      aria-checked={picked}
      accessibilityLabel={sent ? `${name}, ${sentLabel}` : name}
      style={({ pressed }) => [styles.recent, pressed && styles.pressedScale, sent && styles.sent]}
    >
      <View style={[styles.ring, picked && styles.ringOn]}>
        <Avatar name={name} size={52} />
      </View>
      {picked ? <View style={styles.recentCheck}><Icon name="checkmark" size={12} tone="textOnAccent" /></View> : null}
      <Txt variant="caption" numberOfLines={1} align="center" style={styles.recentName}>{name}</Txt>
    </Pressable>
  );
});

/** A follower row: avatar, nickname, city (never finer), and a check circle on the right. */
export const PersonPick = memo(function PersonPick({ name, city, picked, sent, sentLabel, first, onPress }: {
  name: string; city: string | null; picked: boolean; sent: boolean; sentLabel: string; first: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={sent}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked, disabled: sent }}
      aria-checked={picked}
      accessibilityLabel={sent ? `${name}, ${sentLabel}` : city ? `${name}, ${city}` : name}
      style={({ pressed }) => [styles.row, pressed && styles.pressedRow]}
    >
      <Avatar name={name} size={40} />
      <View style={[styles.rowBody, !first && styles.rule]}>
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={1} tone={sent ? 'textMuted' : 'text'}>{name}</Txt>
          {city ? <Txt variant="small" tone="textFaint" numberOfLines={1}>{city}</Txt> : null}
        </View>
        {sent ? (
          <Txt variant="smallStrong" tone="textFaint">{sentLabel}</Txt>
        ) : (
          <View style={[styles.check, picked && styles.checkOn]}>{picked ? <Icon name="checkmark" size={14} tone="textOnAccent" /> : null}</View>
        )}
      </View>
    </Pressable>
  );
});

/** Who is picked, as overlapping avatars (up to 4, then "+N"), above the Send button. */
export function PickedStack({ names, label }: { names: readonly string[]; label: string }) {
  if (!names.length) return null;
  const shown = names.slice(0, 4);
  const more = names.length - shown.length;
  return (
    <View style={styles.stack} accessible accessibilityLabel={label}>
      {shown.map((n, i) => (
        <View key={`${n}-${i}`} style={[styles.stackItem, i > 0 && styles.stackOverlap]}><Avatar name={n} size={28} /></View>
      ))}
      {more > 0 ? <View style={[styles.stackItem, styles.stackOverlap, styles.more]}><Txt variant="caption" tone="textMuted">{`+${more}`}</Txt></View> : null}
    </View>
  );
}

/** A one-line note field: quiet until focused, with the count only near the limit. */
export function NoteField({ value, onChangeText, placeholder, max, testID }: {
  value: string; onChangeText: (v: string) => void; placeholder: string; max: number; testID?: string;
}) {
  const locale = usePrefs((s) => s.locale);
  const large = usePrefs((s) => s.largeText);
  const [focused, setFocused] = useState(false);
  const n = [...value].length;
  return (
    <View style={[styles.note, { borderColor: focused ? colors.text : colors.border }]}>
      <TextInput
        value={value}
        onChangeText={(v) => onChangeText([...v].slice(0, max).join(''))}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        returnKeyType="done"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={placeholder}
        testID={testID}
        style={[styles.noteInput, { fontFamily: bodyFontFor(locale), fontSize: large ? 19 : 16 }]}
      />
      {n > max - 20 ? <Txt variant="caption" tone={n >= max ? 'danger' : 'textFaint'}>{`${n}/${max}`}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  recent: { width: 68, alignItems: 'center', gap: 6 },
  ring: { padding: 2, borderRadius: 30, borderWidth: 2, borderColor: colors.bg },
  ringOn: { borderColor: colors.accent },
  recentCheck: {
    position: 'absolute', top: 40, right: 6, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bg,
  },
  recentName: { maxWidth: 68 },
  sent: { opacity: 0.45 },
  pressedScale: { transform: [{ scale: 0.97 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  pressedRow: { backgroundColor: colors.surfaceMuted },
  rowBody: { flex: 1, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackItem: { borderRadius: 16, borderWidth: 2, borderColor: colors.bg },
  stackOverlap: { marginLeft: -10 },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  note: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 46, paddingHorizontal: space.md,
    backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1,
  },
  noteInput: { flex: 1, minHeight: 44, color: colors.text, paddingVertical: 0 },
});
