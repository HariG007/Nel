import { memo, useId } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const ADD: SmoothSpec = { radius: radius.lg, stroke: colors.borderStrong, strokeWidth: 1.5, dashed: true };

/**
 * A plant in My Garden (after the founder's reference): the plant's illustration rises out of the top of a light
 * card and stands on a soft contact shadow; under it two quiet chips give the crop's day and the days to harvest,
 * and the name, today's state and one pill action sit at the bottom. The latest snap shows as a small round photo in
 * the corner. Minimal: no lines, no badges.
 *
 * Everything is static (one small SVG for the shadow), so a garden of many plants scrolls as lightly as text.
 */

export interface GardenStat { icon: IconName; text: string; a11y: string }
export interface GardenAction { label: string; icon: IconName; tone: 'accent' | 'done' | 'quiet'; onPress?: () => void; a11yLabel?: string }

/** How much of the art stands above the card, as a share of its height. */
const RISE = 0.46;
const STAT_H = 30;
/** Where the pot's foot sits in the art, as a share of its height (the shadow goes there). */
const FOOT = 0.93;

export function gardenCardArtHeight(width: number): number {
  return Math.round(width * 0.66);
}

/** The space a card takes above its own top for the rising art, so a row of cards (and add cards) line up. */
export function gardenCardRise(width: number): number {
  return Math.round(gardenCardArtHeight(width) * RISE);
}

export const GardenCard = memo(function GardenCard({ width, art, artRatio, title, sub, stats, action, snap, snapLabel, onPress, a11yLabel, testID }: {
  width: number;
  art: ImageSourcePropType;
  /** Width over height of the art. */
  artRatio: number;
  title: string;
  sub: string;
  stats: [GardenStat, GardenStat];
  action: GardenAction;
  /** The latest snap, as a small round photo in the corner. */
  snap?: ImageSourcePropType | null;
  snapLabel?: string;
  onPress: () => void;
  a11yLabel: string;
  testID?: string;
}) {
  const artH = gardenCardArtHeight(width);
  const artW = Math.round(artH * artRatio);
  const rise = gardenCardRise(width);
  const inCard = artH - rise; // the art's lower part, inside the card
  const artLeft = (width - artW) / 2;
  const statsTop = inCard + 12;
  // A soft contact shadow where the pot stands, so it sits on the card rather than floating over it.
  const footY = artH * FOOT - rise;
  const shadowRx = artW * 0.34;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');

  return (
    <View style={[styles.item, { width, paddingTop: rise }]} testID={testID}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        style={({ pressed }) => [styles.card, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
      >
        <SmoothFill {...CARD} />
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={width} height={footY + 14}>
          <Defs>
            <RadialGradient id={`foot${id}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.text} stopOpacity={0.16} />
              <Stop offset="0.55" stopColor={colors.text} stopOpacity={0.06} />
              <Stop offset="1" stopColor={colors.text} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={width / 2} cy={footY} rx={shadowRx} ry={8} fill={`url(#foot${id})`} />
        </Svg>
        <View style={[styles.statRow, { marginTop: statsTop }]}>
          {stats.map((s, i) => (
            <View key={i} style={styles.stat} accessible accessibilityLabel={s.a11y}>
              <Icon name={s.icon} size={15} tone="accentText" />
              <Txt variant="smallStrong" fixed numberOfLines={1}>{s.text}</Txt>
            </View>
          ))}
        </View>
        <View style={styles.foot}>
          <View style={styles.titles}>
            <Txt variant="h3" numberOfLines={1}>{title}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
          </View>
          <Pressable
            onPress={action.onPress}
            disabled={!action.onPress}
            accessibilityRole="button"
            accessibilityLabel={action.a11yLabel ?? action.label}
            accessibilityState={{ disabled: !action.onPress }}
            hitSlop={6}
            style={({ pressed }) => [styles.pill, PILL[action.tone], pressed && styles.pillPressed]}
          >
            <Icon name={action.icon} size={15} tone={action.tone === 'accent' ? 'textOnAccent' : action.tone === 'done' ? 'accentText' : 'textMuted'} />
            <Txt variant="smallStrong" fixed numberOfLines={1} tone={action.tone === 'accent' ? 'textOnAccent' : action.tone === 'done' ? 'accentText' : 'textMuted'}>{action.label}</Txt>
          </Pressable>
        </View>
        {snap ? (
          <View style={styles.snap} accessible accessibilityRole="image" accessibilityLabel={snapLabel}>
            <Image source={snap} style={styles.snapImg} resizeMode="cover" accessibilityIgnoresInvertColors />
          </View>
        ) : null}
      </Pressable>
      {/* The art stands over the card's top edge; it takes no touches, so the card under it still opens. */}
      <View pointerEvents="none" style={[styles.art, { width: artW, height: artH, left: artLeft }]}>
        <Image source={art} style={styles.fill} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
    </View>
  );
});

/** The last card in the row: start another plant. Same height as a plant card, dashed. */
export function GardenAddCard({ width, label, sub, onPress }: { width: number; label: string; sub: string; onPress: () => void }) {
  return (
    <View style={[styles.item, { width, paddingTop: gardenCardRise(width) }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${sub}`}
        style={({ pressed }) => [styles.add, { minHeight: cardBodyHeight(width), transform: [{ scale: pressed ? 0.985 : 1 }] }]}
      >
        <SmoothFill {...ADD} />
        <View style={styles.addDot}><Icon name="add" size={24} tone="text" /></View>
        <Txt variant="h3" align="center">{label}</Txt>
        <Txt variant="small" tone="textMuted" align="center">{sub}</Txt>
      </Pressable>
    </View>
  );
}

/** A plant card's shape while the garden loads. */
export function GardenCardSkeleton({ width }: { width: number }) {
  return (
    <View style={[styles.item, { width, paddingTop: gardenCardRise(width) }]} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[styles.card, styles.skel, { minHeight: cardBodyHeight(width) }]}>
        <SmoothFill {...CARD} />
        <View style={[styles.skelBlock, styles.skelArt, { width: width * 0.36, height: gardenCardArtHeight(width) - gardenCardRise(width) - 6 }]} />
        <View style={[styles.skelBlock, { width: '55%', height: 16, marginTop: 'auto' }]} />
        <View style={[styles.skelBlock, { width: '35%', height: 12, marginTop: 8 }]} />
      </View>
    </View>
  );
}

/** A plant card's own height below its top edge (art inside, numbers, name and action). */
function cardBodyHeight(width: number): number {
  return gardenCardArtHeight(width) - gardenCardRise(width) + 12 + STAT_H + space.md + 46 + space.md;
}

const PILL = StyleSheet.create({
  accent: { backgroundColor: colors.accent },
  done: { backgroundColor: colors.accentSoft },
  quiet: { backgroundColor: colors.surfaceMuted },
});

const styles = StyleSheet.create({
  item: { position: 'relative' },
  card: {
    ...smoothBox(CARD), paddingHorizontal: space.md, paddingBottom: space.md,
    ...shadow.card,
  },
  art: { position: 'absolute', top: 0 },
  fill: { width: '100%', height: '100%' },
  statRow: { flexDirection: 'row', justifyContent: 'center', gap: space.xs, height: STAT_H, alignItems: 'center' },
  stat: {
    flexDirection: 'row', alignItems: 'center', gap: 5, height: STAT_H, paddingHorizontal: 11, borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: space.md, minHeight: 46 },
  titles: { flex: 1, minWidth: 0, gap: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 14, borderRadius: radius.pill },
  pillPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  snap: {
    position: 'absolute', top: 12, right: 12, width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: colors.surface,
    overflow: 'hidden', backgroundColor: colors.accentSoft, ...shadow.raised,
  },
  snapImg: { width: '100%', height: '100%' },
  add: {
    ...smoothBox(ADD),
    alignItems: 'center', justifyContent: 'center', gap: 4, padding: space.md,
  },
  addDot: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 6, ...shadow.raised },
  skel: { justifyContent: 'flex-end' },
  skelBlock: { backgroundColor: colors.surfaceMuted, borderRadius: 8 },
  skelArt: { alignSelf: 'center', marginTop: space.sm, borderRadius: 16 },
});
