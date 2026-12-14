import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { color as colors, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useChrome } from '../state/chrome';
import { Txt } from './Text';
import { OfflineBanner } from './States';
import { GlassTarget } from './Glass';
import { GlassLayers, useGlassState } from './GlassChrome';
import { HEADER_BAR } from './GlassHeader';

export interface ScreenProps {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  /** Full-bleed header (for example a photo hero). It receives the top safe-area inset itself. */
  hero?: (topInset: number) => ReactNode;
  children: ReactNode;
  /** Space for the floating tab bar. Off for full-screen flows. */
  withTabBar?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** No side padding, so carousels can run edge to edge; wrap other blocks in `Inset`. */
  flush?: boolean;
  /** The screen sits under a stack header, which already clears the status bar. */
  underHeader?: boolean;
}

/** Every screen uses this: beige page, safe areas, page title or photo hero, offline banner, pull to refresh. */
export function Screen({ title, subtitle, right, hero, children, withTabBar = true, onRefresh, refreshing = false, flush = false, underHeader = false }: ScreenProps) {
  const offline = usePrefs((s) => s.scenario === 'offline');
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const report = useChrome((s) => s.report);
  const top = underHeader ? insets.top + HEADER_BAR : hero ? 0 : insets.top;
  return (
    <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <GlassTarget path={path} style={styles.flex}>
      <ScrollView
        scrollEventThrottle={16}
        onScroll={(e) => report(path, e.nativeEvent.contentOffset.y)}
        contentContainerStyle={{ paddingTop: top, paddingBottom: withTabBar ? 128 : space.xl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} colors={[colors.accentText]} progressViewOffset={underHeader ? insets.top + HEADER_BAR : insets.top} /> : undefined}
      >
        {hero ? hero(insets.top) : null}
        <View style={[styles.content, flush ? styles.flush : null, hero ? styles.afterHero : null]}>
          {title ? (
            <View style={[styles.header, flush ? styles.inset : null]}>
              <View style={styles.flex}>
                <Txt variant="h1" accessibilityRole="header">{title}</Txt>
                {subtitle ? <Txt tone="textMuted">{subtitle}</Txt> : null}
              </View>
              {right}
            </View>
          ) : null}
          {offline ? <View style={flush ? styles.inset : null}><OfflineBanner /></View> : null}
          {children}
        </View>
      </ScrollView>
      </GlassTarget>
      {underHeader ? null : <StatusGlass path={path} height={insets.top} />}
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

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, gap: space.md },
  afterHero: { marginTop: -space.lg },
  flush: { paddingHorizontal: 0, gap: space.lg },
  inset: { paddingHorizontal: space.gutter },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginBottom: space.xs },
  section: { gap: space.sm, marginTop: space.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  status: { position: 'absolute', top: 0, left: 0, right: 0 },
  clear: { backgroundColor: 'transparent' },
});
