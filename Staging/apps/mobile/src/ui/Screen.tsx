import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { OfflineBanner } from './States';

export interface ScreenProps {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  /** Space for the floating tab bar. Off for full-screen flows. */
  withTabBar?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
}

/** Every screen uses this: beige page, safe areas, page title, offline banner, pull to refresh. */
export function Screen({ title, subtitle, right, children, withTabBar = true, onRefresh, refreshing = false }: ScreenProps) {
  const offline = usePrefs((s) => s.scenario === 'offline');
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.safe, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: withTabBar ? 120 : space.xl }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} colors={[colors.accentText]} /> : undefined}
      >
        {title ? (
          <View style={styles.header}>
            <View style={styles.flex}>
              <Txt variant="h1" accessibilityRole="header">{title}</Txt>
              {subtitle ? <Txt tone="textMuted">{subtitle}</Txt> : null}
            </View>
            {right}
          </View>
        ) : null}
        {offline ? <OfflineBanner /> : null}
        {children}
      </ScrollView>
    </View>
  );
}

/** Section heading inside a screen. */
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
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, gap: space.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginBottom: space.xs },
  section: { gap: space.sm, marginTop: space.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
});
