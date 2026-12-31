import { memo, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { color as colors, radius, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';

/**
 * A plant to start, or one still locked (Grow next; founder's picks 12 and L2, 30 Dec 2026). A white card with the
 * plant's own art on an inset tile, washed in its pot's colour; under it the name, one line, and one action.
 * - Open: a round light-green Start button with a green plus (founder, 31 Dec 2026).
 * - Locked: the art softened on a quiet tile, a ring in the corner that fills with progress with the lock inside,
 *   "180 XP to go, or", and one dark button with the credits price (it opens the confirm, never a second sheet).
 * Art only, no photos, so it is the same in Lite mode. The name keeps one line; the line under it may take two in
 * Large text, Tamil and Kannada.
 */

const INSET = 8;
const ACTION = 42;
const TILE_RATIO = 0.86;
const RING = 44;
const RING_R = 18;
const RING_W = 4;
const RING_C = 2 * Math.PI * RING_R;

interface Base {
  width: number;
  /** The plant's art (open) or its softened cut (locked). */
  art: ImageSourcePropType;
  artRatio: number;
  /** The tile's colour (photos.ts plantTile). */
  tile: string;
  title: string;
  sub: string;
  /** A small chip over the tile's top left ("Easy"). */
  chip?: { label: string; icon?: IconName };
  onPress: () => void;
  a11yLabel: string;
  testID?: string;
}

/** Tile height for a card width (also the skeleton's). */
function tileH(width: number): number {
  return Math.round((width - INSET * 2) * TILE_RATIO);
}

function Tile({ width, art, artRatio, tile, chip, corner, soft }: Pick<Base, 'width' | 'art' | 'artRatio' | 'tile' | 'chip'> & { corner?: ReactNode; soft?: boolean }) {
  const h = tileH(width);
  const artH = Math.round(h * (soft ? 0.7 : 0.8));
  const artW = Math.min(artH * artRatio, width - INSET * 2 - space.md * 2);
  return (
    <View style={[styles.tile, { height: h, backgroundColor: tile }]}>
      <Image source={art} style={[styles.art, { height: artH, width: artW, bottom: Math.round(h * 0.07) }, soft && styles.soft]} resizeMode="contain" accessibilityIgnoresInvertColors />
      {chip ? (
        <View style={styles.chip}>
          {chip.icon ? <Icon name={chip.icon} size={13} tone="text" /> : null}
          <Txt variant="smallStrong" fixed numberOfLines={1}>{chip.label}</Txt>
        </View>
      ) : null}
      {corner ? <View style={styles.corner}>{corner}</View> : null}
    </View>
  );
}

/** A plant that can be started now: its art, name, one line and one round Start button. */
export const PlantPhotoCard = memo(function PlantPhotoCard(props: Base & { action: { icon: IconName; label: string; onPress: () => void } }) {
  const { width, title, sub, action, onPress, a11yLabel, testID } = props;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11yLabel} style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]} testID={testID}>
      <Tile {...props} />
      <View style={styles.row}>
        <View style={styles.text}>
          <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
        </View>
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${action.label}: ${title}`}
          hitSlop={8}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
        >
          <Icon name={action.icon} size={22} tone="accentText" />
        </Pressable>
      </View>
    </Pressable>
  );
});

/** How far along the free way in is, as a ring with the lock inside. */
function LockRing({ progress, label }: { progress: number; label: string }) {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const mid = RING / 2;
  return (
    <View style={styles.ring} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }} testID="locked-ring">
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={mid} cy={mid} r={RING_R} stroke={colors.border} strokeWidth={RING_W} fill={colors.surface} />
        {p > 0 ? (
          <Circle cx={mid} cy={mid} r={RING_R} stroke={colors.accent} strokeWidth={RING_W} fill="none" strokeLinecap="round"
            strokeDasharray={`${Math.max(0.001, RING_C * p)} ${RING_C}`} transform={`rotate(-90 ${mid} ${mid})`} />
        ) : null}
      </Svg>
      <Icon name="lock-closed" size={16} tone="text" />
    </View>
  );
}

/**
 * A locked plant: everything the old sheet said, on the card. The ring shows how far the free way in has come (its
 * spoken label says it in words); the line says what is left; one button offers the early unlock with credits.
 */
export const LockedPhotoCard = memo(function LockedPhotoCard(props: Base & {
  progress: number;
  progressLabel: string;
  primary: { label: string; onPress: () => void; testID?: string };
}) {
  const { width, title, sub, progress, progressLabel, primary, onPress, a11yLabel, testID } = props;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11yLabel} style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]} testID={testID}>
      <Tile {...props} soft corner={<LockRing progress={progress} label={progressLabel} />} />
      <View style={styles.locked}>
        <View>
          <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{sub}</Txt>
        </View>
        <Pressable
          onPress={primary.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${primary.label}: ${title}`}
          style={({ pressed }) => [styles.btn, pressed && styles.actionPressed]}
          testID={primary.testID}
        >
          <Txt variant="smallStrong" fixed tone="textOnPrimary" numberOfLines={1}>{primary.label}</Txt>
        </Pressable>
      </View>
    </Pressable>
  );
});

/**
 * Plant slots as a quiet meter (founder's pick S4, 30 Dec 2026), in place of the old banner: "Plant slots" and
 * "2 of 2", one segment per slot (filled when in use) and one more, hatched, for the next slot to open; under it one
 * line on how the next slot opens, or how to free one. Not tappable: it informs, it does not send you anywhere.
 */
export function SlotMeter({ used, total, upcoming, label, count, line }: {
  used: number; total: number; upcoming: boolean; label: string; count: string; line: string;
}) {
  const t = Math.max(1, Math.min(12, Math.floor(Number.isFinite(total) ? total : 1)));
  const u = Math.max(0, Math.min(t, Math.floor(Number.isFinite(used) ? used : 0)));
  const segs = Array.from({ length: t + (upcoming ? 1 : 0) }, (_, i) => (i < u ? 'used' : i < t ? 'free' : 'next'));
  return (
    <View style={styles.meter} accessible accessibilityLabel={`${label}: ${count}. ${line}`} testID="slot-meter">
      <View style={styles.meterHead}>
        <Txt variant="smallStrong">{label}</Txt>
        <Txt variant="smallStrong" fixed>{count}</Txt>
      </View>
      <View style={styles.segs}>
        {segs.map((s, i) => <View key={i} style={[styles.seg, s === 'used' ? styles.segUsed : s === 'free' ? styles.segFree : styles.segNext]} />)}
      </View>
      {line ? <Txt variant="small" tone="textMuted">{line}</Txt> : null}
    </View>
  );
}

/**
 * The slots as a quiet pill for a page header (Grow next, founder 31 Dec 2026): one short bar per slot (green in use,
 * outlined free, grey the next one coming) and "2/2". A tap says what opens the next slot; a screen reader hears all
 * of it at once. Same rules as SlotMeter: counts are clamped, so bad numbers never draw a broken pill.
 */
export function SlotPill({ used, total, upcoming, label, count, short, line, onPress }: {
  /** count: "2 of 2" (spoken); short: "2/2" (shown). */
  used: number; total: number; upcoming: boolean; label: string; count: string; short: string; line: string; onPress?: () => void;
}) {
  const t = Math.max(1, Math.min(12, Math.floor(Number.isFinite(total) ? total : 1)));
  const u = Math.max(0, Math.min(t, Math.floor(Number.isFinite(used) ? used : 0)));
  const segs = Array.from({ length: t + (upcoming ? 1 : 0) }, (_, i) => (i < u ? 'used' : i < t ? 'free' : 'next'));
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={[`${label}: ${count}.`, line].filter(Boolean).join(' ')}
      hitSlop={6}
      style={({ pressed }) => [styles.pill, pressed && styles.actionPressed]}
      testID="slot-meter"
    >
      <View style={styles.pillSegs}>
        {segs.map((s, i) => <View key={i} style={[styles.pillSeg, s === 'used' ? styles.segUsed : s === 'free' ? styles.segFree : styles.segNext]} />)}
      </View>
      <Txt variant="smallStrong" fixed numberOfLines={1}>{short}</Txt>
    </Pressable>
  );
}

/** A card's shape while the list loads. */
export function PlantPhotoCardSkeleton({ width }: { width: number }) {
  return (
    <View style={[styles.card, { width }]} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[styles.tile, styles.skel, { height: tileH(width) }]} />
      <View style={styles.row}><View style={styles.skelLine} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface, padding: INSET },
  pressed: { transform: [{ scale: 0.98 }] },
  tile: { borderRadius: radius.lg - INSET, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center' },
  art: { position: 'absolute' },
  soft: { opacity: 0.9 },
  chip: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, maxWidth: '80%', backgroundColor: colors.frost },
  corner: { position: 'absolute', top: 10, right: 10 },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.sm + 2, paddingBottom: space.xs, paddingHorizontal: space.sm },
  text: { flex: 1, minWidth: 0 },
  action: { width: ACTION, height: ACTION, borderRadius: ACTION / 2, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  actionPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  locked: { gap: space.sm, paddingTop: space.sm + 2, paddingBottom: space.xs, paddingHorizontal: space.sm },
  btn: { minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md, backgroundColor: colors.primary },
  meter: { gap: space.xs },
  meterHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  segs: { flexDirection: 'row', gap: 6, marginTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 44, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.surface },
  pillSegs: { flexDirection: 'row', gap: 3 },
  pillSeg: { width: 10, height: 5, borderRadius: 2.5 },
  seg: { flex: 1, height: 6, borderRadius: 3 },
  segUsed: { backgroundColor: colors.accent },
  segFree: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accent },
  segNext: { backgroundColor: colors.border },
  skel: { backgroundColor: colors.surfaceMuted },
  skelLine: { height: 14, width: '55%', borderRadius: 7, backgroundColor: colors.surfaceMuted, marginVertical: 14 },
});
