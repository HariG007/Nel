import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Logo } from './Logo';
import { Icon, type IconName } from './Icon';
import { OfflineBanner } from './States';
import { GroupRow, ListGroup, ROUND_BUTTON, RoundButton, useOnSurface } from './Shell';
import { Pop, useStill } from './Motion';
import { Scene } from './Scene';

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
        {step ? <StepProgress n={step.n} total={step.total} label={step.label} /> : null}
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

/**
 * Onboarding progress, "your seed grows as you go": finished steps are solid, this step's segment fills in as
 * the screen opens, and a small leaf pops in at the end (a seedling on the last step).
 */
function StepProgress({ n, total, label }: { n: number; total: number; label: string }) {
  const still = useStill();
  const fill = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.timing(fill, { toValue: 1, duration: 620, delay: 120, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [fill, still]);
  return (
    <View style={styles.progress} accessible accessibilityLabel={label}>
      <View style={styles.segs}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={styles.seg}>
            {i < n - 1 ? <View style={[StyleSheet.absoluteFill, styles.segOn]} /> : null}
            {i === n - 1 ? <Animated.View style={[StyleSheet.absoluteFill, styles.segNow, { transformOrigin: 'left', transform: [{ scaleX: fill }] }]} /> : null}
          </View>
        ))}
      </View>
      <Pop key={n} style={styles.leaf}>
        <Icon name={n >= total ? 'seedling' : 'leaf'} size={14} tone="accentText" />
      </Pop>
    </View>
  );
}

/**
 * Nel's mark on the first screen: a sprout in its pot (swaying a little), the logo, a greeting in the
 * chosen language that changes softly when another is picked, and the tagline.
 */
export function BrandMark({ tagline, greeting }: { tagline: string; greeting?: string }) {
  const still = useStill();
  const fade = useRef(new Animated.Value(1)).current;
  const shown = useRef(greeting);
  useEffect(() => {
    if (greeting === shown.current) return;
    shown.current = greeting;
    if (still) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 380, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [greeting, still, fade]);
  return (
    <View style={styles.brand} accessible accessibilityLabel={`Nel. ${greeting ? `${greeting}. ` : ''}${tagline}`}>
      <View style={styles.markScene}><Scene kind="sprout" width={112} /></View>
      {greeting ? (
        <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
          <Txt variant="h3" tone="accentText">{greeting}</Txt>
        </Animated.View>
      ) : null}
      <Logo height={56} ground="page" />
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
  progress: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingRight: space.gutter - 8 },
  segs: { flex: 1, flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  segOn: { backgroundColor: colors.text },
  segNow: { backgroundColor: colors.accent },
  leaf: { width: 18, alignItems: 'center' },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.xl, gap: space.lg },
  titles: { gap: 6 },
  foot: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.sm, backgroundColor: colors.bg },
  brand: { alignItems: 'flex-start', gap: 4, paddingTop: space.sm },
  markScene: { marginLeft: -space.md, marginBottom: -space.xs },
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
