import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { Button, Icon, Note, Sheet, Txt, type IconName } from '../../ui';

/**
 * The green "On this phone" badge in My snaps' header, and the sheet it opens (founder, 1 Jan 2027): what the page
 * does and how the snaps are kept. Plain facts, each true of the build: a private app folder, nothing leaves unless
 * shared (made small, city only), small copies in the grower's own Google backup, gone with the app's storage.
 */
export function SafetyBadge({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={6} testID="snaps-safety" style={({ pressed }) => [styles.badge, pressed && styles.pressed]}>
      <Icon name="shield-checkmark" size={15} tone="accentText" />
      <Txt variant="caption" tone="accentText" fixed numberOfLines={1} style={styles.badgeText}>{label}</Txt>
    </Pressable>
  );
}

export interface SafetyRow { icon: IconName; title: string; body: string }

export const SafetySheet = memo(function SafetySheet({ visible, onClose, title, what, rows, use, warn, close }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  what: string;
  rows: SafetyRow[];
  use: string;
  /** The backup is nearly or fully used (shown as a note). */
  warn: string | null;
  close: string;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.body} testID="snaps-safety-sheet">
        <View style={styles.what}><Txt variant="small">{what}</Txt></View>
        <View>
          {rows.map((r, i) => (
            <View key={r.title} style={[styles.row, i > 0 && styles.rule]} accessible accessibilityLabel={`${r.title}. ${r.body}`}>
              <View style={styles.tile}><Icon name={r.icon} size={18} tone="accentText" /></View>
              <View style={styles.flex}>
                <Txt variant="bodyStrong">{r.title}</Txt>
                <Txt variant="small" tone="textMuted">{r.body}</Txt>
              </View>
            </View>
          ))}
        </View>
        {warn ? <Note icon="backup-outline">{warn}</Note> : null}
        <Txt variant="caption" tone="textFaint">{use}</Txt>
        <Button label={close} variant="secondary" full onPress={onClose} />
      </View>
    </Sheet>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingLeft: 9, paddingRight: 12, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  badgeText: { fontWeight: '800' },
  pressed: { opacity: 0.75 },
  body: { gap: space.md },
  what: { backgroundColor: colors.bg, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.sm },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tile: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
