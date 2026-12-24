import { memo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { DotRule } from './ProfileHero';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };

export interface ProgressStreak {
  key: string; icon: IconName; value: string; unit: string; label: string;
  /** One quiet line under it ("1 Freeze ready", "2 of 3 cheers today"). */
  foot?: string; footIcon?: IconName; lit: boolean; onPress: () => void; accessibilityLabel: string; testID?: string;
}
export interface ProgressFact { key: string; icon: IconName; value: string; label: string }

/**
 * Your progress in one card (founder, 24 Dec 2026): the level and XP on top with how far the next level is, both
 * streaks side by side (each opens its page), and what you have grown and helped as one row of three. The
 * community's numbers sit under the card as a single faint line. The same data as the four cards it replaces.
 */
export const ProgressCard = memo(function ProgressCard({ level, xp, progress, progressLabel, line, streaks, facts, factsLabel, note }: {
  level: string; xp: string; progress: number; progressLabel: string; line: string;
  streaks: ProgressStreak[];
  facts: ProgressFact[]; factsLabel: string;
  note?: string;
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View style={styles.wrap}>
      <View style={styles.card} testID="progress-card">
        <SmoothFill {...CARD} />
        <View style={styles.levelBlock}>
          <View style={styles.levelTop}>
            <Txt variant="h3" style={styles.flex} numberOfLines={1}>{level}</Txt>
            <View style={styles.xp}><Txt variant="smallStrong" tone="accentText" fixed>{xp}</Txt></View>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel={progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} style={styles.track}>
            <View style={[styles.fill, { width: `${v * 100}%` }]} />
          </View>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{line}</Txt>
        </View>
        <DotRule />
        <View style={styles.streaks}>
          {streaks.map((s, i) => (
            <Pressable
              key={s.key}
              onPress={s.onPress}
              accessibilityRole="button"
              accessibilityLabel={s.accessibilityLabel}
              testID={s.testID}
              style={({ pressed }) => [styles.streak, i > 0 && styles.split, pressed && styles.pressed]}
            >
              <View style={styles.streakTop}>
                <View style={[styles.disc, s.lit && styles.discOn]}><Icon name={s.icon} size={15} tone={s.lit ? 'textOnAccent' : 'textMuted'} /></View>
                <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.flex}>{s.label}</Txt>
              </View>
              <View style={styles.valueRow}>
                <Txt variant="h1" fixed>{s.value}</Txt>
                <Txt variant="unit" tone="textMuted">{s.unit}</Txt>
              </View>
              {s.foot ? (
                <View style={styles.foot}>
                  {s.footIcon ? <Icon name={s.footIcon} size={12} tone="textFaint" /> : null}
                  <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.shrink}>{s.foot}</Txt>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
        <DotRule />
        <View style={styles.facts} accessible accessibilityLabel={factsLabel}>
          {facts.map((f) => (
            <View key={f.key} style={styles.fact}>
              <Icon name={f.icon} size={15} tone="accentText" />
              <Txt variant="bodyStrong" fixed>{f.value}</Txt>
              <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.shrink}>{f.label}</Txt>
            </View>
          ))}
        </View>
      </View>
      {note ? <Txt variant="caption" tone="textFaint" align="center">{note}</Txt> : null}
    </View>
  );
});

/**
 * The badges as a strip in one card (founder, 24 Dec 2026): earned first, then the closest to earning, sideways;
 * "See all" opens the whole sticker book.
 */
export function BadgeStrip({ title, count, seeAll, onSeeAll, children }: { title: string; count: string; seeAll: string; onSeeAll: () => void; children: ReactNode }) {
  return (
    <View style={styles.card} testID="badge-strip">
      <SmoothFill {...CARD} />
      <View style={styles.badgeHead}>
        <Txt variant="h3" accessibilityRole="header">{title}</Txt>
        <Txt variant="smallStrong" tone="textMuted">{count}</Txt>
        <View style={styles.flex} />
        <Pressable onPress={onSeeAll} accessibilityRole="button" accessibilityLabel={`${seeAll}: ${title}`} hitSlop={10} testID="badges-all" style={({ pressed }) => [styles.seeAll, pressed && styles.pressed]}>
          <Txt variant="smallStrong" tone="accentText">{seeAll}</Txt>
          <Icon name="chevron-forward" size={14} tone="accentText" />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} nestedScrollEnabled>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  card: { ...smoothBox(CARD), ...shadow.card, paddingVertical: space.xs },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.75 },
  levelBlock: { paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.md, gap: space.xs },
  levelTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  xp: { paddingHorizontal: 10, height: 26, borderRadius: radius.pill, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  streaks: { flexDirection: 'row', paddingVertical: space.xs },
  streak: { flex: 1, minWidth: 0, paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2 },
  split: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  streakTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  disc: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  discOn: { backgroundColor: colors.accent },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.xs },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  badgeHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, paddingTop: space.xs },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 },
  strip: { paddingHorizontal: space.xs, paddingBottom: space.xs, gap: 2 },
});
