import { memo } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { collageRows, color as colors, radius, space } from '@nel/shared';
import { Txt } from './Text';
import { Icon } from './Icon';

/*
 * The streak journal's pieces (founder, 29 Dec 2026): a grid of the grower's own daily snaps, kept on the phone,
 * and the collage card a post is made of. Square cells with rounded corners; a missing file shows the leaf.
 */

export interface JournalCell {
  key: string;
  source: ImageSourcePropType | null;
  /** The small pill on the photo ("Day 12"). */
  badge: string;
  label: string;
  /** A faint mark for a snap still waiting or turned down. */
  muted?: boolean;
  selected?: boolean;
  onPress?: () => void;
  testID?: string;
}

/** Three across, every cell square; the last row keeps its cells the same size. */
export const JournalGrid = memo(function JournalGrid({ cells, columns = 3 }: { cells: readonly JournalCell[]; columns?: number }) {
  const rows: JournalCell[][] = [];
  for (let i = 0; i < cells.length; i += columns) rows.push(cells.slice(i, i + columns));
  return (
    <View style={styles.grid}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((c) => <Cell key={c.key} c={c} />)}
          {Array.from({ length: columns - row.length }, (_, i) => <View key={`pad${i}`} style={styles.cellBox} />)}
        </View>
      ))}
    </View>
  );
});

function Cell({ c }: { c: JournalCell }) {
  const body = (
    <View style={[styles.cell, c.selected && styles.cellSelected]}>
      {c.source ? <Image source={c.source} style={styles.fill} resizeMode="cover" /> : <View style={[styles.fill, styles.center]}><Icon name="leaf-outline" size={22} tone="textFaint" /></View>}
      {c.muted ? <View style={[styles.fill, styles.mutedVeil]} /> : null}
      <View style={styles.badge}><Txt variant="caption" numberOfLines={1} fixed>{c.badge}</Txt></View>
      {c.selected ? <View style={styles.tick}><Icon name="checkmark" size={14} tone="textOnAccent" /></View> : null}
    </View>
  );
  if (!c.onPress) return <View style={styles.cellBox} accessible accessibilityRole="image" accessibilityLabel={c.label} testID={c.testID}>{body}</View>;
  return (
    <Pressable
      onPress={c.onPress}
      accessibilityRole="button"
      accessibilityLabel={c.label}
      accessibilityState={c.selected === undefined ? undefined : { selected: c.selected }}
      testID={c.testID}
      style={({ pressed }) => [styles.cellBox, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

/**
 * A post's collage: 1 to 7 photos in fixed rows that fill a square card, oldest first. A slot with no photo
 * shows the plant's own art (sample posts, a photo that has not loaded).
 */
export const CollageCard = memo(function CollageCard({ sources, fallback, label, onSlot, testID }: {
  sources: readonly (ImageSourcePropType | null)[];
  fallback: ImageSourcePropType;
  label: string;
  /** Tap a slot to swap its photo (the share screen). */
  onSlot?: (slot: number) => void;
  testID?: string;
}) {
  const list = sources.length ? sources : [null];
  const layout = collageRows(list.length);
  let at = 0;
  return (
    <View style={styles.collage} accessible={!onSlot} accessibilityRole={onSlot ? undefined : 'image'} accessibilityLabel={onSlot ? undefined : label} testID={testID}>
      {layout.map((cols, r) => {
        const start = at;
        at += cols;
        return (
          <View key={r} style={styles.collageRow}>
            {list.slice(start, start + cols).map((src, i) => {
              const slot = start + i;
              const img = <Image source={src ?? fallback} style={styles.fill} resizeMode="cover" />;
              return onSlot ? (
                <Pressable key={slot} onPress={() => onSlot(slot)} accessibilityRole="button" accessibilityLabel={`${label} ${slot + 1}`} testID={`collage-slot-${slot}`} style={({ pressed }) => [styles.collageCell, pressed && styles.pressed]}>
                  {img}
                  <View style={styles.swap}><Icon name="swap-horizontal" size={14} tone="text" /></View>
                </Pressable>
              ) : <View key={slot} style={styles.collageCell}>{img}</View>;
            })}
          </View>
        );
      })}
    </View>
  );
});

const GAP = 6;
const styles = StyleSheet.create({
  grid: { gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  cellBox: { flex: 1, aspectRatio: 1 },
  cell: { flex: 1, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  cellSelected: { borderWidth: 3, borderColor: colors.accent },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  mutedVeil: { backgroundColor: colors.bg, opacity: 0.5 },
  badge: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.surface },
  tick: { position: 'absolute', right: 6, top: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
  collage: { aspectRatio: 1, gap: 3, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  collageRow: { flex: 1, flexDirection: 'row', gap: 3 },
  collageCell: { flex: 1, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  swap: { position: 'absolute', right: 6, top: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
