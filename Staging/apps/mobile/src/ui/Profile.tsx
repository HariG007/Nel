import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { Avatar } from './Home';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';

/**
 * Profile pieces (S13 grower profile, and S46 your own profile in Part 24): who, the intro story, the Wall of cheers.
 * Flat and calm: the avatar is the only solid shape; stickers carry the colour.
 */

/** Nickname, area label (never finer than city and band) and bio. */
export function ProfileHeader({ name, place, bio, children }: { name: string; place: string; bio?: string; children?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={styles.who}>
        <Avatar name={name} size={64} />
        <View style={styles.flex}>
          <Txt variant="h2" numberOfLines={2} accessibilityRole="header">{name}</Txt>
          <View style={styles.place}>
            <Icon name="location-outline" size={14} tone="textMuted" />
            <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{place}</Txt>
          </View>
        </View>
      </View>
      {bio ? <Txt>{bio}</Txt> : null}
      {children}
    </View>
  );
}

/** The 3-card intro story (PRD 7.9): who I am, why I grow, what I'm growing. Swipe sideways. */
export function IntroCards({ cards, featured, label }: { cards: Array<{ title: string; text: string }>; featured?: string; label: string }) {
  return (
    <View style={styles.introWrap}>
      {featured ? (
        <View style={styles.featured}>
          <Icon name="star" size={12} tone="textOnAccent" />
          <Txt variant="caption" tone="textOnAccent" fixed>{featured}</Txt>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled accessibilityLabel={label} contentContainerStyle={styles.introRow} style={styles.bleed}>
        {cards.map((c) => (
          <View key={c.title} style={[styles.introCard, cards.length === 1 && styles.introOnly]} accessible accessibilityLabel={`${c.title}. ${c.text}`}>
            <Txt variant="smallStrong" tone="accentText">{c.title}</Txt>
            <Txt variant="bodyStrong">{c.text}</Txt>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** The Wall of cheers (PRD 6.3): one round sticker per kind with its count, most first. */
export function CheerWall({ stickers, label }: { stickers: Array<{ key: string; icon: IconName; label: string; count: number }>; label: string }) {
  return (
    <View style={styles.wall} accessible accessibilityLabel={label}>
      {stickers.map((s) => (
        <View key={s.key} style={styles.sticker}>
          <View style={[styles.stickerDot, s.count === 0 && styles.stickerOff]}>
            <Icon name={s.icon} size={22} tone={s.count ? 'textOnAccent' : 'textMuted'} />
          </View>
          <Txt variant="bodyStrong" fixed>{String(s.count)}</Txt>
          <Txt variant="caption" tone="textMuted" numberOfLines={2} align="center">{s.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** A quiet panel for a profile you cannot see into (followers only, or blocked). */
export function ProfileGate({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={styles.gate}>
      <View style={styles.gateDot}><Icon name={icon} size={22} tone="text" /></View>
      <Txt variant="h3" align="center">{title}</Txt>
      <Txt tone="textMuted" align="center">{body}</Txt>
      {children}
    </View>
  );
}

/**
 * One streak on your profile (S46): the count, the best so far (or "your best yet"), and one quiet line about today.
 * Two sit side by side; with Large text they stack. Tapping opens what keeps it going.
 */
export function StreakCard({ icon, title, days, unit, note, noteAccent, foot, footIcon, onPress, accessibilityLabel }: {
  icon: IconName; title: string; days: number; unit: string; note: string; noteAccent?: boolean; foot?: string; footIcon?: IconName;
  onPress?: () => void; accessibilityLabel: string;
}) {
  const body = (
    <>
      <View style={styles.streakTop}>
        <View style={[styles.streakIcon, days > 0 && styles.streakIconOn]}>
          <Icon name={icon} size={18} tone={days > 0 ? 'textOnAccent' : 'textMuted'} />
        </View>
        <Txt variant="smallStrong" tone="textMuted" numberOfLines={2} style={styles.flex}>{title}</Txt>
      </View>
      <View style={styles.streakValue}>
        <Txt variant="h1" fixed>{String(days)}</Txt>
        <Txt variant="unit" tone="textMuted" numberOfLines={1} style={styles.shrink}>{unit}</Txt>
      </View>
      <Txt variant="small" tone={noteAccent ? 'accentText' : 'textMuted'}>{note}</Txt>
      {foot ? (
        <View style={styles.streakFoot}>
          {footIcon ? <Icon name={footIcon} size={14} tone="textMuted" /> : null}
          <Txt variant="caption" tone="textMuted" style={styles.shrink}>{foot}</Txt>
        </View>
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.streakCard} accessible accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [styles.streakCard, pressed && styles.pressed]}>
      {body}
    </Pressable>
  );
}

/** Level and XP (PRD 10.1) in one card: the level, the XP, and how far to the next. */
export function LevelCard({ level, xp, line, progress, progressLabel }: { level: string; xp: string; line: string; progress: number; progressLabel: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View style={styles.level}>
      <View style={styles.levelTop}>
        <Txt variant="h3" style={styles.flex}>{level}</Txt>
        <Txt variant="bodyStrong" tone="accentText">{xp}</Txt>
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel={progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} style={styles.track}>
        <View style={[styles.trackFill, { width: `${v * 100}%` }]} />
      </View>
      <Txt variant="small" tone="textMuted">{line}</Txt>
    </View>
  );
}

/**
 * The badge shelf (S46): a calm grid, three across. Earned badges are solid green medallions; the rest are outlined
 * with a thin bar for how close they are. Each opens its details.
 */
export function BadgeGrid({ children }: { children: ReactNode }) {
  return <View style={styles.badgeGrid}>{children}</View>;
}

export function BadgeTile({ icon, name, earned, progress, caption, accessibilityLabel, onPress }: {
  icon: IconName; name: string; earned: boolean; progress: number; caption: string; accessibilityLabel: string; onPress: () => void;
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID="badge-tile" style={({ pressed }) => [styles.badge, pressed && styles.pressed]}>
      <BadgeMedal icon={icon} earned={earned} />
      <Txt variant="smallStrong" align="center" numberOfLines={2} tone={earned ? 'text' : 'textMuted'}>{name}</Txt>
      {earned ? (
        <Txt variant="caption" tone="accentText" align="center" numberOfLines={1}>{caption}</Txt>
      ) : (
        <View style={styles.badgeProgress}>
          <View style={styles.badgeTrack}><View style={[styles.badgeFill, { width: `${v * 100}%` }]} /></View>
          <Txt variant="caption" tone="textMuted" align="center" numberOfLines={1}>{caption}</Txt>
        </View>
      )}
    </Pressable>
  );
}

/** The round badge medallion, also used large in the badge sheet. */
export function BadgeMedal({ icon, earned, size = 52 }: { icon: IconName; earned: boolean; size?: number }) {
  return (
    <View style={[styles.medal, { width: size, height: size, borderRadius: size / 2 }, earned ? styles.medalOn : styles.medalOff]}>
      <Icon name={icon} size={Math.round(size * 0.46)} tone={earned ? 'textOnAccent' : 'textFaint'} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { gap: space.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  introWrap: { gap: space.xs },
  featured: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: colors.accent, borderRadius: radius.pill,
    paddingHorizontal: space.xs, paddingVertical: 2,
  },
  bleed: { marginHorizontal: -space.gutter },
  introRow: { paddingHorizontal: space.gutter, gap: space.xs },
  introCard: { width: 260, minHeight: 120, padding: space.md, gap: space.xs, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.accentSoft },
  introOnly: { width: 340 },
  wall: { flexDirection: 'row', gap: space.xs },
  sticker: { flex: 1, alignItems: 'center', gap: 4 },
  stickerDot: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  stickerOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  pressed: { opacity: 0.85 },
  streakCard: {
    flexGrow: 1, flexBasis: 150, gap: space.xxs, padding: space.md, borderRadius: radius.lg, borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  streakTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: space.xxs },
  streakIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  streakIconOn: { backgroundColor: colors.accent },
  streakValue: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  streakFoot: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.xxs },
  level: { gap: space.xs, padding: space.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  levelTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  trackFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, padding: space.sm, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  badge: { width: '33.333%', alignItems: 'center', gap: 6, paddingHorizontal: space.xxs, paddingVertical: space.xxs },
  badgeProgress: { alignSelf: 'stretch', alignItems: 'center', gap: 4, paddingHorizontal: space.sm },
  badgeTrack: { alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  badgeFill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
  medal: { alignItems: 'center', justifyContent: 'center' },
  medalOn: { backgroundColor: colors.accent },
  medalOff: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  gate: { alignItems: 'center', gap: space.xs, paddingVertical: space.lg, paddingHorizontal: space.md },
  gateDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
});
