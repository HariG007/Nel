import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { color as colors, radius, shadow, space, type MascotId } from '@nel/shared';
import { Icon } from './Icon';
import { Mascot } from './Mascot';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';
import { VerifiedSeal } from './Verified';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const FACE = 64;

/**
 * The top of your profile (founder's pick, 24 Dec 2026: P2's card in the Q3 page): your character (tap it, hold and
 * drag), your nickname with the green tick once verified, one line of city and since when, the role and privacy
 * pills (privacy opens what others can see), and a pencil to change your character. Nothing else sits around it.
 * Another grower's profile uses the same card (founder's pick G1, 24 Dec 2026): no pencil, and their Follow and
 * Message buttons below a hairline (`children`).
 */
export const ProfileCard = memo(function ProfileCard({ mascot, name, verified, meta, pills, labels, onEdit, onVerifiedPress, children, testID }: {
  mascot: MascotId;
  name: string;
  verified: boolean;
  /** "Bengaluru · Growing since Dec 2026" */
  meta: string;
  pills: ReactNode;
  labels: { mascot: string; mascotHint?: string; edit?: string; verified: string };
  /** Your own profile: the pencil. */
  onEdit?: () => void;
  onVerifiedPress?: () => void;
  /** Below a hairline: another grower's Follow and Message buttons, and notes about them. */
  children?: ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.card} testID={testID ?? 'profile-hero'}>
      <SmoothFill {...CARD} />
      <View style={[styles.top, !onEdit && styles.topEven]}>
      <View style={styles.face}>
        <Mascot id={mascot} size={FACE} interactive label={labels.mascot} hint={labels.mascotHint} testID="profile-mascot" />
      </View>
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <Txt variant="h2" numberOfLines={1} accessibilityRole="header" style={styles.shrink}>{name}</Txt>
          {verified ? <VerifiedSeal size={18} label={labels.verified} onPress={onVerifiedPress} testID="profile-verified" /> : null}
        </View>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{meta}</Txt>
        <View style={styles.pills}>{pills}</View>
      </View>
      {onEdit ? (
        <Pressable onPress={onEdit} hitSlop={10} accessibilityRole="button" accessibilityLabel={labels.edit ?? ''} testID="mascot-edit" style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
          <Icon name="edit-outline" size={18} tone="textMuted" />
        </Pressable>
      ) : null}
      </View>
      {children ? (
        <>
          <View style={styles.hair} />
          <View style={styles.foot}>{children}</View>
        </>
      ) : null}
    </View>
  );
});

/** A small pill in the profile card; with `onPress` it opens what it names (privacy). */
export function ProfilePill({ label, icon, tone = 'neutral', onPress, accessibilityLabel, testID }: {
  label: string; icon: 'seedling-outline' | 'eye-outline' | 'people-outline' | 'lock-closed-outline' | 'lock-closed' | 'star'; tone?: 'accent' | 'neutral';
  onPress?: () => void; accessibilityLabel?: string; testID?: string;
}) {
  const body = (
    <>
      <Icon name={icon} size={12} tone={tone === 'accent' ? 'accentText' : 'textMuted'} />
      <Txt variant="caption" tone={tone === 'accent' ? 'accentText' : 'textMuted'} fixed numberOfLines={1}>{label}</Txt>
    </>
  );
  const style = [styles.pill, tone === 'accent' ? styles.pillAccent : styles.pillNeutral];
  if (!onPress) return <View style={style} accessible accessibilityLabel={accessibilityLabel ?? label} testID={testID}>{body}</View>;
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} testID={testID} style={({ pressed }) => [style, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** A fine dotted rule across a card. */
export function DotRule() {
  return (
    <View style={styles.rule} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={2}>
        <Line x1="1" y1="1" x2="100%" y2="1" stroke={colors.borderStrong} strokeWidth={1.4} strokeDasharray="0.1 5" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), ...shadow.card, padding: space.md, paddingRight: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  topEven: { paddingRight: space.md - space.sm },
  hair: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: space.md, marginRight: space.md - space.sm },
  foot: { gap: space.sm, marginRight: space.md - space.sm },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, overflow: 'hidden', backgroundColor: colors.bg },
  text: { flex: 1, minWidth: 0, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 10, borderRadius: radius.pill },
  pillAccent: { backgroundColor: colors.accentSoft },
  pillNeutral: { backgroundColor: colors.surfaceMuted },
  edit: { alignSelf: 'flex-start', width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  rule: { marginHorizontal: space.md, height: 2 },
});
