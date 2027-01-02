import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Linking, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSystemFlag } from '../lib/a11y';
import { Scene, type SceneKind } from './Scene';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import type { ServiceFailure } from '../services';
import { formatClock, istHhmm } from '@nel/shared';
import { useAppStatusStore } from '../state/appStatus';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** Banners and loading blocks, with smooth corners. */
const SKEL: SmoothSpec = { radius: radius.lg, fill: colors.border };
const WARN: SmoothSpec = { radius: radius.md, fill: colors.warningSoft };
const NOTE: SmoothSpec = { radius: radius.md, fill: colors.accentSoft };

/**
 * Skeleton blocks with a soft light sweeping across them. If loading runs long, a small sprout appears with a
 * quiet "taking a little longer" line. Lite mode and Reduce Motion: still blocks.
 */
export function LoadingState({ rows = 3 }: { rows?: number }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const t = useT();
  const [w, setW] = useState(0);
  const [slow, setSlow] = useState(false);
  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still || !w) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sweep, { toValue: 1, duration: 1150, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }),
      Animated.delay(350),
      Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, w, sweep]);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(id);
  }, []);
  const band = Math.max(80, w * 0.45);
  return (
    <View accessibilityLabel={t('state.loading')} accessibilityRole="progressbar" style={styles.stack} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.skel, { height: i === 0 ? 180 : 88 }]}>
          <SmoothFill {...SKEL} />
          {!still && w ? (
            <Animated.View style={[styles.band, { width: band, transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-band, w] }) }] }]}>
              <LinearGradient colors={[colors.shimmerClear, colors.shimmer, colors.shimmerClear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
          ) : null}
        </View>
      ))}
      {slow ? (
        <View style={styles.slow}>
          <Scene kind="sprout" width={96} />
          <Txt variant="small" tone="textMuted" align="center">{t('state.slow')}</Txt>
        </View>
      ) : null}
    </View>
  );
}

function Message({ scene, icon, perk, wind, title, body, children }: { scene?: SceneKind; icon?: IconName; perk?: boolean; wind?: boolean; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={styles.msg}>
      {scene ? <Scene kind={scene} perk={perk} wind={wind} /> : icon ? <View style={styles.iconWrap}><Icon name={icon} size={28} tone="accentText" /></View> : null}
      <Txt variant="h2" align="center">{title}</Txt>
      <Txt tone="textMuted" align="center">{body}</Txt>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

/**
 * Nothing here yet: a sprout in its pot with a breeze passing now and then (a seed tray for an empty garden). `icon` is kept for callers; the
 * scene carries the mood, the words carry the meaning.
 */
export function EmptyState({ title, body, action, scene = 'sprout', compact = false, icon }: { title: string; body: string; action?: { label: string; onPress: () => void }; icon?: IconName; scene?: SceneKind; compact?: boolean }) {
  // Compact: a small card for an empty list inside a page that has more above it (a room with no posts yet),
  // so the empty part never pushes past a pinned button.
  if (compact) {
    return (
      <View style={styles.compact} accessible accessibilityLabel={`${title}. ${body}`} testID="empty-compact">
        <Icon name={icon ?? 'seedling'} size={20} tone="accentText" />
        <Txt variant="bodyStrong" align="center">{title}</Txt>
        <Txt variant="small" tone="textMuted" align="center">{body}</Txt>
        {action ? <Button style={styles.centered} label={action.label} variant="secondary" onPress={action.onPress} /> : null}
      </View>
    );
  }
  return (
    <Message scene={scene} wind={scene === 'sprout'} title={title} body={body}>
      {action ? <Button style={styles.centered} label={action.label} onPress={action.onPress} /> : null}
    </Message>
  );
}

/**
 * One place that turns any service failure into the right message and next step: a sprout under glass for a
 * paused account, a cloud when offline, and a drooping sprout that perks up while you try again.
 */
export function ErrorState({ failure, onRetry }: { failure: ServiceFailure; onRetry: () => void }) {
  const t = useT();
  const [perk, setPerk] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const retry = () => {
    setPerk(true);
    if (timer.current) clearTimeout(timer.current);
    // Still here after a moment means it did not work: the sprout droops again.
    timer.current = setTimeout(() => setPerk(false), 1800);
    onRetry();
  };
  if (failure.kind === 'suspended') {
    return <Message scene="paused" title={t('state.paused.title')} body={failure.message} />;
  }
  if (failure.kind === 'maintenance') return <MaintenanceState onRetry={onRetry} />;
  if (failure.kind === 'offline') {
    return (
      <Message scene="offline" title={t('state.offline.title')} body={t('state.offline.body')}>
        <Button style={styles.centered} label={t('common.retry')} variant="secondary" onPress={onRetry} />
      </Message>
    );
  }
  return (
    <Message scene="wilted" perk={perk} title={t('state.error.title')} body={t('state.error.body')}>
      {failure.retryable ? <Button style={styles.centered} label={t('common.retry')} onPress={retry} /> : null}
    </Message>
  );
}

/** The end of a maintenance window as a clock time ("10:45 pm"), or null when the console gave none. */
function useMaintenanceEnd(): string | null {
  const until = useAppStatusStore((s) => s.maintenance.until);
  return until ? formatClock(istHhmm(until)) : null;
}

/** A page that cannot load during maintenance: calm, with when it ends; snaps keep working from the queue. */
function MaintenanceState({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  const end = useMaintenanceEnd();
  return (
    <Message scene="sprout" title={t('mt.title')} body={end ? t('mt.body', { time: end }) : t('mt.bodyNoTime')}>
      <Button style={styles.centered} label={t('common.retry')} variant="secondary" onPress={onRetry} />
    </Message>
  );
}

/** The line at the top of every screen during a maintenance window (S54). */
export function MaintenanceBanner() {
  const t = useT();
  const end = useMaintenanceEnd();
  return (
    <View style={styles.banner} accessibilityRole="alert" testID="maintenance-banner">
      <SmoothFill {...WARN} />
      <Icon name="settings-outline" size={18} tone="warningText" />
      <Txt variant="small" tone="warningText" style={styles.flex}>{end ? t('mt.banner', { time: end }) : t('mt.bannerNoTime')}</Txt>
    </View>
  );
}

export function OfflineBanner() {
  const t = useT();
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <SmoothFill {...WARN} />
      <Icon name="cloud-offline-outline" size={18} tone="warningText" />
      <Txt variant="small" tone="warningText" style={styles.flex}>{t('state.offline.banner')}</Txt>
    </View>
  );
}

/**
 * A tappable notice at the top of a page: amber for something about to be lost (streak at risk), green for good
 * news. One per page at most.
 */
/**
 * A subtle one-line strip with a × (the weather banner on My Garden, founder 2 Jan 2027): it says one thing and
 * goes when closed. Not tappable itself, so it never pulls the grower away from the garden.
 */
export function NoteStrip({ icon, text, onClose, closeLabel, testID }: {
  icon: IconName; text: string; onClose: () => void; closeLabel: string; testID?: string;
}) {
  return (
    <View style={styles.strip} testID={testID} accessibilityLiveRegion="polite">
      <SmoothFill {...WARN} />
      <Icon name={icon} size={18} tone="warningText" />
      <Txt variant="small" tone="warningText" numberOfLines={2} style={styles.flex}>{text}</Txt>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} hitSlop={10} testID={testID ? `${testID}-close` : undefined} style={({ pressed }) => [styles.stripClose, pressed && styles.pressed]}>
        <Icon name="close" size={16} tone="warningText" />
      </Pressable>
    </View>
  );
}

export function Banner({ tone = 'warning', icon, title, body, onPress, actionLabel }: {
  tone?: 'warning' | 'accent'; icon: IconName; title: string; body: string; onPress?: () => void; actionLabel?: string;
}) {
  const warn = tone === 'warning';
  const content = (
    <>
      <View style={[styles.bannerIcon, { backgroundColor: warn ? colors.warning : colors.accent }]}><Icon name={icon} size={18} tone="textOnAccent" /></View>
      <View style={styles.flex}>
        <Txt variant="bodyStrong" tone={warn ? 'warningText' : 'accentText'}>{title}</Txt>
        <Txt variant="small" tone={warn ? 'warningText' : 'text'}>{body}</Txt>
      </View>
      {onPress ? <Icon name="chevron-forward" size={20} tone={warn ? 'warningText' : 'accentText'} /> : null}
    </>
  );
  const box = [styles.bannerBox];
  const fill = <SmoothFill {...(warn ? WARN : NOTE)} />;
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} accessibilityHint={actionLabel} style={({ pressed }) => [...box, pressed && styles.pressed]}>
      {fill}
      {content}
    </Pressable>
  ) : (
    <View style={box} accessible accessibilityRole="alert" accessibilityLabel={`${title}. ${body}`}>{fill}{content}</View>
  );
}

export function PermissionState({ kind }: { kind: 'camera' }) {
  const t = useT();
  return (
    <Message icon={kind === 'camera' ? 'camera-outline' : 'lock-closed-outline'} title={t('state.permission.camera.title')} body={t('state.permission.camera.body')}>
      <Button style={styles.centered} label={t('state.permission.openSettings')} onPress={() => { Linking.openSettings().catch(() => undefined); }} />
    </Message>
  );
}

const styles = StyleSheet.create({
  compact: { alignItems: 'center', gap: 6, paddingVertical: space.lg, paddingHorizontal: space.lg, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  stack: { gap: space.md },
  skel: { ...smoothBox(SKEL), overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  slow: { alignItems: 'center', gap: space.xs, paddingTop: space.sm },
  msg: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg, paddingHorizontal: space.md },
  iconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  banner: { ...smoothBox(WARN), flexDirection: 'row', gap: space.xs, alignItems: 'flex-start', padding: space.sm },
  flex: { flex: 1 },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: space.xs, paddingTop: space.xs },
  centered: { alignSelf: 'center' },
  strip: { ...smoothBox(WARN), flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingLeft: space.md, paddingRight: space.xxs },
  stripClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  bannerBox: { ...smoothBox(NOTE), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
  bannerIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
