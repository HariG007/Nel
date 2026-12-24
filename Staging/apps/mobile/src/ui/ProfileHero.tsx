import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Line } from 'react-native-svg';
import { color as colors, radius, shadow, space, type MascotId } from '@nel/shared';
import { DotGrid } from './DotGrid';
import { Icon, type IconName } from './Icon';
import { Mascot } from './Mascot';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';
import { VerifiedSeal } from './Verified';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const INSET = 6;
const COVER_H = 92;
const FACE = 104, RING = 5;

export interface ProfileStat { key: string; value: string; label: string; onPress?: () => void; accessibilityLabel?: string; testID?: string }

/**
 * The top of your profile (S46, redesigned 24 Dec 2026 after the founder's references): a soft cover, your mascot
 * standing over it (tap it, hold and drag, or change it with the pencil), your nickname with the green tick once
 * verified, one quiet line of where and since when, the role and privacy chips, three numbers, and a single line
 * on what others can see. Nothing finer than the city is ever shown.
 */
export const ProfileHero = memo(function ProfileHero({ mascot, name, verified, labels, meta, chips, nudge, stats, trust, onEditMascot, onVerifiedPress }: {
  mascot: MascotId;
  name: string;
  verified: boolean;
  labels: { mascot: string; mascotHint: string; edit: string; verified: string };
  meta: string;
  chips?: ReactNode;
  /** Shown under the chips until verified ("Add your email to get verified"). */
  nudge?: ReactNode;
  stats: ProfileStat[];
  trust?: { text: string; label: string; onPress: () => void };
  onEditMascot?: () => void;
  onVerifiedPress?: () => void;
}) {
  return (
    <View style={styles.card} testID="profile-hero">
      <SmoothFill {...CARD} />
      <View style={styles.cover} pointerEvents="none">
        <LinearGradient colors={[colors.accentSoft, colors.bgRaised]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <DotGrid height={COVER_H} gap={12} />
      </View>

      <View style={styles.faceWrap}>
        <View style={styles.ring}>
          <View style={styles.frame}>
            <Mascot id={mascot} size={FACE} interactive label={labels.mascot} hint={labels.mascotHint} testID="profile-mascot" />
          </View>
        </View>
        {onEditMascot ? (
          <Pressable onPress={onEditMascot} hitSlop={8} accessibilityRole="button" accessibilityLabel={labels.edit} testID="mascot-edit" style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <Icon name="edit-outline" size={16} tone="text" />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Txt variant="h2" align="center" numberOfLines={2} accessibilityRole="header" style={styles.shrink}>{name}</Txt>
          {verified ? <VerifiedSeal size={20} label={labels.verified} onPress={onVerifiedPress} testID="profile-verified" /> : null}
        </View>
        <Txt variant="small" tone="textMuted" align="center" numberOfLines={2}>{meta}</Txt>
        {chips ? <View style={styles.chips}>{chips}</View> : null}
        {nudge}
      </View>

      <DotRule />
      <View style={styles.stats}>
        {stats.map((s, i) => {
          const inner = (
            <>
              <Txt variant="h2" align="center" fixed>{s.value}</Txt>
              <Txt variant="caption" tone="textMuted" align="center" numberOfLines={1}>{s.label}</Txt>
            </>
          );
          const a11y = s.accessibilityLabel ?? `${s.value} ${s.label}`;
          return (
            <View key={s.key} style={[styles.stat, i > 0 && styles.statSplit]}>
              {s.onPress ? (
                <Pressable onPress={s.onPress} accessibilityRole="button" accessibilityLabel={a11y} testID={s.testID} hitSlop={4} style={({ pressed }) => [styles.statIn, pressed && styles.pressed]}>{inner}</Pressable>
              ) : (
                <View style={styles.statIn} accessible accessibilityLabel={a11y} testID={s.testID}>{inner}</View>
              )}
            </View>
          );
        })}
      </View>
      {trust ? (
        <>
          <DotRule />
          <Pressable onPress={trust.onPress} accessibilityRole="link" accessibilityLabel={trust.label} testID="profile-trust" style={({ pressed }) => [styles.trust, pressed && styles.pressed]}>
            <Icon name="lock-closed-outline" size={14} tone="textFaint" />
            <Txt variant="caption" tone="textMuted" style={styles.flex}>{trust.text}</Txt>
            <Icon name="chevron-forward" size={14} tone="textFaint" />
          </Pressable>
        </>
      ) : null}
    </View>
  );
});

/** "Add your email to get verified": one quiet line under your name until both are confirmed. */
export function VerifyNudge({ label, icon = 'verified-outline', onPress }: { label: string; icon?: IconName; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID="verify-nudge" hitSlop={6} style={({ pressed }) => [styles.nudge, pressed && styles.pressed]}>
      <Icon name={icon} size={14} tone="accentText" />
      <Txt variant="smallStrong" tone="accentText" numberOfLines={2} style={styles.shrink}>{label}</Txt>
      <Icon name="chevron-forward" size={14} tone="accentText" />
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
  card: { ...smoothBox(CARD), ...shadow.card, paddingBottom: space.xs },
  cover: { position: 'absolute', top: INSET, left: INSET, right: INSET, height: COVER_H, borderRadius: radius.lg - INSET, overflow: 'hidden' },
  faceWrap: { alignSelf: 'center', marginTop: INSET + COVER_H - (FACE + RING * 2) / 2 },
  ring: { width: FACE + RING * 2, height: FACE + RING * 2, borderRadius: (FACE + RING * 2) / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...shadow.raised },
  frame: { width: FACE, height: FACE, borderRadius: FACE / 2, overflow: 'hidden', backgroundColor: colors.bg },
  edit: {
    position: 'absolute', right: -2, bottom: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', ...shadow.raised,
  },
  body: { alignItems: 'center', gap: space.xxs, paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, maxWidth: '100%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs, marginTop: space.xs },
  nudge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.xs, paddingHorizontal: space.sm, paddingVertical: 6, minHeight: 32,
    borderRadius: radius.pill, backgroundColor: colors.accentSoft, maxWidth: '100%',
  },
  rule: { marginHorizontal: space.md, height: 2 },
  stats: { flexDirection: 'row', paddingVertical: space.sm, paddingHorizontal: space.xs },
  stat: { flex: 1, minWidth: 0 },
  statSplit: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  statIn: { alignItems: 'center', gap: 2, paddingVertical: space.xxs, minHeight: 48, justifyContent: 'center' },
  trust: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.xs, minHeight: 44 },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.7 },
});
