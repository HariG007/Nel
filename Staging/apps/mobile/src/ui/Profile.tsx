import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { TitleAnchor } from './Shell';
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
          <TitleAnchor><Txt variant="h2" numberOfLines={2} accessibilityRole="header">{name}</Txt></TitleAnchor>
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
  gate: { alignItems: 'center', gap: space.xs, paddingVertical: space.lg, paddingHorizontal: space.md },
  gateDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
});
