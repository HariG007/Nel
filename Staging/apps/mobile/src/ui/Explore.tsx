import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Animated, Easing, Image, Pressable, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions,
  type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BAR_SCROLL, BAR_START, barReset, barScroll, barTimerFired, color as colors, radius, shadow, space, type BarCmd, type BarScrollState } from '@nel/shared';
import { useFocusEffect, usePathname } from 'expo-router';
import { usePrefs } from '../state/prefs';
import { useChrome } from '../state/chrome';
import { useSystemFlag } from '../lib/a11y';
import { tapFeedback } from '../lib/haptics';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { OfflineBanner } from './States';
import { GlassTarget } from './Glass';
import { GlassLayers, OnGlassProvider, useGlassState } from './GlassChrome';
import { BarRow, PANEL_GAP, PanelCorners } from './Shell';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** Explore's info and action cards and the add card, with smooth corners (media cards keep their photo's clip). */
const CARD: SmoothSpec = { radius: radius.md, fill: colors.surface };
const ADD: SmoothSpec = { radius: radius.md, stroke: colors.borderStrong, strokeWidth: 1.5, dashed: true };

/*
 * Explore pattern: a fixed header (search and category tabs with a sliding underline) above pages that
 * swipe sideways. Each page stacks section headers, photo carousels, info pills and action cards.
 * Layout and motion follow the founder's screen recording; icons, colours and words are Nel's own.
 */

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };
const CAROUSEL_GAP = 14;
const UNDERLINE_BASE = 100; // the underline is drawn 100 wide and scaled, so its motion stays on the native thread

/** A category tab. Without icons it renders as a compact text tab (Watch); with icons, icon over label (Home). */
export interface Category { key: string; label: string; icon?: IconName; iconOn?: IconName; badge?: string }

/** Card width for carousels: about 72 % of the screen so the next card peeks in. */
export function useCardWidth(): number {
  const { width } = useWindowDimensions();
  return Math.min(Math.round(width * 0.72), 320);
}

/**
 * Category tabs: icon over label, a small badge, and a 2 px underline that follows the pager while it is
 * being swiped (it is driven by the pager's scroll position, not by state).
 */
export function CategoryTabs({ items, active, onSelect, scrollX, pageWidth }: {
  items: Category[];
  active: number;
  onSelect: (i: number) => void;
  scrollX: Animated.Value;
  pageWidth: number;
}) {
  const [rowW, setRowW] = useState(0);
  const [labelW, setLabelW] = useState<number[]>(() => items.map(() => 0));
  const n = items.length;
  const colW = n > 0 ? rowW / n : 0;
  const ready = n > 1 && rowW > 0 && pageWidth > 0 && labelW.length === n && labelW.every((w) => w > 0);
  const input = items.map((_, i) => i * pageWidth);
  const translateX = ready
    ? scrollX.interpolate({ inputRange: input, outputRange: items.map((_, i) => colW * i + colW / 2 - UNDERLINE_BASE / 2), extrapolate: 'clamp' })
    : 0;
  const scaleX = ready
    ? scrollX.interpolate({ inputRange: input, outputRange: labelW.map((w) => w / UNDERLINE_BASE), extrapolate: 'clamp' })
    : 1;

  return (
    <View accessibilityRole="tablist" style={styles.cats} onLayout={(e) => setRowW(e.nativeEvent.layout.width)}>
      {items.map((c, i) => {
        const on = i === active;
        return (
          <Pressable
            key={c.key}
            onPress={() => onSelect(i)}
            accessibilityRole="tab"
            accessibilityLabel={c.label}
            accessibilityState={{ selected: on }}
            aria-selected={on}
            hitSlop={{ top: 8, bottom: 8 }}
            style={({ pressed }) => [styles.cat, !c.icon && styles.catText, { opacity: pressed ? 0.6 : 1 }]}
          >
            {c.icon ? (
              <View style={styles.catIcon}>
                <Icon name={on ? c.iconOn ?? c.icon : c.icon} size={26} tone={on ? 'text' : 'textMuted'} />
                {c.badge ? (
                  <View style={styles.catBadge}>
                    <Txt variant="caption" tone="textOnPrimary" fixed numberOfLines={1}>{c.badge}</Txt>
                  </View>
                ) : null}
              </View>
            ) : null}
            <Txt
              variant={on ? 'bodyStrong' : 'body'}
              tone={on ? 'text' : 'textMuted'}
              align="center"
              numberOfLines={c.icon ? 2 : 1}
              onLayout={(e) => {
                const w = Math.round(e.nativeEvent.layout.width);
                setLabelW((prev) => (prev[i] === w ? prev : items.map((_, j) => (j === i ? w : prev[j] ?? 0))));
              }}
            >
              {c.label}
            </Txt>
          </Pressable>
        );
      })}
      <Animated.View
        pointerEvents="none"
        style={[styles.underline, { opacity: ready ? 1 : 0, transform: [{ translateX }, { scaleX }] }]}
      />
    </View>
  );
}

/**
 * Fixed header plus pages that swipe sideways. Tapping a category scrolls to its page; swiping moves the
 * underline with the finger. Lite mode jumps between pages without animation. Every page scrolls on its
 * own, pulls to refresh and shows the offline banner.
 */
export function CategoryPager({ bar, top, sub, items, pages, onRefresh, refreshing = false, show, swipe = true, hideTabBar = false }: {
  /**
   * The app's top bar row (menu button, small title, round actions). The small title shows while the sub line
   * (which then carries the large title) is tucked away.
   */
  bar?: { title: string; leading: ReactNode; actions?: ReactNode };
  top?: ReactNode;
  /**
   * One quiet line under the title (the watcher-streak nudge). Shown at the top of a page; it tucks away while
   * scrolling down, peeks back for 2 seconds when scrolling up, and stays while the page is back at the top.
   */
  sub?: ReactNode;
  items: Category[];
  pages: ReactNode[];
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Ask the pager to open a page from outside ("Discover growers"); a new `id` asks again. */
  show?: { index: number; id: number } | null;
  /**
   * Swipe between pages. Off: pages change only from the tabs, and sideways rows inside a page (chips,
   * carousels) get every horizontal drag.
   */
  swipe?: boolean;
  /**
   * Tuck the bottom tab bar away while the active page scrolls down; it comes back after half a second of
   * scrolling up, at the top and at the end (barScroll in @nel/shared). Never while a screen reader runs.
   */
  hideTabBar?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const lite = usePrefs((s) => s.lite);
  const offline = usePrefs((s) => s.scenario === 'offline');
  const { width: winW } = useWindowDimensions();
  const [w, setW] = useState(winW);
  const wRef = useRef(w);
  wRef.current = w;
  const scrollX = useRef(new Animated.Value(0)).current;
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  const target = useRef<number | null>(null);
  const n = pages.length;
  // The path this pager was opened at: usePathname follows the whole app, and a tab kept mounted must never
  // report its scroll for the page now on screen.
  const livePath = usePathname();
  const path = useRef(livePath).current;
  const report = useChrome((s) => s.report);
  const glassState = useGlassState(path);
  // The header floats over the pages so they can scroll under it; pages start below its measured height
  // (measured with the sub line open, so the content never jumps when the line tucks away).
  const [headerH, setHeaderH] = useState(0);
  const reduceMotion = useSystemFlag('reduceMotion');
  const [subOpen, setSubOpen] = useState(true);
  const subSettledOpen = useRef(true);
  const subAnim = useRef(new Animated.Value(1)).current;
  const [subH, setSubH] = useState(0);
  const lastY = useRef(0);
  const travel = useRef(0);
  const lastDir = useRef(0);
  const peek = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearPeek = () => {
    if (peek.current) clearTimeout(peek.current);
    peek.current = null;
  };
  useEffect(() => clearPeek, []);
  // The header height measured while the line was moving; applied once the line has settled open.
  const pendingH = useRef(0);
  const subAt = useRef(1);
  // Pages wait for the header's first measure so they never flash under it, but never longer than 0.4 s.
  const [waitedForHeader, setWaitedForHeader] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setWaitedForHeader(true), 400);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const to = subOpen ? 1 : 0;
    if (subAt.current === to) {
      subSettledOpen.current = subOpen;
      return;
    }
    subAt.current = to;
    subSettledOpen.current = false;
    const settle = () => {
      subSettledOpen.current = subOpen;
      if (subOpen && pendingH.current > 0) setHeaderH(pendingH.current);
      pendingH.current = 0;
    };
    if (lite || reduceMotion) {
      subAnim.setValue(to);
      settle();
      return;
    }
    // Height and opacity of one short line inside the floating header: nothing else re-lays out.
    const anim = Animated.timing(subAnim, { toValue: to, duration: SUB_MS, easing: SUB_EASE, useNativeDriver: false });
    anim.start(({ finished }) => { if (finished) settle(); });
    return () => anim.stop();
  }, [subOpen, lite, reduceMotion, subAnim]);
  /** Called on every vertical scroll of the active page; changes state only when the line should flip. */
  const followScroll = (y: number) => {
    if (!sub) return;
    const dy = y - lastY.current;
    lastY.current = y;
    if (y <= SUB_TOP) {
      clearPeek();
      travel.current = 0;
      setSubOpen(true);
      return;
    }
    const dir = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    if (dir === 0) return;
    if (dir !== lastDir.current) {
      lastDir.current = dir;
      travel.current = 0;
    }
    travel.current += Math.abs(dy);
    if (travel.current < SUB_TRAVEL) return;
    if (dir > 0) {
      clearPeek();
      setSubOpen(false);
    } else {
      setSubOpen(true);
      clearPeek();
      peek.current = setTimeout(() => {
        peek.current = null;
        if ((pageY.current[activeRef.current] ?? 0) > SUB_TOP) setSubOpen(false);
      }, SUB_PEEK_MS);
    }
  };
  const pageY = useRef<number[]>([]);

  // The tab bar: one pure step per scroll event (barScroll), one timer for the half-second show; the store
  // changes only when the bar flips, never per frame.
  const setBarHidden = useChrome((s) => s.setBarHidden);
  const screenReader = useSystemFlag('screenReader');
  const barOn = hideTabBar && !screenReader;
  const barSt = useRef<BarScrollState>(BAR_START);
  const barTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runBar = useCallback((cmd: BarCmd) => {
    if (cmd === 'none') return;
    if (barTimer.current) clearTimeout(barTimer.current);
    barTimer.current = null;
    if (cmd === 'arm') {
      barTimer.current = setTimeout(() => {
        barTimer.current = null;
        const r = barTimerFired(barSt.current);
        barSt.current = r.next;
        if (r.cmd === 'show') setBarHidden(path, false);
      }, BAR_SCROLL.showAfterMs);
    } else if (cmd === 'hide') setBarHidden(path, true);
    else if (cmd === 'show') setBarHidden(path, false);
  }, [path, setBarHidden]);
  // A reset always leaves the bar shown and no timer running, whatever state it was in.
  const resetBar = useCallback(() => {
    if (barTimer.current) clearTimeout(barTimer.current);
    barTimer.current = null;
    barSt.current = barReset(barSt.current, pageY.current[activeRef.current] ?? 0).next;
    setBarHidden(path, false);
  }, [path, setBarHidden]);
  // Leaving the screen, a screen reader starting, or the option turning off: the bar comes back at once.
  useFocusEffect(useCallback(() => resetBar, [resetBar]));
  useEffect(() => { if (!barOn) resetBar(); }, [barOn, resetBar]);
  useEffect(() => resetBar, [resetBar]);

  useEffect(() => {
    const y = pageY.current[active] ?? 0;
    report(path, y);
    lastY.current = y;
    travel.current = 0;
    clearPeek();
    setSubOpen(y <= SUB_TOP);
    // Another page: the bar shows again and follows that page from where it is.
    resetBar();
  }, [active, path, report, resetBar]);

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: true,
        // Only updates state when the page actually changes, never per frame.
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const x = e.nativeEvent.contentOffset.x;
          const i = Math.max(0, Math.min(n - 1, Math.round(x / Math.max(1, wRef.current))));
          if (target.current !== null) {
            if (i === target.current) target.current = null;
            return;
          }
          if (i !== activeRef.current) {
            activeRef.current = i;
            setActive(i);
          }
        },
      }),
    [scrollX, n],
  );

  // Keep the same page in view when the width changes (rotation, split screen, web resize).
  useEffect(() => {
    pager.current?.scrollTo({ x: activeRef.current * w, animated: false });
  }, [w]);

  const select = (i: number) => {
    if (i === activeRef.current) return;
    tapFeedback('light', lite);
    activeRef.current = i;
    target.current = i;
    setActive(i);
    pager.current?.scrollTo({ x: i * w, animated: !lite });
    if (lite) target.current = null;
  };

  useEffect(() => {
    if (show && show.index >= 0 && show.index < items.length) select(show.index);
  }, [show?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.page}>
      <GlassTarget path={path} style={styles.flex}>
      <Animated.ScrollView
        ref={pager}
        horizontal
        scrollEnabled={swipe}
        pagingEnabled
        bounces={false}
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={() => { target.current = null; }}
        onLayout={(e) => {
          const lw = Math.round(e.nativeEvent.layout.width);
          if (lw > 0 && lw !== w) setW(lw);
        }}
        style={[styles.flex, headerH === 0 && !waitedForHeader ? styles.hidden : null]}
      >
        {pages.map((p, i) => (
          <ScrollView
            key={items[i]?.key ?? i}
            style={{ width: w }}
            contentContainerStyle={[styles.pageContent, { paddingTop: headerH + PAGE_TOP, paddingLeft: insets.left, paddingRight: insets.right }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y;
              pageY.current[i] = y;
              if (i !== activeRef.current) return;
              report(path, y);
              followScroll(y);
              if (barOn) {
                const { contentSize, layoutMeasurement } = e.nativeEvent;
                const r = barScroll(barSt.current, y, contentSize.height - layoutMeasurement.height);
                barSt.current = r.next;
                runBar(r.cmd);
              }
            }}
            accessibilityElementsHidden={i !== active}
            importantForAccessibility={i === active ? 'auto' : 'no-hide-descendants'}
            refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} colors={[colors.accentText]} progressViewOffset={headerH} /> : undefined}
          >
            {offline ? <Inset><OfflineBanner /></Inset> : null}
            {p}
          </ScrollView>
        ))}
      </Animated.ScrollView>
      </GlassTarget>
      <View
        testID={glassState.glass ? 'pager-header-glass' : 'pager-header-solid'}
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h <= 0) return;
          // The first measure always counts (the line starts open), so the pages are never left hidden;
          // later ones count only with the line settled open, so tucking it away never moves the feed.
          if (headerH === 0 || !sub || subSettledOpen.current) {
            pendingH.current = 0;
            if (h !== headerH) setHeaderH(h);
          } else if (subAt.current === 1) {
            // Opening: the last measure before it settles is the full height.
            pendingH.current = h;
          }
        }}
        style={[styles.header, bar ? null : { paddingTop: insets.top + space.xs, paddingLeft: insets.left, paddingRight: insets.right }]}
      >
        {bar ? null : <GlassLayers path={path} state={glassState} solid={styles.headerSolid} glassEdge="bottom" />}
        {bar ? (
          <View style={[styles.headerShell, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
            <BarRow leading={bar.leading} title={bar.title} showTitle={!sub || !subOpen} actions={bar.actions} />
          </View>
        ) : null}
        <OnGlassProvider value={glassState.glass}>
          {/* With the app bar, the title line and tabs sit on the page panel's rounded top: the page colour at the top
              of the feed, glass once posts scroll under it (it stays put, sticky), with shell-coloured corners. */}
          <View style={bar ? [styles.lip, { paddingLeft: insets.left, paddingRight: insets.right }] : null}>
            {bar ? (
              <>
                <GlassLayers path={path} state={glassState} solid={styles.lipSolid} glassEdge="none" />
                <PanelCorners />
              </>
            ) : null}
            {top ? <View style={styles.headerTop}>{top}</View> : null}
            {sub ? (
              <Animated.View
                testID="pager-sub"
                pointerEvents={subOpen ? 'auto' : 'none'}
                accessibilityElementsHidden={!subOpen}
                importantForAccessibility={subOpen ? 'auto' : 'no-hide-descendants'}
                style={[styles.subWrap, { opacity: subAnim }, subH ? { height: subAnim.interpolate({ inputRange: [0, 1], outputRange: [0, subH] }) } : null]}
              >
                <View style={styles.sub} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h > 0 && h !== subH) setSubH(h); }}>{sub}</View>
              </Animated.View>
            ) : null}
            <CategoryTabs items={items} active={active} onSelect={select} scrollX={scrollX} pageWidth={w} />
            {bar ? <View style={styles.lipLine} /> : null}
          </View>
        </OnGlassProvider>
      </View>
    </View>
  );
}

/** Applies the screen's side padding to blocks that are not edge-to-edge carousels. */
export function Inset({ children, gap = space.sm }: { children: ReactNode; gap?: number }) {
  return <View style={{ paddingHorizontal: space.gutter, gap }}>{children}</View>;
}

/** Big page title with a one-line subtitle. */
export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.pageTitle}>
      <Txt variant="h1" accessibilityRole="header">{title}</Txt>
      {subtitle ? <Txt tone="textMuted">{subtitle}</Txt> : null}
    </View>
  );
}

/** Section title with a chevron that opens the full list. */
/**
 * A section title, optionally opening its page. `badge` is a small quiet count beside the title (such as plant
 * slots, "2/2"); its `label` is what a screen reader hears in its place.
 */
export function SectionHeader({ title, onOpen, badge }: { title: string; onOpen?: () => void; badge?: { text: string; label: string; icon?: IconName } }) {
  return (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : 'header'}
      accessibilityLabel={badge ? `${title}. ${badge.label}` : title}
      hitSlop={6}
      style={({ pressed }) => [styles.sectionHead, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Txt variant="h2" numberOfLines={2} style={styles.headTitle}>{title}</Txt>
      {badge ? (
        <View style={styles.headBadge} testID="section-badge">
          {badge.icon ? <Icon name={badge.icon} size={13} tone="textMuted" /> : null}
          <Txt variant="smallStrong" tone="textMuted" numberOfLines={1}>{badge.text}</Txt>
        </View>
      ) : null}
      <View style={styles.flex} />
      {onOpen ? <Icon name="chevron-forward" size={20} tone="text" /> : null}
    </Pressable>
  );
}

/** Horizontal row of cards that snaps card by card and lets the next card peek in. */
export function Carousel({ children, itemWidth, label }: { children: ReactNode; itemWidth: number; label: string }) {
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      snapToInterval={itemWidth + CAROUSEL_GAP}
      snapToAlignment="start"
      decelerationRate="fast"
      accessibilityLabel={label}
      contentContainerStyle={styles.carousel}
    >
      {children}
    </ScrollView>
  );
}

export type BadgeTone = 'light' | 'accent' | 'dark';

const ART_RATIO = 523 / 900;

export interface MediaCardProps {
  source: ImageSourcePropType;
  width: number;
  title: string;
  /** Up to two muted lines under the title. The second shares its row with `meta`. */
  lines: string[];
  meta?: { icon: IconName; value: string; label: string };
  badge?: { label: string; tone?: BadgeTone; icon?: IconName };
  corner?: { icon: IconName; label: string; onPress: () => void };
  /**
   * A quiet last row. With onPress it is a subtle text button (green, "Snap now") that acts without opening
   * the card; without it, a muted status line ("Done today"). Cards in one carousel should all have one, so
   * they stay the same height.
   */
  footer?: { label: string; icon?: IconName; onPress?: () => void; a11yLabel?: string };
  locked?: boolean;
  /**
   * The plant's illustration: drawn standing on a soft shadow in place of the photo, with `source` (the latest
   * snap, or null) as a small round inset so the grower's own picture still shows.
   */
  art?: { image: ImageSourcePropType; inset: ImageSourcePropType | null; insetLabel?: string };
  onPress: () => void;
}

/** Photo card for carousels: badge top left, round action top right, then title, details and a small stat. */
export function MediaCard({ source, width, title, lines, meta, badge, corner, footer, locked, art, onPress }: MediaCardProps) {
  const lite = usePrefs((s) => s.lite);
  const photoH = Math.round(width * 0.66);
  const label = [title, ...lines, meta ? meta.label : '', badge?.label ?? ''].filter(Boolean).join('. ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.media, { width, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={[styles.mediaPhoto, { height: photoH }]}>
        {art ? (
          <View style={[FILL, styles.artStage]}>
            <View style={styles.artShadow} />
            <Image source={art.image} style={{ height: photoH - 40, width: (photoH - 40) * ART_RATIO }} resizeMode="contain" />
            {art.inset && !lite ? (
              <View style={styles.inset} accessible accessibilityLabel={art.insetLabel}>
                <Image source={art.inset} style={FILL} resizeMode="cover" />
              </View>
            ) : null}
          </View>
        ) : lite ? (
          <View style={[FILL, styles.center]}><Icon name="leaf" size={30} tone="accentText" /></View>
        ) : (
          <Image source={source} style={FILL} resizeMode="cover" />
        )}
        {locked ? <View style={[FILL, styles.lockScrim]} /> : null}
        {badge ? (
          <View style={[styles.badge, BADGE[badge.tone ?? 'light']]}>
            {badge.icon ? <Icon name={badge.icon} size={13} tone={badge.tone === 'dark' ? 'textOnPrimary' : 'text'} /> : null}
            <Txt variant="smallStrong" tone={badge.tone === 'dark' ? 'textOnPrimary' : 'text'} numberOfLines={1}>{badge.label}</Txt>
          </View>
        ) : null}
        {corner ? (
          <Pressable
            onPress={corner.onPress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={corner.label}
            style={({ pressed }) => [styles.corner, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Icon name={corner.icon} size={18} tone="textOnPrimary" />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.mediaBody}>
        {/* Two lines each, so Tamil and Kannada names and steps read whole; cards in a row share the tallest height. */}
        <Txt variant="h3" numberOfLines={2}>{title}</Txt>
        {lines[0] ? <Txt tone="textMuted" numberOfLines={2}>{lines[0]}</Txt> : null}
        {lines[1] || meta ? (
          <View style={styles.mediaFoot}>
            <Txt tone="textMuted" numberOfLines={2} style={styles.flex}>{lines[1] ?? ''}</Txt>
            {meta ? (
              <View style={styles.meta}>
                <Icon name={meta.icon} size={14} tone="text" />
                <Txt variant="bodyStrong">{meta.value}</Txt>
              </View>
            ) : null}
          </View>
        ) : null}
        {footer ? (
          footer.onPress ? (
            <Pressable
              onPress={footer.onPress}
              hitSlop={{ top: 8, bottom: 8 }}
              accessibilityRole="button"
              accessibilityLabel={footer.a11yLabel ?? footer.label}
              style={({ pressed }) => [styles.footer, { opacity: pressed ? 0.6 : 1 }]}
            >
              {footer.icon ? <Icon name={footer.icon} size={16} tone="accentText" /> : null}
              <Txt variant="smallStrong" tone="accentText" numberOfLines={1}>{footer.label}</Txt>
            </Pressable>
          ) : (
            <View style={styles.footer}>
              {footer.icon ? <Icon name={footer.icon} size={16} tone="textMuted" /> : null}
              <Txt variant="small" tone="textMuted" numberOfLines={1}>{footer.label}</Txt>
            </View>
          )
        ) : null}
      </View>
    </Pressable>
  );
}

/** Dashed card at the end of a carousel that invites adding one more. */
export function AddCard({ width, label, sub, onPress }: { width: number; label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${sub}`}
      style={({ pressed }) => [styles.addCard, { width, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <SmoothFill {...ADD} />
      <View style={styles.addDot}><Icon name="add" size={24} tone="text" /></View>
      <Txt variant="h3" align="center">{label}</Txt>
      <Txt tone="textMuted" align="center">{sub}</Txt>
    </Pressable>
  );
}

/** Placeholder card while a carousel loads. */
export function MediaSkeleton({ width }: { width: number }) {
  return (
    <View style={[styles.media, styles.skel, { width }]} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[styles.skelBlock, { height: Math.round(width * 0.66), borderRadius: 0 }]} />
      <View style={styles.mediaBody}>
        <View style={[styles.skelBlock, { width: '70%', height: 16 }]} />
        <View style={[styles.skelBlock, { width: '45%', height: 12, marginTop: 8 }]} />
      </View>
    </View>
  );
}

/** One-line white pill with a green dot icon: a short fact or nudge between sections. */
export function InfoPill({ icon, text, onPress }: { icon: IconName; text: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={text}
      style={({ pressed }) => [styles.info, { opacity: pressed ? 0.8 : 1 }]}
    >
      <SmoothFill {...CARD} />
      <View style={styles.infoDot}><Icon name={icon} size={16} tone="accentText" /></View>
      <Txt variant="bodyStrong" numberOfLines={2} style={styles.flex}>{text}</Txt>
      {onPress ? <Icon name="chevron-forward" size={18} tone="textMuted" /> : null}
    </Pressable>
  );
}

/** Service-style card: green icon, title and body, a green highlight line and a small action pill. */
export function ActionCard({ icon, title, body, accent, action, onPress }: {
  icon: IconName; title: string; body: string; accent?: string; action: string; onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, body, accent ?? '', action].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.action, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <SmoothFill {...CARD} />
      <View style={styles.actionTop}>
        <View style={styles.actionDot}><Icon name={icon} size={20} tone="accentText" /></View>
        <View style={styles.flex}>
          <Txt variant="h3" numberOfLines={1}>{title}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{body}</Txt>
        </View>
      </View>
      <View style={styles.actionFoot}>
        <Txt variant="bodyStrong" tone="accentText" numberOfLines={1} style={styles.flex}>{accent ?? ''}</Txt>
        <View style={styles.actionPill}><Txt variant="smallStrong" numberOfLines={1}>{action}</Txt></View>
      </View>
    </Pressable>
  );
}

/** Centered footer card for things that are on the way. */
/**
 * A quiet card for what is on the way: a small icon in a soft disc, a title and one line. `note` adds one faint
 * line under it with its own small icon (Care's "Keep your plants healthy and your streak safe").
 */
export function ComingSoonCard({ icon, title, body, note, noteIcon = 'seedling-outline' }: { icon: IconName; title: string; body: string; note?: string; noteIcon?: IconName }) {
  return (
    <View style={styles.soonWrap}>
      <View style={styles.soon} accessible accessibilityLabel={`${title}. ${body}`}>
        <View style={styles.soonDisc}><Icon name={icon} size={20} tone="accentText" /></View>
        <Txt variant="bodyStrong" align="center">{title}</Txt>
        <Txt variant="small" tone="textMuted" align="center">{body}</Txt>
      </View>
      {note ? <QuietNote icon={noteIcon} text={note} /> : null}
    </View>
  );
}

/** One faint, centred line with a small icon: a page's gentle sign-off ("Easy plants for a balcony…"). */
export function QuietNote({ icon = 'seedling-outline', text }: { icon?: IconName; text: string }) {
  return (
    <View style={styles.soonNote} accessible accessibilityLabel={text}>
      <Icon name={icon} size={14} tone="textFaint" />
      <Txt variant="caption" tone="textFaint" align="center" style={styles.shrink}>{text}</Txt>
    </View>
  );
}

const BADGE = StyleSheet.create({
  light: { backgroundColor: colors.surface },
  accent: { backgroundColor: colors.accent },
  dark: { backgroundColor: colors.primary },
});

const card = { backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous' as const };

const PAGE_TOP = space.lg + 4;
const LIP_LINE = Math.max(StyleSheet.hairlineWidth, 0.75);
/** The sub line: at the top within this many px, hide or peek after this much travel one way, peek for 2 s. */
const SUB_TOP = 8;
const SUB_TRAVEL = 12;
const SUB_PEEK_MS = 2000;
const SUB_MS = 200;
const SUB_EASE = Easing.bezier(0.23, 1, 0.32, 1);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hidden: { opacity: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1, backgroundColor: colors.bg },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerSolid: { backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerShell: { backgroundColor: colors.shell, paddingBottom: PANEL_GAP },
  lip: { marginHorizontal: -StyleSheet.hairlineWidth, paddingTop: space.md },
  lipSolid: { backgroundColor: colors.bg },
  // The line under the tabs: subtle, but it must read on the page colour and on glass.
  lipLine: { height: LIP_LINE, backgroundColor: colors.borderStrong },
  headerTop: { paddingHorizontal: space.gutter, paddingBottom: space.xs },
  subWrap: { overflow: 'hidden' },
  sub: { paddingHorizontal: space.gutter, paddingBottom: space.xs },
  cats: { flexDirection: 'row', paddingTop: space.sm, paddingBottom: space.sm },
  cat: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 4, minHeight: 64 },
  catText: { minHeight: 0, paddingTop: 4 },
  catIcon: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  catBadge: { position: 'absolute', top: -4, left: 30, paddingHorizontal: 7, height: 18, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  underline: { position: 'absolute', left: 0, bottom: 0, width: UNDERLINE_BASE, height: 2, borderRadius: 1, backgroundColor: colors.text },
  pageContent: { paddingTop: PAGE_TOP, paddingBottom: 128, gap: space.lg + 4 },
  pageTitle: { gap: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  headTitle: { flexShrink: 1 },
  headBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 9, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  carousel: { paddingHorizontal: space.gutter, gap: CAROUSEL_GAP, paddingBottom: 4 },
  media: { ...card, overflow: 'hidden', ...shadow.card },
  mediaPhoto: { backgroundColor: colors.accentSoft, overflow: 'hidden' },
  artStage: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 14 },
  artShadow: { position: 'absolute', bottom: 12, width: '26%', height: 8, borderRadius: 999, backgroundColor: colors.text, opacity: 0.07 },
  inset: {
    position: 'absolute', right: 10, bottom: 10, width: 46, height: 46, borderRadius: 23, overflow: 'hidden',
    borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.surfaceMuted,
  },
  lockScrim: { backgroundColor: colors.overlay },
  badge: { position: 'absolute', top: 12, left: 12, height: 28, paddingHorizontal: 12, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '70%' },
  corner: { position: 'absolute', top: 10, right: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center' },
  mediaBody: { flexGrow: 1, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, gap: 2 },
  mediaFoot: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32, marginTop: 'auto', paddingTop: 6, paddingRight: space.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addCard: { ...smoothBox(ADD), alignItems: 'center', justifyContent: 'center', gap: 6, padding: space.md, minHeight: 200 },
  addDot: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 4, ...shadow.raised },
  skel: { ...shadow.none },
  skelBlock: { backgroundColor: colors.surfaceMuted, borderRadius: 6 },
  info: { ...smoothBox(CARD), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 14, minHeight: 58, ...shadow.card },
  infoDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  action: { ...smoothBox(CARD), padding: space.md, gap: 14, ...shadow.card },
  actionTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actionDot: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  actionFoot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actionPill: { height: 32, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  soonWrap: { gap: space.sm },
  shrink: { flexShrink: 1 },
  soon: { ...card, alignItems: 'center', gap: 4, paddingVertical: space.md + 4, paddingHorizontal: space.lg, backgroundColor: colors.surfaceMuted },
  soonDisc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft, marginBottom: 4 },
  soonNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: space.md },
});
