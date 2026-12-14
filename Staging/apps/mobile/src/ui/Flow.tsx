import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { OfflineBanner } from './States';

/**
 * Full-screen step in a flow (onboarding now, harvest and settings later): back button and step progress
 * on top, a big title, scrolling content, and the main action pinned at the bottom above the keyboard.
 * Flat: no cards or shadows on the page itself.
 */
export function FlowScreen({ step, onBack, backLabel, title, body, top, children, footer }: {
  step?: { n: number; total: number; label: string };
  onBack?: () => void;
  backLabel?: string;
  title: string;
  body?: string;
  top?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const offline = usePrefs((s) => s.scenario === 'offline');
  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel ?? 'Back'} hitSlop={8} style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="arrow-back" size={24} />
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}
        {step ? (
          <View style={styles.progress} accessible accessibilityLabel={step.label}>
            {Array.from({ length: step.total }, (_, i) => (
              <View key={i} style={[styles.seg, i < step.n && styles.segOn]} />
            ))}
          </View>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {offline ? <OfflineBanner /> : null}
        {top}
        <View style={styles.titles}>
          <Txt variant="h1" accessibilityRole="header">{title}</Txt>
          {body ? <Txt tone="textMuted">{body}</Txt> : null}
        </View>
        {children}
      </ScrollView>
      {footer ? <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, space.md) }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** Nel mark: green round leaf, the wordmark and the tagline. */
export function BrandMark({ tagline }: { tagline: string }) {
  return (
    <View style={styles.brand} accessible accessibilityLabel={`Nel. ${tagline}`}>
      <View style={styles.mark}><Icon name="seedling" size={40} tone="textOnAccent" /></View>
      <Txt variant="hero" fixed>Nel</Txt>
      <Txt tone="textMuted">{tagline}</Txt>
    </View>
  );
}

/** A soft tinted note for privacy and reassurance lines. */
export function Note({ icon = 'shield-checkmark', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <View style={styles.note}>
      <Icon name={icon} size={18} tone="accentText" />
      <Txt variant="small" style={styles.flex}>{children}</Txt>
    </View>
  );
}

/** Label-and-text rows with an icon, in one flat white block (guides, care steps, plant facts). */
/** Icon, label and text rows. `bare` drops the white panel for rows that already sit inside a card. */
export function DetailRows({ items, bare }: { items: Array<{ icon: IconName; label: string; text: string }>; bare?: boolean }) {
  return (
    <View style={bare ? null : styles.rows}>
      {items.map((it, i) => (
        <View key={it.label} style={[styles.detail, i > 0 && styles.detailLine]} accessible accessibilityLabel={`${it.label}. ${it.text}`}>
          <View style={styles.detailIcon}><Icon name={it.icon} size={20} /></View>
          <View style={styles.flex}>
            <Txt variant="smallStrong">{it.label}</Txt>
            <Txt>{it.text}</Txt>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Tappable rows in the same flat white block as DetailRows: actions on a page (Plant Doctor, Harvest, Move).
 * A disabled row stays readable and says why in its sub-line.
 */
export function NavRows({ items }: { items: Array<{ icon: IconName; label: string; sub?: string; onPress: () => void; disabled?: boolean; tone?: 'default' | 'danger' }> }) {
  return (
    <View style={styles.rows}>
      {items.map((it, i) => (
        <Pressable
          key={it.label}
          onPress={it.onPress}
          disabled={it.disabled}
          accessibilityRole="button"
          accessibilityLabel={it.sub ? `${it.label}. ${it.sub}` : it.label}
          accessibilityState={{ disabled: !!it.disabled }}
          style={({ pressed }) => [styles.detail, styles.navRow, i > 0 && styles.detailLine, pressed && styles.pressed]}
        >
          <View style={styles.detailIcon}><Icon name={it.icon} size={20} tone={it.disabled ? 'textFaint' : it.tone === 'danger' ? 'danger' : 'text'} /></View>
          <View style={styles.flex}>
            <Txt variant="bodyStrong" tone={it.disabled ? 'textMuted' : it.tone === 'danger' ? 'danger' : 'text'}>{it.label}</Txt>
            {it.sub ? <Txt variant="small" tone="textMuted">{it.sub}</Txt> : null}
          </View>
          {!it.disabled ? <Icon name="chevron-forward" size={20} tone="textFaint" /> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** A section title inside a flow, with an optional action on the right. */
export function FlowSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter - 8, paddingBottom: space.xs },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { flex: 1, flexDirection: 'row', gap: 4, paddingRight: space.gutter - 8 },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  segOn: { backgroundColor: colors.text },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.xl, gap: space.lg },
  titles: { gap: 6 },
  foot: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.sm, backgroundColor: colors.bg },
  brand: { alignItems: 'flex-start', gap: 6, paddingTop: space.lg },
  mark: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  rows: { backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', paddingHorizontal: space.md },
  detail: { flexDirection: 'row', gap: space.sm, paddingVertical: 14, alignItems: 'flex-start' },
  detailLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  navRow: { alignItems: 'center', minHeight: 56 },
  pressed: { opacity: 0.7 },
  detailIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.accentSoft },
});
