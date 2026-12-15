import { Children, createContext, isValidElement, useContext, useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useChrome } from '../state/chrome';
import { useSystemFlag } from '../lib/a11y';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { GlassLayers, OnGlassProvider, useGlassState } from './GlassChrome';

/**
 * The app shell: one top bar for every screen (round buttons, a small title that appears once the large title
 * has scrolled under the bar), large page titles, and grouped lists (rounded groups whose rows sit 3 px apart).
 */

/** Round buttons in the top bar. */
export const ROUND_BUTTON = 48;
/** Height of the top bar below the status bar: a round button with 8 px above and below. */
export const HEADER_BAR = ROUND_BUTTON + 2 * space.xs;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** A 48 px circle with one icon: menu, back, more, close. Press feedback is a small scale and a darker fill. */
export function RoundButton({ icon, label, onPress, disabled, dot, testID }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** A small green dot at the top right (something new inside). */
  dot?: boolean;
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
      style={({ pressed }) => [styles.round, pressed && styles.roundPressed, disabled && styles.roundDisabled]}
    >
      <Icon name={icon} size={24} tone={disabled ? 'textFaint' : 'text'} />
      {dot ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

/** The small title in the bar fades in when it appears; Lite mode and Reduce Motion show it at once. */
function SmallTitle({ text, heading }: { text: string; heading: boolean }) {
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
      <Txt variant="h3" numberOfLines={1} accessibilityRole={heading ? 'header' : undefined}>{text}</Txt>
    </Animated.View>
  );
}

/**
 * The row inside a top bar: a round button on the left, the small title next to it, round actions on the right.
 * `showTitle` is false while the page's large title is still in view.
 */
export function BarRow({ leading, title, showTitle, titleIsHeading = false, actions }: {
  leading?: ReactNode;
  title?: string;
  showTitle: boolean;
  /** True when the page has no large title, so the small one is the page's heading. */
  titleIsHeading?: boolean;
  actions?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      {leading}
      <View style={[styles.titleBox, !leading && styles.titleNoLead]}>
        {showTitle && title ? <SmallTitle key={title} text={title} heading={titleIsHeading} /> : null}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

/** Whether the bar for this path shows its small title: always without a large title, else once it collapsed. */
export function useSmallTitle(path: string): { show: boolean; hasLarge: boolean } {
  const hasLarge = useChrome((s) => s.titleEdge[path] !== undefined);
  const collapsed = useChrome((s) => s.collapsed[path] ?? false);
  return { show: !hasLarge || collapsed, hasLarge };
}

/**
 * A complete floating top bar: the page colour at the top of the page, glass once content scrolls under it.
 * Used by the stack header (back button) and by the tab screens (menu button).
 */
export function TopBar({ path, testID, leading, title, actions }: {
  path: string;
  /** Prefix for the bar's test id: `${testID}-glass` or `${testID}-solid`. */
  testID: string;
  leading?: ReactNode;
  title?: string;
  actions?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const state = useGlassState(path);
  const small = useSmallTitle(path);
  return (
    <View
      testID={state.glass ? `${testID}-glass` : `${testID}-solid`}
      style={{ height: insets.top + HEADER_BAR, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}
    >
      <GlassLayers path={path} state={state} solid={styles.solid} glassEdge="bottom" />
      <OnGlassProvider value={state.glass}>
        <BarRow leading={leading} title={title} showTitle={small.show} titleIsHeading={!small.hasLarge} actions={actions} />
      </OnGlassProvider>
    </View>
  );
}

/** Lets a large title anywhere inside a Screen find its position in the scrolling content. */
interface TitleScopeValue { path: string; base: RefObject<ComponentRef<typeof View> | null> }
const TitleScopeCtx = createContext<TitleScopeValue | null>(null);

export function TitleScope({ path, base, children }: TitleScopeValue & { children: ReactNode }) {
  return <TitleScopeCtx.Provider value={{ path, base }}>{children}</TitleScopeCtx.Provider>;
}

/**
 * Wraps a page's main heading wherever it sits (first in the page, under a photo, inside a header card) and
 * registers the scroll offset at which most of it has slid under the bar. Outside a Screen it does nothing.
 */
export function TitleAnchor({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const scope = useContext(TitleScopeCtx);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const owner = useRef({}).current;
  const setEdge = useChrome((s) => s.setTitleEdge);
  const dropEdge = useChrome((s) => s.dropTitleEdge);
  const path = scope?.path;
  useEffect(() => () => { if (path) dropEdge(path, owner); }, [path, dropEdge, owner]);
  const measure = () => {
    const node = ref.current;
    const base = scope?.base.current;
    if (!scope || !node || !base) return;
    try {
      node.measureLayout(base, (_x, y, _w, h) => setEdge(scope.path, Math.max(0, Math.round(y + h * 0.6)), owner), () => undefined);
    } catch { /* not laid out yet; the next layout measures again */ }
  };
  return <View ref={ref} onLayout={measure} style={style}>{children}</View>;
}

/** The large page title (Claude-style): collapses into the bar's small title on scroll. */
export function LargeTitle({ text, subtitle, right }: { text: string; subtitle?: string; right?: ReactNode }) {
  return (
    <TitleAnchor style={styles.large}>
      <View style={styles.flex}>
        <Txt variant="h1" accessibilityRole="header">{text}</Txt>
        {subtitle ? <Txt tone="textMuted">{subtitle}</Txt> : null}
      </View>
      {right}
    </TitleAnchor>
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
export function GroupRow({ icon, label, sub, value, trailing, onPress, disabled, tone = 'default', accessibilityLabel }: {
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
  const body = (
    <>
      {icon ? (
        <View style={[styles.rowIcon, onSurface && styles.rowIconOnSurface]}>
          <Icon name={icon} size={20} tone={disabled ? 'textFaint' : tone === 'danger' ? 'danger' : 'text'} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Txt variant="bodyStrong" tone={fg}>{label}</Txt>
        {sub ? <Txt variant="small" tone="textMuted">{sub}</Txt> : null}
      </View>
      {value ? <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.value}>{value}</Txt> : null}
      {trailing}
      {onPress && !disabled && !trailing ? <Icon name="chevron-forward" size={20} tone="textFaint" /> : null}
    </>
  );
  if (!onPress) {
    return <View style={styles.groupRow} accessible accessibilityLabel={accessibilityLabel ?? (sub ? `${label}. ${sub}` : label)}>{body}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (sub ? `${label}. ${sub}` : label)}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.groupRow, pressed && (onSurface ? styles.rowPressedOnSurface : styles.rowPressed)]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  solid: { backgroundColor: colors.bg },
  row: { height: HEADER_BAR, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, gap: space.xxs },
  titleBox: { flex: 1, minWidth: 0, paddingHorizontal: space.xs },
  titleNoLead: { paddingLeft: space.xxs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  round: { width: ROUND_BUTTON, height: ROUND_BUTTON, borderRadius: ROUND_BUTTON / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  roundPressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.96 }] },
  roundDisabled: { opacity: 0.6 },
  dot: { position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.surface },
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
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  rowIconOnSurface: { backgroundColor: colors.surface },
  value: { maxWidth: '40%', textAlign: 'right' },
});
