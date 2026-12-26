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
import { useStill } from './Motion';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Watermark } from './Watermark';
import Svg, { Circle } from 'react-native-svg';

/** How far the onboarding watermark reaches below the status bar before it fades into the page. */
const MARK_H = 320;

const TIP: SmoothSpec = { radius: radius.md, fill: colors.surface };
const NOTE: SmoothSpec = { radius: radius.md, fill: colors.accentSoft };

/**
 * Full-screen step in a flow (onboarding now, harvest and settings later): back button and step progress
 * on top, a big title, scrolling content, and the main action pinned at the bottom above the keyboard.
 * Flat: no cards or shadows on the page itself.
 */
export function FlowScreen({ step, onBack, backLabel, title, body, top, children, footer, watermark }: {
  /** The step: number and total for the ring, `label` for screen readers ("Step 2 of 7"), `kicker` above the title. */
  step?: { n: number; total: number; label: string; kicker?: string };
  /**
   * Onboarding's look (founder's pick W3, 26 Dec 2026): this step's own word, big and faint, rising slowly behind the
   * top of the page and fading into it; the content scrolls up over it. Every step has a different word.
   */
  watermark?: string;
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
      {watermark ? <Watermark word={watermark} height={insets.top + MARK_H} testID="flow-watermark" /> : null}
      <View style={[styles.head, { paddingTop: insets.top + space.xs }]}>
        {onBack ? (
          <RoundButton icon="arrow-back" label={backLabel ?? 'Back'} onPress={onBack} />
        ) : (
          <View style={styles.back} />
        )}
        <View style={styles.flex} />
        {step ? <StepRing n={step.n} total={step.total} label={step.label} /> : null}
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {offline ? <OfflineBanner /> : null}
        {top}
        <View style={styles.titles}>
          {step ? <Txt variant="smallStrong" tone="accentText" accessibilityElementsHidden importantForAccessibility="no">{step.kicker ?? step.label}</Txt> : null}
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
 * Step progress (founder's pick S2, 25 Dec 2026): a ring in the top-right corner with "2/7" inside. Finished steps
 * are a solid arc; this step's slice sweeps in from where the last one ended as the screen opens (a rotation and a
 * fade on the native thread, nothing redrawn), so moving forward feels like the ring filling. Lite mode and Reduce
 * Motion show it filled. Screen readers hear "Step 2 of 7" once; the line above the title says the step's name.
 */
const RING = 44;
const RING_R = 18;
const RING_W = 4;
const RING_C = 2 * Math.PI * RING_R;
const RING_MID = RING / 2;

function StepRing({ n, total, label, onFog }: { n: number; total: number; label: string; onFog?: boolean }) {
  const still = useStill();
  const safeTotal = Math.max(1, total);
  const step = Math.min(Math.max(1, n), safeTotal);
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { v.setValue(1); return; }
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: 680, delay: 160, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [step, still, v]);
  const slice = 360 / safeTotal;
  const done = (step - 1) / safeTotal;
  const arc = (from: number, share: number) => (
    <Circle cx={RING_MID} cy={RING_MID} r={RING_R} stroke={colors.text} strokeWidth={RING_W} fill="none" strokeLinecap="round"
      strokeDasharray={`${Math.max(0.001, RING_C * share)} ${RING_C}`} strokeDashoffset={-RING_C * from} transform={`rotate(-90 ${RING_MID} ${RING_MID})`} />
  );
  return (
    <View style={styles.ring} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: safeTotal, now: step }} testID="step-ring">
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle cx={RING_MID} cy={RING_MID} r={RING_R} stroke={onFog ? colors.surface : colors.border} strokeOpacity={onFog ? 0.7 : 1} strokeWidth={RING_W} fill={onFog ? colors.glassVeil : colors.surface} />
        {step > 1 ? arc(0, done) : null}
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: v, transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: [`${-slice}deg`, '0deg'] }) }] }]}>
        <Svg width={RING} height={RING}>{arc(done, 1 / safeTotal)}</Svg>
      </Animated.View>
      <Txt variant="smallStrong" fixed style={styles.ringText}>{`${step}/${safeTotal}`}</Txt>
    </View>
  );
}

/** Nel's mark on the first screen: the logo and the tagline. Nothing else, so the language choice leads. */
export function BrandMark({ tagline }: { tagline: string }) {
  return (
    <View style={styles.brand} accessible accessibilityLabel={`Nel. ${tagline}`}>
      <Logo height={56} ground="page" />
      <Txt tone="textMuted">{tagline}</Txt>
    </View>
  );
}

/** A soft tinted note for privacy and reassurance lines. */
export function Note({ icon = 'shield-checkmark', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <View style={styles.note}>
      <SmoothFill {...NOTE} />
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
      <SmoothFill {...TIP} />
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
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center', marginRight: space.gutter - 8 },
  ringText: { fontSize: 12, fontVariant: ['tabular-nums'] },
  content: { paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.xl, gap: space.lg },
  titles: { gap: 6 },
  foot: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.sm, backgroundColor: colors.bg },
  brand: { alignItems: 'flex-start', gap: space.sm, paddingTop: space.sm },
  tip: { ...smoothBox(TIP), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: space.xs, paddingVertical: space.xs },
  tipClose: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tipPressed: { backgroundColor: colors.surfaceMuted },
  detail: { flexDirection: 'row', gap: space.sm, paddingVertical: 14, alignItems: 'flex-start' },
  detailInGroup: { paddingHorizontal: space.md },
  detailLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  detailIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  detailIconOnSurface: { backgroundColor: colors.surface },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { ...smoothBox(NOTE), flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md },
});
