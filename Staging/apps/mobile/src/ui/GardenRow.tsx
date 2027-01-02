import { memo } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

/**
 * A plant in My Garden, as a compact row (founder's pick "C", 23 Dec 2026): the plant's illustration in a soft
 * tile, its name and one line on where it stands, a thin line for how far through its cycle it is, and one round
 * action on the right (Snap, Harvest, Done, Paused or Open). A short list, so every plant is in view at once.
 *
 * Static (no animation beyond the press), so a garden of many plants scrolls as lightly as text.
 */

export type GardenTone = 'accent' | 'done' | 'quiet' | 'warn';
export interface GardenAction {
  icon: IconName;
  tone: GardenTone;
  /** Spoken with the plant's name; also the reason when there is nothing to press (Done, Paused). */
  label: string;
  onPress?: () => void;
}

const ROW: SmoothSpec = { radius: radius.group, fill: colors.surface };
const ADD: SmoothSpec = { radius: radius.group, stroke: colors.borderStrong, strokeWidth: 1.5, dashed: true };
const TILE: SmoothSpec = { radius: 18, fill: colors.accentSoft };
const TILE_W = 64;
const TILE_H = 72;
const ACTION = 44;
/** Room above the art inside its tile. */
const ART_GAP = 10;

/** A quiet line under a plant row ("White fuzz on roots? Usually normal"): tap to read, × to hide it. */
export interface GardenNote { text: string; onPress: () => void; onClose: () => void; closeLabel: string }

export const GardenRow = memo(function GardenRow({ art, artRatio, title, line, lineTone = 'textMuted', progress, progressLabel, action, onPress, a11yLabel, testID, note }: {
  art: ImageSourcePropType;
  /** Width over height of the art. */
  artRatio: number;
  title: string;
  line: string;
  lineTone?: 'textMuted' | 'accentText' | 'warningText';
  /** How far through its cycle, 0 to 1. */
  progress: number;
  progressLabel: string;
  action: GardenAction;
  onPress: () => void;
  a11yLabel: string;
  testID?: string;
  note?: GardenNote;
}) {
  // A clear gap above the leaves (founder, 24 Dec 2026): the pot still sinks into the tile's foot, the top breathes.
  // Wide art (its own per-plant drawing) is scaled to the tile's width instead.
  const artH = Math.min(TILE_H - ART_GAP + 6, (TILE_W - 2) / artRatio);
  const pct = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` as `${number}%`;
  // Calm actions (founder, 24 Dec 2026): a soft green tint with a green line icon, never a solid fill.
  const ink = action.tone === 'accent' || action.tone === 'done' ? 'accentText' : action.tone === 'warn' ? 'warningText' : 'textMuted';
  const disc = (
    <View style={[styles.action, TONE[action.tone]]}>
      <Icon name={action.icon} size={20} tone={ink} />
    </View>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [styles.row, note ? styles.rowNote : null, pressed && styles.pressed]}
      testID={testID}
    >
      <SmoothFill {...ROW} />
      <View style={styles.main}>
      <View style={styles.tile}>
        <SmoothFill {...TILE} />
        <Image source={art} style={[styles.art, { width: artH * artRatio, height: artH }]} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.text}>
        <Txt variant="h3" numberOfLines={1}>{title}</Txt>
        <Txt variant="small" tone={lineTone} numberOfLines={1}>{line}</Txt>
        <View style={styles.track} accessible accessibilityRole="progressbar" accessibilityLabel={progressLabel} accessibilityValue={{ now: Math.round(progress * 100), min: 0, max: 100 }}>
          <View style={[styles.fill, { width: pct }, action.tone === 'quiet' && action.icon === 'airplane' ? styles.fillPaused : null]} />
        </View>
      </View>
      {action.onPress ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${action.label}: ${title}`}
          hitSlop={8}
          style={({ pressed }) => [pressed && styles.actionPressed]}
          testID={testID ? `${testID}-action` : undefined}
        >
          {disc}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={action.label}>{disc}</View>
      )}
      </View>
      {note ? (
        <View style={styles.note}>
          <Pressable onPress={note.onPress} accessibilityRole="button" accessibilityLabel={note.text} hitSlop={4} testID={testID ? `${testID}-note` : undefined} style={({ pressed }) => [styles.noteMain, pressed && styles.notePressed]}>
            <Icon name="help-outline" size={16} tone="accentText" />
            <Txt variant="small" numberOfLines={1} style={styles.noteText}>{note.text}</Txt>
          </Pressable>
          <Pressable onPress={note.onClose} accessibilityRole="button" accessibilityLabel={note.closeLabel} hitSlop={10} testID={testID ? `${testID}-note-close` : undefined} style={({ pressed }) => [styles.noteClose, pressed && styles.notePressed]}>
            <Icon name="close" size={16} tone="textMuted" />
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
});

/** The last row: start another plant. Same height as a plant row, dashed. */
export function GardenAddRow({ label, sub, onPress }: { label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${sub}`}
      style={({ pressed }) => [styles.row, styles.add, pressed && styles.pressed]}
      testID="garden-add"
    >
      <SmoothFill {...ADD} />
      <View style={[styles.tile, styles.addTile]}><Icon name="add" size={26} tone="text" /></View>
      <View style={styles.text}>
        <Txt variant="h3" numberOfLines={1}>{label}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
      </View>
    </Pressable>
  );
}

/** A plant row's shape while the garden loads. */
export function GardenRowSkeleton() {
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no">
      <SmoothFill {...ROW} />
      <View style={[styles.tile, styles.skel]} />
      <View style={styles.text}>
        <View style={[styles.skelBlock, { width: '60%', height: 16 }]} />
        <View style={[styles.skelBlock, { width: '42%', height: 12, marginTop: 6 }]} />
        <View style={[styles.skelBlock, { width: '100%', height: 4, marginTop: 10 }]} />
      </View>
      <View style={[styles.action, styles.skel]} />
    </View>
  );
}

const TONE = StyleSheet.create({
  accent: { backgroundColor: colors.accentSoft },
  done: { backgroundColor: colors.surfaceMuted },
  quiet: { backgroundColor: colors.surfaceMuted },
  warn: { backgroundColor: colors.warningSoft },
});

const styles = StyleSheet.create({
  row: {
    ...smoothBox(ROW), flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TILE_H + 20,
    paddingVertical: 10, paddingLeft: 10, paddingRight: 12, ...shadow.card,
  },
  pressed: { transform: [{ scale: 0.985 }] },
  // With a note the row stacks: the plant line on top, the note under it, inside the same card.
  rowNote: { flexDirection: 'column', alignItems: 'stretch', gap: space.xs, paddingBottom: space.xs },
  main: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch', flexGrow: 1 },
  note: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, minHeight: 36, paddingLeft: space.sm },
  noteMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  noteText: { flex: 1, minWidth: 0 },
  noteClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  notePressed: { opacity: 0.7 },
  add: { ...smoothBox(ADD), ...shadow.none },
  tile: { width: TILE_W, height: TILE_H, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 18 },
  addTile: { backgroundColor: colors.surfaceMuted, justifyContent: 'center' },
  art: { marginBottom: -6 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden', marginTop: 8 },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
  fillPaused: { backgroundColor: colors.borderStrong },
  action: { width: ACTION, height: ACTION, borderRadius: ACTION / 2, alignItems: 'center', justifyContent: 'center' },
  actionPressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  skel: { backgroundColor: colors.surfaceMuted },
  skelBlock: { backgroundColor: colors.surfaceMuted, borderRadius: 6 },
});
