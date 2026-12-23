import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const DIGEST: SmoothSpec = { radius: radius.group, fill: colors.surface };

export interface InboxLine {
  key: string;
  icon: IconName;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  /** Read aloud with the row: "Unread". */
  unreadLabel: string;
  onPress: () => void;
}

/**
 * One day of the inbox: the same quiet card as the wallet's activity, with the day printed small at its top. A row
 * shows what happened, one or two lines of detail and the time. Unread rows carry a green dot and a tinted icon;
 * opening one clears both. Rows highlight on press (full-width rows do not scale).
 */
export const InboxCard = memo(function InboxCard({ day, lines }: { day: string; lines: readonly InboxLine[] }) {
  return (
    <View style={styles.card}>
      <Txt variant="caption" tone="textMuted" accessibilityRole="header" style={styles.day}>{day}</Txt>
      {lines.map((l, i) => (
        <Pressable
          key={l.key}
          onPress={l.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${l.unread ? `${l.unreadLabel}. ` : ''}${l.title}. ${l.body}. ${l.time}`}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          testID={`inbox-${l.key}`}
        >
          <View style={[styles.icon, l.unread ? styles.iconOn : styles.iconOff]}>
            <Icon name={l.icon} size={16} tone={l.unread ? 'accentText' : 'textMuted'} />
          </View>
          <View style={[styles.body, i > 0 && styles.rule]}>
            <View style={styles.flex}>
              <Txt variant={l.unread ? 'bodyStrong' : 'body'} numberOfLines={2}>{l.title}</Txt>
              {l.body ? <Txt variant="small" tone="textMuted" numberOfLines={2}>{l.body}</Txt> : null}
            </View>
            <View style={styles.side}>
              <Txt variant="caption" tone={l.unread ? 'accentText' : 'textFaint'} numberOfLines={1}>{l.time}</Txt>
              <View style={[styles.dot, !l.unread && styles.dotOff]} />
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
});

/** The day's digest, in one quiet line above the inbox: when it goes out and what it would lead with. */
export function DigestCard({ title, when, detail, icon = 'bell-outline', onPress, testID }: {
  title: string; when: string; detail: string; icon?: IconName; onPress?: () => void; testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}, ${when}. ${detail}`}
      style={({ pressed }) => [styles.digest, pressed && styles.pressed]}
      testID={testID}
    >
      <SmoothFill {...DIGEST} />
      <View style={[styles.icon, styles.iconOn]}><Icon name={icon} size={16} tone="accentText" /></View>
      <View style={styles.flex}>
        <View style={styles.digestHead}>
          <Txt variant="smallStrong">{title}</Txt>
          <Txt variant="small" tone="textFaint">{'·'}</Txt>
          <Txt variant="smallStrong" tone="accentText">{when}</Txt>
        </View>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{detail}</Txt>
      </View>
      {onPress ? <Icon name="chevron-forward" size={18} tone="textFaint" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', paddingTop: 10, overflow: 'hidden' },
  day: { paddingHorizontal: 14, paddingBottom: 2, letterSpacing: 0.2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 14 },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  iconOn: { backgroundColor: colors.accentSoft },
  iconOff: { backgroundColor: colors.surfaceMuted },
  body: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  side: { alignItems: 'flex-end', gap: 6, paddingTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  dotOff: { opacity: 0 },
  digest: { ...smoothBox(DIGEST), flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  digestHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
});
