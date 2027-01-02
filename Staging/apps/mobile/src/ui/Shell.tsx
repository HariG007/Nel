import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space, type SemanticColor } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

/**
 * The app shell: one top bar for every screen (round buttons, the page title, round actions) and grouped lists
 * (rounded groups whose rows sit 3 px apart).
 */

/** Round buttons in the top bar. */
export const ROUND_BUTTON = 48;
/** Height of the top bar below the status bar: a round button with 8 px above and below. */
export const HEADER_BAR = ROUND_BUTTON + 2 * space.xs;
/**
 * Air between the top bar and the page panel under it (founder, 27 Dec 2026: a little more), on every screen with the
 * shell: Screen's panel and Explore's (Watch) header both use it.
 */
export const PANEL_GAP = space.xs;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** A 48 px circle with one icon: menu, back, more, close. Press feedback is a small scale and a darker fill. */
export function RoundButton({ icon, label, onPress, disabled, dot, badge, testID, muted = false }: {
  /** On a white card: a soft beige circle instead of a white one. */
  muted?: boolean;
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** A small green dot at the top right (something new inside). */
  dot?: boolean;
  /** A count at the top right (follow requests waiting); 0 shows nothing, over 9 shows 9+. */
  badge?: number;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={4}
      style={({ pressed }) => [styles.round, muted && styles.roundMuted, pressed && styles.roundPressed, disabled && styles.roundDisabled]}
    >
      <Icon name={icon} size={24} tone={disabled ? 'textFaint' : 'text'} />
      {badge ? (
        <View style={styles.badge} testID="round-badge">
          <Txt variant="caption" tone="textOnAccent" fixed style={styles.badgeText}>{badge > 9 ? '9+' : String(badge)}</Txt>
        </View>
      ) : dot ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

/** A text button in a top bar, the height of a round button: an icon and a word ("Care"). Same press feedback. */
export function BarPill({ icon, label, onPress, testID }: { icon: IconName; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.pill, pressed && styles.roundPressed]}
    >
      <Icon name={icon} size={20} tone="accentText" />
      <Txt variant="bodyStrong" fixed numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

/** The small title in the bar fades in when it appears; Lite mode and Reduce Motion show it at once. */
function SmallTitle({ text, heading, onDark = false }: { text: string; heading: boolean; onDark?: boolean }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: 160, easing: EASE_OUT, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [still, v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  return (
    <Animated.View testID="bar-title" style={{ opacity: v, transform: [{ translateY }] }}>
      <Txt variant="h3" numberOfLines={1} tone={onDark ? 'textOnPrimary' : 'text'} accessibilityRole={heading ? 'header' : undefined}>{text}</Txt>
    </Animated.View>
  );
}

/**
 * The row inside a top bar: a round button on the left, the title next to it, round actions on the right.
 * `showTitle` is false only on Watch while its large title line is in view.
 */
export function BarRow({ leading, title, titleNode, showTitle, titleIsHeading = false, actions, onDark = false }: {
  leading?: ReactNode;
  title?: string;
  /** A richer title in place of the words (a chat: who, their plant and day); the words stay the bar's name. */
  titleNode?: ReactNode;
  showTitle: boolean;
  /** True when the bar's title is the page's heading (everywhere except Watch, whose large title is). */
  titleIsHeading?: boolean;
  actions?: ReactNode;
  /** The title in light text, over a dark sky (My Garden at night or in a storm). */
  onDark?: boolean;
}) {
  return (
    <View style={styles.row}>
      {leading}
      <View style={[styles.titleBox, !leading && styles.titleNoLead]}>
        {titleNode ?? (showTitle && title ? <SmallTitle key={title} text={title} heading={titleIsHeading} onDark={onDark} /> : null)}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

/**
 * A complete top bar on the shell colour, used by the stack header (back button) and the tab screens (menu
 * button). The page title lives here from the start (no large title that collapses into it; only Watch keeps
 * one, in its own header). Content scrolls inside the page panel below (Screen), never under the bar.
 */
export function TopBar({ testID, leading, title, titleNode, actions, clear = false, onDark = false }: {  /** Test id of the bar: `${testID}-solid`. */
  testID: string;
  leading?: ReactNode;
  title?: string;
  titleNode?: ReactNode;
  actions?: ReactNode;
  /** No colour of its own: a sky behind it shows through (My Garden). */
  clear?: boolean;
  /** Light title text over a dark sky. */
  onDark?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={`${testID}-solid`}
      style={[clear ? null : styles.solid, { height: insets.top + HEADER_BAR, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}
    >
      <BarRow leading={leading} title={title} titleNode={titleNode} showTitle titleIsHeading actions={actions} onDark={onDark} />
    </View>
  );
}

/** A page's own heading inside its content (a harvest, a choice to confirm), under the bar's title. */
export function LargeTitle({ text, subtitle, right }: { text: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.large}>
      <View style={styles.flex}>
        <Txt variant="h1" accessibilityRole="header">{text}</Txt>
        {subtitle ? <Txt tone="textMuted">{subtitle}</Txt> : null}
      </View>
      {right}
    </View>
  );
}

/**
 * The page panel's rounded top drawn as two concave corner pieces in the shell colour, for a panel top that is
 * itself see-through (Watch's glass tabs): the corners stay shell-coloured while the middle shows what scrolls
 * under it. Also draws the panel's white hairline along the curve. Sits behind the panel top's content.
 */
export function PanelCorners({ radius: r = radius.panel }: { radius?: number }) {
  const ring = { width: 4 * r, height: 4 * r, borderRadius: 2 * r, borderWidth: r, borderColor: colors.shell };
  return (
    <>
      <View pointerEvents="none" style={[styles.corner, { width: r, height: r, left: 0 }]}>
        <View style={[styles.ringAbs, ring, { left: -r, top: -r }]} />
      </View>
      <View pointerEvents="none" style={[styles.corner, { width: r, height: r, right: 0 }]}>
        <View style={[styles.ringAbs, ring, { right: -r, top: -r }]} />
      </View>
      <View pointerEvents="none" style={[styles.panelEdge, { height: r + 1, borderTopLeftRadius: r, borderTopRightRadius: r }]} />
    </>
  );
}

/** Rows inside a white sheet sit on the page colour, so the group still reads as a group. */
const OnSurfaceCtx = createContext(false);
export function OnSurfaceProvider({ children }: { children: ReactNode }) {
  return <OnSurfaceCtx.Provider value>{children}</OnSurfaceCtx.Provider>;
}
export function useOnSurface(): boolean {
  return useContext(OnSurfaceCtx);
}

/**
 * Grouped list: rows 3 px apart, the group's outer corners round, the inner corners nearly square. Each child is
 * one row; falsy children are skipped.
 */
export function ListGroup({ children, label }: { children: ReactNode; label?: string }) {
  const onSurface = useOnSurface();
  // toArray drops null, undefined and booleans, so conditional rows simply disappear.
  const rows = Children.toArray(children);
  const last = rows.length - 1;
  return (
    <View style={styles.group} accessibilityLabel={label}>
      {rows.map((c, i) => (
        <View
          key={isValidElement(c) && c.key != null ? c.key : i}
          style={[styles.cell, onSurface && styles.cellOnSurface, i === 0 && styles.first, i === last && styles.last]}
        >
          {c}
        </View>
      ))}
    </View>
  );
}

/** A small heading above a group ("Staging"). */
export function GroupLabel({ text }: { text: string }) {
  return <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header" style={styles.groupLabel}>{text}</Txt>;
}

/**
 * One row of a ListGroup: icon, label, an optional muted line, then a value, a custom trailing part, or a
 * chevron when it opens something. A disabled row stays readable.
 */
export function GroupRow({ icon, iconTone, label, sub, value, extra, trailing, onPress, disabled, tone = 'default', accessibilityLabel, testID, thumb, fixed }: {
  testID?: string;
  /** A square picture in place of the round icon: the photo when it loads (not in Lite mode), else the icon on a soft tile. */
  thumb?: { icon: IconName; uri?: string | null };
  /** Every row the same height (a product list): label and line keep to one line each and end in an ellipsis. */
  fixed?: boolean;
  /** The icon's own colour (a gold, silver or bronze medal), instead of the text colour. */
  iconTone?: SemanticColor;
  /** A small visual value (a number, a pill, a sticker stack), before the chevron. */
  extra?: ReactNode;
  icon?: IconName;
  label: string;
  sub?: string;
  value?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
  accessibilityLabel?: string;
}) {
  const onSurface = useOnSurface();
  const fg = disabled ? 'textMuted' : tone === 'danger' ? 'danger' : 'text';
  const large = usePrefs((st) => st.largeText);
  const lines = fixed ? 1 : undefined;
  const body = (
    <>
      {thumb ? <RowThumb icon={thumb.icon} uri={thumb.uri ?? null} onSurface={onSurface} /> : icon ? (
        <View style={[styles.rowIcon, onSurface && styles.rowIconOnSurface]}>
          <Icon name={icon} size={20} tone={disabled ? 'textFaint' : tone === 'danger' ? 'danger' : iconTone ?? 'text'} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Txt variant="bodyStrong" tone={fg} numberOfLines={lines}>{label}</Txt>
        {sub ? <Txt variant="small" tone="textMuted" numberOfLines={lines}>{sub}</Txt> : null}
      </View>
      {value ? <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.value}>{value}</Txt> : null}
      {extra}
      {trailing}
      {onPress && !disabled && !trailing ? <Icon name="chevron-forward" size={20} tone="textFaint" /> : null}
    </>
  );
  if (!onPress) {
    return <View style={[styles.groupRow, fixed && (large ? styles.fixedLarge : styles.fixed)]} testID={testID} accessible accessibilityLabel={accessibilityLabel ?? (sub ? `${label}. ${sub}` : label)}>{body}</View>;
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (sub ? `${label}. ${sub}` : label)}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.groupRow, fixed && (large ? styles.fixedLarge : styles.fixed), pressed && (onSurface ? styles.rowPressedOnSurface : styles.rowPressed)]}
    >
      {body}
    </Pressable>
  );
}

/** A row's square picture: the photo once it has loaded, the icon on a soft tile before that, on a failure and in Lite mode. */
function RowThumb({ icon, uri, onSurface }: { icon: IconName; uri: string | null; onSurface: boolean }) {
  const lite = usePrefs((st) => st.lite);
  const [failed, setFailed] = useState(false);
  const show = !!uri && !lite && !failed;
  return (
    <View style={[styles.thumb, onSurface && styles.rowIconOnSurface]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon name={icon} size={24} tone="textMuted" />
      {show ? <Image source={{ uri: uri! }} style={styles.thumbImg} resizeMode="cover" onError={() => setFailed(true)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  solid: { backgroundColor: colors.shell },
  row: { height: HEADER_BAR, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: space.xxs },
  titleBox: { flex: 1, minWidth: 0, paddingHorizontal: space.xs },
  titleNoLead: { paddingLeft: space.xxs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  round: { width: ROUND_BUTTON, height: ROUND_BUTTON, borderRadius: ROUND_BUTTON / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  roundMuted: { backgroundColor: colors.surfaceMuted },
  pill: {
    height: ROUND_BUTTON, paddingLeft: 14, paddingRight: 18, borderRadius: ROUND_BUTTON / 2, backgroundColor: colors.surface,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  roundPressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.96 }] },
  roundDisabled: { opacity: 0.6 },
  badge: {
    position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.shell,
  },
  badgeText: { fontSize: 10, lineHeight: 12 },
  dot: { position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.surface },
  corner: { position: 'absolute', top: 0, overflow: 'hidden' },
  ringAbs: { position: 'absolute' },
  panelEdge: {
    position: 'absolute', top: 0, left: 0, right: 0, borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.panelEdge,
  },
  large: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  group: { gap: space.hair },
  cell: { backgroundColor: colors.surface, borderRadius: radius.xs, borderCurve: 'continuous', overflow: 'hidden' },
  cellOnSurface: { backgroundColor: colors.bg },
  first: { borderTopLeftRadius: radius.group, borderTopRightRadius: radius.group },
  last: { borderBottomLeftRadius: radius.group, borderBottomRightRadius: radius.group },
  groupLabel: { paddingHorizontal: space.xxs, marginTop: space.xs },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingHorizontal: space.md, paddingVertical: space.sm },
  rowPressed: { backgroundColor: colors.surfaceMuted },
  rowPressedOnSurface: { backgroundColor: colors.border },
  thumb: { width: 52, height: 52, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.surface },
  fixed: { height: 76, minHeight: 76, paddingVertical: 0 },
  fixedLarge: { height: 96, minHeight: 96, paddingVertical: 0 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  rowIconOnSurface: { backgroundColor: colors.surface },
  value: { maxWidth: '40%', textAlign: 'right' },
});
