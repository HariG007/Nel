import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Linking, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import type { ServiceFailure } from '../services';

/** Skeleton blocks. They pulse gently, and stay still in Lite mode. */
export function LoadingState({ rows = 3 }: { rows?: number }) {
  const lite = usePrefs((s) => s.lite);
  const t = useT();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (lite) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [lite, pulse]);
  return (
    <View accessibilityLabel={t('state.loading')} accessibilityRole="progressbar" style={styles.stack}>
      {Array.from({ length: rows }, (_, i) => (
        <Animated.View key={i} style={[styles.skel, { opacity: lite ? 0.7 : pulse, height: i === 0 ? 180 : 88 }]} />
      ))}
    </View>
  );
}

function Message({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={styles.msg}>
      <View style={styles.iconWrap}><Icon name={icon} size={28} tone="accentText" /></View>
      <Txt variant="h2" align="center">{title}</Txt>
      <Txt tone="textMuted" align="center">{body}</Txt>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

export function EmptyState({ title, body, action, icon = 'leaf-outline' }: { title: string; body: string; action?: { label: string; onPress: () => void }; icon?: IconName }) {
  return (
    <Message icon={icon} title={title} body={body}>
      {action ? <Button style={styles.centered} label={action.label} onPress={action.onPress} /> : null}
    </Message>
  );
}

/** One place that turns any service failure into the right message and next step. */
export function ErrorState({ failure, onRetry }: { failure: ServiceFailure; onRetry: () => void }) {
  const t = useT();
  if (failure.kind === 'suspended') {
    return <Message icon="pause-circle-outline" title="Account paused" body={failure.message} />;
  }
  if (failure.kind === 'offline') {
    return (
      <Message icon="cloud-offline-outline" title="You are offline" body="We will load this when you are back online. Snaps you take are saved on this phone.">
        <Button style={styles.centered} label={t('common.retry')} variant="secondary" onPress={onRetry} />
      </Message>
    );
  }
  return (
    <Message icon="alert-circle-outline" title={t('state.error.title')} body={t('state.error.body')}>
      {failure.retryable ? <Button style={styles.centered} label={t('common.retry')} onPress={onRetry} /> : null}
    </Message>
  );
}

export function OfflineBanner() {
  const t = useT();
  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Icon name="cloud-offline-outline" size={18} tone="warningText" />
      <Txt variant="small" tone="warningText" style={styles.flex}>{t('state.offline.banner')}</Txt>
    </View>
  );
}

/**
 * A tappable notice at the top of a page: amber for something about to be lost (streak at risk), green for good
 * news. One per page at most.
 */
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
  const box = [styles.bannerBox, { backgroundColor: warn ? colors.warningSoft : colors.accentSoft }];
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`} accessibilityHint={actionLabel} style={({ pressed }) => [...box, pressed && styles.pressed]}>
      {content}
    </Pressable>
  ) : (
    <View style={box} accessible accessibilityRole="alert" accessibilityLabel={`${title}. ${body}`}>{content}</View>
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
  stack: { gap: space.md },
  skel: { borderRadius: radius.lg, backgroundColor: colors.border },
  msg: { alignItems: 'center', gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.md },
  iconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start', backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: space.sm },
  flex: { flex: 1 },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: space.xs, paddingTop: space.xs },
  centered: { alignSelf: 'center' },
  bannerBox: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, padding: space.sm },
  bannerIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
