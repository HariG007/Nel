import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { color as colors, space, updateGate } from '@nel/shared';
import { useQueryClient } from '@tanstack/react-query';
import { devSetVersions, useAppStatus } from '../../services';
import { useAppStatusStore } from '../../state/appStatus';
import { useQueue } from '../../state/queue';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { tapFeedback } from '../../lib/haptics';
import { openStore } from '../../lib/store';
import { Button, Note, Scene, Txt } from '../../ui';

const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

/**
 * S54 at the root (PRD 21.2): reads versions and maintenance from the console and shares them with every screen.
 * Below the minimum version it covers the app with one calm page that sends you to Google Play; Back cannot get
 * round it. With no answer (offline) nothing is blocked. Snaps waiting on the phone are named, so nobody fears
 * losing them.
 */
export function AppGate() {
  const status = useAppStatus();
  const set = useAppStatusStore((s) => s.set);
  const gate = updateGate(APP_VERSION, status.data);

  useEffect(() => {
    const d = status.data;
    set({ gate, latest: d?.latestVersion ?? null, maintenance: d?.maintenance ?? { on: false, until: null } });
  }, [gate, status.data, set]);

  useEffect(() => {
    if (gate !== 'force' || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [gate]);

  return gate === 'force' ? <ForceUpdate /> : null;
}

function ForceUpdate() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const insets = useSafeAreaInsets();
  const waiting = useQueue((s) => s.items.length);
  const qc = useQueryClient();
  const update = async () => {
    tapFeedback('light', lite);
    if (!(await openStore())) useToast.getState().show(t('up.preview'));
  };
  return (
    <View style={[StyleSheet.absoluteFill, styles.page, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.md }]} accessibilityViewIsModal testID="force-update">
      <View style={styles.body}>
        <Scene kind="sprout" width={180} wind />
        <Txt variant="h1" align="center" accessibilityRole="header">{t('up.force.title')}</Txt>
        <Txt tone="textMuted" align="center">{t('up.force.body')}</Txt>
        {waiting ? <Note icon="time-outline">{waiting === 1 ? t('up.force.queuedOne') : t('up.force.queued', { count: waiting })}</Note> : null}
      </View>
      <Button label={t('up.force.cta')} icon="download-outline" onPress={update} full size="lg" />
      {/* Staging only: the preview would otherwise stay locked behind this page. */}
      <Button label="Preview: clear the required update" variant="ghost" onPress={() => devSetVersions('0.1.0', '0.1.0', qc)} full />
      <Txt variant="caption" tone="textFaint" align="center">{`Nel ${APP_VERSION}`}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.bg, zIndex: 90, paddingHorizontal: space.lg, gap: space.md },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
});
