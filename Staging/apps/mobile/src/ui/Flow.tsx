import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { OfflineBanner } from './States';
import { GroupRow, ListGroup, ROUND_BUTTON, RoundButton, useOnSurface } from './Shell';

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
          <RoundButton icon="arrow-back" label={backLabel ?? 'Back'} onPress={onBack} />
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

/**
 * A one-time tip: flat, the icon on the left, a close button on the right. The caller remembers that it was
 * closed (usePrefs().dismissTip) and stops rendering it.
 */
export function TipBanner({ icon = 'info-outline', text, dismissLabel, onDismiss }: { icon?: IconName; text: string; dismissLabel: string; onDismiss: () => void }) {
  return (
    <View style={styles.tip} accessibilityRole="summary">
      <Icon name={icon} size={18} tone="accentText" />
      <Txt variant="small" style={styles.flex}>{text}</Txt>
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel={dismissLabel} hitSlop={10} style={({ pressed }) => [styles.tipClose, pressed && styles.tipPressed]}>
        <Icon name="close" size={16} tone="textMuted" />
      </Pressable>
    </View>
  );
}

/**
 * Icon, label and text rows (guides, care steps, plant facts) as a grouped list. `bare` keeps them flat with
 * hairlines between, for rows that already sit inside a card.
 */
export function DetailRows({ items, bare }: { items: Array<{ icon: IconName; label: string; text: string }>; bare?: boolean }) {
  const onSurface = useOnSurface();
  const row = (it: { icon: IconName; label: string; text: string }, i: number, inGroup: boolean) => (
    <View key={it.label} style={[styles.detail, inGroup ? styles.detailInGroup : i > 0 && styles.detailLine]} accessible accessibilityLabel={`${it.label}. ${it.text}`}>
      <View style={[styles.detailIcon, inGroup && onSurface && styles.detailIconOnSurface]}><Icon name={it.icon} size={20} /></View>
      <View style={styles.flex}>
        <Txt variant="smallStrong">{it.label}</Txt>
        <Txt>{it.text}</Txt>
      </View>
    </View>
  );
  if (bare) return <View>{items.map((it, i) => row(it, i, false))}</View>;
  return <ListGroup>{items.map((it, i) => row(it, i, true))}</ListGroup>;
}

/**
 * Tappable rows as a grouped list: actions on a page (Plant Doctor, Harvest, Move) and in sheets. A disabled
 * row stays readable and says why in its sub-line.
 */
export function NavRows({ items }: { items: Array<{ icon: IconName; label: string; sub?: string; onPress: () => void; disabled?: boolean; tone?: 'default' | 'danger' }> }) {
  return (
    <ListGroup>
      {items.map((it) => (
        <GroupRow key={it.label} icon={it.icon} label={it.label} sub={it.sub} onPress={it.onPress} disabled={it.disabled} tone={it.tone} />
      ))}
    </ListGroup>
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
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingBottom: space.xs },
  back: { width: ROUND_BUTTON, height: ROUND_BUTTON },
  progress: { flex: 1, flexDirection: 'row', gap: 4, paddingRight: space.gutter - 8 },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  segOn: { backgroundColor: colors.text },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.xl, gap: space.lg },
  titles: { gap: 6 },
  foot: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.sm, backgroundColor: colors.bg },
  brand: { alignItems: 'flex-start', gap: 6, paddingTop: space.lg },
  mark: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  tip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: space.xs, paddingVertical: space.xs, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.surface },
  tipClose: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tipPressed: { backgroundColor: colors.surfaceMuted },
  detail: { flexDirection: 'row', gap: space.sm, paddingVertical: 14, alignItems: 'flex-start' },
  detailInGroup: { paddingHorizontal: space.md },
  detailLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  detailIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  detailIconOnSurface: { backgroundColor: colors.surface },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.accentSoft },
});
