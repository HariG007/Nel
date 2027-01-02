import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, usePathname } from 'expo-router';
import { color as colors, radius, space, themeMode } from '@nel/shared';
import { usePrefs, useToast } from '../state/prefs';
import { useChrome } from '../state/chrome';
import { useDrawer } from '../state/drawer';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { closeCheerTray } from './Cheer';
import { Banner, MaintenanceBanner, OfflineBanner } from './States';
import { LeafRefresh } from './LeafRefresh';
import { showUpdateNudge } from '@nel/shared';
import { useAppStatusStore } from '../state/appStatus';
import { tapFeedback } from '../lib/haptics';
import { openStore } from '../lib/store';
import { GlassTarget } from './Glass';
import { GlassLayers, useGlassState } from './GlassChrome';
import { HEADER_BAR, PANEL_GAP, RoundButton, TopBar } from './Shell';
import { TAB_BAR_HEIGHT } from './TabBar';

/** The room left under a tab screen's content, so its end scrolls clear of the floating tab bar. */
export const TAB_BAR_ROOM = 128;

export interface ScreenProps {
  /** A tab screen's title, shown in its top bar (inner pages take theirs from the stack header). */
  title?: string;
  /** A tab screen: its own top bar with the menu button (opens the side drawer) and the small title. */
  nav?: 'menu';
  /** Round buttons on the right of a tab screen's top bar. */
  actions?: ReactNode;
  /** Full-bleed header (for example a photo hero). It receives the top safe-area inset itself. */
  hero?: (topInset: number) => ReactNode;
  children: ReactNode;
  /** Space for the floating tab bar. Off for full-screen flows. */
  withTabBar?: boolean;
  /** The content fills at least the screen, so a last block with `marginTop: 'auto'` (the Garden's lawn) sits at the bottom of a short page. */
  grow?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** No side padding, so carousels can run edge to edge; wrap other blocks in `Inset`. */
  flush?: boolean;
  /** The screen sits under a stack header, which already clears the status bar. */
  underHeader?: boolean;
  /** Pinned over the bottom of the page (for example "your place" on a leaderboard); content scrolls clear of it. */
  footer?: ReactNode;
  /** The footer sits on its own page-coloured band (a form under a long list), not floating over the content. */
  footerSolid?: boolean;
  /** Pinned under the top of the page once scrolled to (a filter above a long list); `after` scrolls beneath it. */
  sticky?: ReactNode;
  after?: ReactNode;
  /** Keep the bottom in view as content grows (a chat): it opens at the newest line and follows new ones. */
  stickToEnd?: boolean;
  /**
   * A sky drawn behind the top bar and the panel's round corners (My Garden, founder 2 Jan 2027). It gets the
   * screen width, the y of the panel's top edge (where rain lands) and the height to fill. Tab screens only.
   */
  sky?: (geo: { width: number; edgeY: number; height: number }) => ReactNode;
  /** The sky is dark (night, a storm): the bar's title and the phone's status bar turn light while on screen. */
  skyDark?: boolean;
}

/** Every screen uses this: beige page, safe areas, top bar or photo hero, offline banner, pull to refresh. */
export function Screen({ title, nav, actions, hero, children, withTabBar = true, onRefresh, refreshing = false, flush = false, underHeader = false, footer, footerSolid = false, sticky, after, stickToEnd = false, grow = false, sky, skyDark = false }: ScreenProps) {
  const t = useT();
  const offline = usePrefs((s) => s.scenario === 'offline');
  const maintenance = useAppStatusStore((s) => s.maintenance.on);
  const insets = useSafeAreaInsets();
  // The path this screen was opened at. usePathname follows the whole app, so a tab screen kept mounted under a
  // pushed page would otherwise report its scroll, glass and title for that page.
  const livePath = usePathname();
  const path = useRef(livePath).current;
  const report = useChrome((s) => s.report);
  const openDrawer = useDrawer((s) => s.show);
  const barred = underHeader || nav === 'menu';
  const { width: winW } = useWindowDimensions();
  const edgeY = insets.top + HEADER_BAR + PANEL_GAP;
  const withSky = !!sky && nav === 'menu';
  // Light status bar icons over a dark sky, only while this screen is the one showing.
  useFocusEffect(
    useCallback(() => {
      if (!withSky || !skyDark) return undefined;
      setStatusBarStyle('light', true);
      return () => setStatusBarStyle(themeMode() === 'dark' ? 'light' : 'dark', true);
    }, [withSky, skyDark]),
  );
  // Pages with a top bar start inside the frame below it; the rest clear the status bar themselves.
  const top = barred ? 0 : hero ? 0 : insets.top;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const y = useRef(0);
  const [footerH, setFooterH] = useState(0);
  // A pinned footer sits just above the floating tab bar, or at the bottom edge on pages without one.
  const footerPos = withTabBar
    ? { bottom: Math.max(insets.bottom, space.sm) + space.xs + TAB_BAR_HEIGHT + space.xs, paddingBottom: 0 }
    : { bottom: 0, paddingBottom: insets.bottom + space.sm };
  // A screen opens scrolled to the top: clear what an earlier visit to the same path left behind.
  useEffect(() => { report(path, 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Coming back to a screen (a tab, or Back from a pushed page), its bars follow where it really is: content that
  // changed while it was hidden can move the scroll without a scroll event.
  useFocusEffect(
    useCallback(() => {
      const node = Platform.OS === 'web' ? (scroller.current as unknown as { getScrollableNode?: () => { scrollTop?: number } | null } | null)?.getScrollableNode?.() : null;
      const now = typeof node?.scrollTop === 'number' ? node.scrollTop : y.current;
      y.current = now;
      report(path, now);
    }, [path, report]),
  );
  const list = (
    <ScrollView
      scrollEventThrottle={16}
      ref={scroller}
      onScroll={(e) => {
        y.current = e.nativeEvent.contentOffset.y;
        report(path, y.current);
      }}
      contentContainerStyle={{ paddingTop: top, paddingBottom: (withTabBar ? TAB_BAR_ROOM : space.xl) + (footer ? footerH + space.xs : 0), flexGrow: grow ? 1 : undefined }}
      keyboardShouldPersistTaps="handled"
      // A scroll closes an open cheer tray (it would otherwise ride along with its post).
      onScrollBeginDrag={closeCheerTray}
      // A chat opens at its newest line without a visible jump, then glides to each new one.
      onContentSizeChange={stickToEnd ? () => scroller.current?.scrollToEnd({ animated: y.current > 0 }) : undefined}
      showsVerticalScrollIndicator={!barred}
      // Pull to refresh is the leaf interaction (LeafRefresh): the page itself never bounces or glows at the top.
      bounces={!onRefresh}
      overScrollMode={onRefresh ? 'never' : 'auto'}
      stickyHeaderIndices={sticky ? [2] : undefined}
    >
      {/* Always a child (empty without a hero), so the sticky row's index is the same on every platform. */}
      <View>{hero ? hero(insets.top) : null}</View>
      <View style={[styles.content, flush ? styles.flush : null, hero ? styles.afterHero : null, grow ? styles.grow : null]}>
        {offline ? <View style={flush ? styles.inset : null}><OfflineBanner /></View> : null}
        {maintenance && !offline ? <View style={flush ? styles.inset : null}><MaintenanceBanner /></View> : null}
        {withTabBar && !maintenance ? <UpdateNudge inset={flush} /> : null}
        {children}
      </View>
      {sticky ? <View style={styles.sticky}>{sticky}</View> : null}
      {sticky || after ? <View style={[styles.content, styles.after]}>{after}</View> : null}
    </ScrollView>
  );
  const scroll = (
    <LeafRefresh onRefresh={onRefresh} refreshing={refreshing} atTop={() => y.current <= 1} inset={barred ? 0 : insets.top}>
      {list}
    </LeafRefresh>
  );
  return (
    <View style={[styles.page, barred ? styles.shell : { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {withSky ? sky({ width: winW, edgeY, height: edgeY + radius.panel + space.md }) : null}
      {barred ? (
        // The page panel (Claude-style shell): under the top bar the page sits on a panel with round top corners,
        // one subtle step lighter than the shell behind it, and scrolls inside it, so nothing ever slides under the
        // bar or its title. Its sides and bottom sit just off the screen, so only the curved top edge shows.
        <GlassTarget path={path} style={[styles.frame, { top: insets.top + HEADER_BAR + PANEL_GAP, left: insets.left - EDGE, right: insets.right - EDGE }]}>
          <View testID="page-frame" style={styles.frameFill}>{scroll}</View>
          {footer ? (
            <View style={[styles.footer, footerPos, footerSolid && styles.footerSolid]} pointerEvents="box-none" onLayout={(e) => setFooterH(Math.round(e.nativeEvent.layout.height))}>
              {footer}
            </View>
          ) : null}
        </GlassTarget>
      ) : (
        <GlassTarget path={path} style={styles.flex}>
          {scroll}
          {footer ? (
            <View style={[styles.footer, footerPos, footerSolid && styles.footerSolid]} pointerEvents="box-none" onLayout={(e) => setFooterH(Math.round(e.nativeEvent.layout.height))}>
              {footer}
            </View>
          ) : null}
        </GlassTarget>
      )}
      {nav === 'menu' ? (
        <View style={styles.bar}>
          <TopBar
            testID="appbar"
            title={title}
            leading={<RoundButton icon="menu" label={t('nav.menu')} onPress={openDrawer} testID="menu-button" />}
            actions={actions}
            clear={withSky}
            onDark={withSky && skyDark}
          />
        </View>
      ) : underHeader ? null : <StatusGlass path={path} height={insets.top} />}
    </View>
  );
}

/**
 * The strip behind the phone's status bar on screens without a header: clear at the top of the page, glass
 * once content scrolls under the clock.
 */
function StatusGlass({ path, height }: { path: string; height: number }) {
  const state = useGlassState(path);
  if (height <= 0) return null;
  return (
    <View testID={state.glass ? 'status-glass' : 'status-solid'} pointerEvents="none" style={[styles.status, { height }]}>
      <GlassLayers path={path} state={state} solid={styles.clear} glassEdge="bottom" />
    </View>
  );
}

/** Section heading inside a screen, with an optional link on the right ("View all"). */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Txt variant="h3" accessibilityRole="header" style={styles.flex}>{title}</Txt>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Row({ children, gap = space.sm, wrap = false }: { children: ReactNode; gap?: number; wrap?: boolean }) {
  return <View style={{ flexDirection: 'row', gap, flexWrap: wrap ? 'wrap' : 'nowrap', alignItems: 'center' }}>{children}</View>;
}

/** The panel's hairline highlight; the panel reaches this far past the screen's sides and bottom to hide it there. */
const EDGE = StyleSheet.hairlineWidth;

/**
 * A newer version is out (not required): one quiet line on the tab pages, closed per version. Tapping opens Google
 * Play; in the preview, updates arrive by themselves.
 */
function UpdateNudge({ inset }: { inset: boolean }) {
  const t = useT();
  const gate = useAppStatusStore((s) => s.gate);
  const latest = useAppStatusStore((s) => s.latest);
  const dismissed = usePrefs((s) => s.updateDismissed);
  const dismiss = usePrefs((s) => s.dismissUpdate);
  const lite = usePrefs((s) => s.lite);
  if (!latest || !showUpdateNudge(gate, latest, dismissed)) return null;
  return (
    <View style={[styles.nudge, inset ? styles.inset : null]} testID="update-nudge">
      <View style={styles.nudgeBody}>
        <Banner
          tone="accent"
          icon="download-outline"
          title={t('up.soft.title')}
          body={t('up.soft.body')}
          onPress={() => {
            tapFeedback('light', lite);
            openStore().then((opened) => { if (!opened) useToast.getState().show(t('up.preview')); }).catch(() => undefined);
          }}
        />
      </View>
      <RoundButton icon="close" label={t('up.soft.close')} onPress={() => dismiss(latest)} testID="update-nudge-close" />
    </View>
  );
}

const styles = StyleSheet.create({
  nudge: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  nudgeBody: { flex: 1, minWidth: 0 },
  page: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, gap: space.md },
  sticky: { paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.sm, backgroundColor: colors.bg },
  after: { paddingTop: space.xs },
  afterHero: { marginTop: -space.lg },
  grow: { flexGrow: 1 },
  flush: { paddingHorizontal: 0, gap: space.lg },
  inset: { paddingHorizontal: space.gutter },
  section: { gap: space.sm, marginTop: space.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  status: { position: 'absolute', top: 0, left: 0, right: 0 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  shell: { backgroundColor: colors.shell },
  frame: {
    position: 'absolute', bottom: -EDGE, backgroundColor: colors.bg, overflow: 'hidden',
    borderTopLeftRadius: radius.panel, borderTopRightRadius: radius.panel, borderCurve: 'continuous',
    borderWidth: EDGE, borderColor: colors.panelEdge,
  },
  frameFill: { flex: 1 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.gutter },
  footerSolid: { backgroundColor: colors.bg, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  clear: { backgroundColor: 'transparent' },
});
