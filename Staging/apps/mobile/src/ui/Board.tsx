import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type RankMove } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { Avatar } from './Home';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** Board rows, the pinned me-bar and the podium stage, with smooth corners. */
const ROW: SmoothSpec = { radius: radius.md, fill: colors.surface, stroke: colors.surface, strokeWidth: 1 };
const ROW_ME: SmoothSpec = { radius: radius.md, fill: colors.accentSoft, stroke: colors.accent, strokeWidth: 1 };
const BAR: SmoothSpec = { radius: radius.lg, fill: colors.surface, stroke: colors.border, strokeWidth: 1 };
const STAGE: SmoothSpec = { radius: radius.lg, fill: colors.shell };

/**
 * Leaderboard pieces (S47): ranked rows with movement pills, the break before your place, the pinned "you" bar
 * and the stage card behind the podium. Flat white rows on the page, like the rest of the app; yours is green.
 */

/** ▲3 green, ▼2 amber, New, or a quiet dash when nothing moved. */
export function MovePill({ move, newLabel, label }: { move: RankMove; newLabel: string; label: string }) {
  if (move.kind === 'same') return <View accessibilityLabel={label} style={styles.same}><Txt variant="caption" tone="textFaint" fixed>–</Txt></View>;
  if (move.kind === 'new') return <View accessibilityLabel={label} style={[styles.move, styles.moveNew]}><Txt variant="caption" tone="textMuted" fixed>{newLabel}</Txt></View>;
  const up = move.kind === 'up';
  return (
    <View accessibilityLabel={label} style={[styles.move, up ? styles.moveUp : styles.moveDown]}>
      <Icon name={up ? 'arrow-drop-up' : 'arrow-drop-down'} size={16} tone={up ? 'accentText' : 'warningText'} />
      <Txt variant="caption" tone={up ? 'accentText' : 'warningText'} fixed style={styles.moveText}>{String(move.by)}</Txt>
    </View>
  );
}

/** One ranked row. Rows ease in one after another when a board opens (not in Lite mode). */
export function BoardRowView({ rank, name, sub, score, unit, move, isMe, youLabel, index, playKey, onPress, accessibilityLabel }: {
  rank: number; name: string; sub: string; score: string; unit: string; move: ReactNode; isMe: boolean; youLabel: string;
  index: number; playKey: string; onPress?: () => void; accessibilityLabel: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { v.setValue(1); return; }
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 320, delay: 420 + Math.min(index, 10) * 45, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [playKey, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={accessibilityLabel}
        testID={isMe ? 'board-me' : 'board-row'}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <SmoothFill {...(isMe ? ROW_ME : ROW)} />
        <Txt variant="smallStrong" tone={isMe ? 'accentText' : 'textMuted'} fixed align="center" style={styles.rank}>{String(rank)}</Txt>
        <Avatar name={name} size={40} />
        <View style={styles.who}>
          <View style={styles.nameRow}>
            <Txt variant="bodyStrong" numberOfLines={1} style={styles.shrink}>{name}</Txt>
            {isMe ? <View style={styles.youTag}><Txt variant="caption" tone="textOnAccent" fixed>{youLabel}</Txt></View> : null}
          </View>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
        </View>
        <View style={styles.right}>
          <Txt variant="bodyStrong" fixed>{score}<Txt variant="caption" tone="textMuted" fixed>{` ${unit}`}</Txt></Txt>
          {move}
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Three dots between the top of the board and the rows around you. */
export function BoardBreak({ label }: { label: string }) {
  return (
    <View style={styles.break} accessible accessibilityLabel={label}>
      <View style={styles.dot} /><View style={styles.dot} /><View style={styles.dot} />
    </View>
  );
}

/** Your place, pinned over the bottom of the board, with an optional quiet share button at its end. */
export function MeBar({ rank, title, detail, score, unit, move, onShare, shareLabel, accessibilityLabel, onPress }: {
  rank: string; title: string; detail: string; score: string; unit: string; move?: ReactNode;
  onShare?: () => void; shareLabel?: string; accessibilityLabel: string;
  /** The whole bar becomes a button (before you are on the board: it says what gets you ranked). */
  onPress?: () => void;
}) {
  const main = (
    <>
      <View style={styles.barRank}><Txt variant="bodyStrong" tone="textOnInk" fixed numberOfLines={1}>{rank}</Txt></View>
      <View style={styles.who}>
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{detail}</Txt>
      </View>
      <View style={styles.right}>
        <Txt variant="bodyStrong" fixed>{score}<Txt variant="caption" tone="textMuted" fixed>{` ${unit}`}</Txt></Txt>
        {move}
      </View>
    </>
  );
  return (
    <View style={styles.bar} testID="board-mebar">
      <SmoothFill {...BAR} />
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID="board-mebar-open" style={({ pressed }) => [styles.barMain, pressed && styles.pressed]}>
          {main}
        </Pressable>
      ) : (
        <View style={styles.barMain} accessible accessibilityRole="summary" accessibilityLabel={accessibilityLabel}>{main}</View>
      )}
      {onShare ? (
        <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={shareLabel} hitSlop={6} testID="board-share" style={({ pressed }) => [styles.share, pressed && styles.pressed]}>
          <Icon name="share-outline" size={18} tone="text" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The soft card the podium stands in: a label line on top, then the podium. */
export function Stage({ children }: { children: ReactNode }) {
  return <View style={styles.stage}><SmoothFill {...STAGE} />{children}</View>;
}

/** A row of chips that scrolls sideways, edge to edge inside a padded page. */
export function ChipScroll({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled accessibilityLabel={label} style={styles.bleed} contentContainerStyle={styles.chips}>
      {children}
    </ScrollView>
  );
}

/** A small pill with an icon: "Resets in 15 days". */
export function InfoTag({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.tag}>
      <Icon name={icon} size={14} tone="textMuted" />
      <Txt variant="caption" tone="textMuted" numberOfLines={1}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.92 },
  row: { ...smoothBox(ROW), flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: space.xs, paddingLeft: space.xs, paddingRight: space.md },
  rank: { width: 28 },
  who: { flex: 1, minWidth: 0, gap: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  youTag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.accent },
  right: { alignItems: 'flex-end', gap: 4 },
  move: { flexDirection: 'row', alignItems: 'center', minWidth: 36, height: 20, paddingLeft: 2, paddingRight: 7, borderRadius: radius.pill, justifyContent: 'center' },
  moveText: { marginLeft: -2 },
  moveUp: { backgroundColor: colors.accentSoft },
  moveDown: { backgroundColor: colors.warningSoft },
  moveNew: { backgroundColor: colors.surfaceMuted, paddingLeft: 7, borderWidth: 1, borderColor: colors.border },
  same: { height: 20, minWidth: 36, alignItems: 'center', justifyContent: 'center' },
  break: { flexDirection: 'row', alignSelf: 'center', gap: 6, paddingVertical: space.xs },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  bar: { ...smoothBox(BAR), flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: space.xs, paddingLeft: space.xs, paddingRight: space.sm },
  barMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  share: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  barRank: { minWidth: 44, height: 44, paddingHorizontal: space.xs, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  stage: { ...smoothBox(STAGE), paddingTop: space.md, paddingBottom: space.xs, paddingHorizontal: space.sm, overflow: 'hidden', gap: space.xs },
  bleed: { marginHorizontal: -space.gutter, flexGrow: 0 },
  chips: { paddingHorizontal: space.gutter, gap: space.xs },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.xs, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
