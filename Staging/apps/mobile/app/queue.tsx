import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { color as colors, formatIstClock, getPlant, queueHoursLeft, queueRoom, radius, space, QUEUE_CAP } from '@nel/shared';
import { usePrefs, useToast } from '../src/state/prefs';
import { useQueue, type QueuedSnap } from '../src/state/queue';
import { useT } from '../src/lib/i18n';
import { plantPhoto } from '../src/lib/photos';
import { syncQueue } from '../src/features/checkin/queueSync';
import { Button, Divider, EmptyState, Icon, Note, QueueRow, Screen, Txt, type IconName } from '../src/ui';
import type { SemanticColor } from '@nel/shared';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';

const WARN: SmoothSpec = { radius: radius.md, fill: colors.warningSoft };

/**
 * S55: snaps taken offline, waiting to send (PRD 13.2, 16.3, 16.4). They send by themselves when the app is
 * online; "Send now" tries straight away. Each counts for the day it was taken if it sends within 12 hours.
 */
export default function QueueScreen() {
  const t = useT();
  const qc = useQueryClient();
  const locale = usePrefs((s) => s.locale);
  const offline = usePrefs((s) => s.scenario === 'offline');
  const toast = useToast((s) => s.show);
  const items = useQueue((s) => s.items);
  const [busy, setBusy] = useState(false);

  if (items.length === 0) {
    return (
      <Screen withTabBar={false} underHeader>
        <EmptyState icon="checkmark-circle" title={t('queue.empty.title')} body={t('queue.empty.body')} action={{ label: t('queue.back'), onPress: () => router.replace('/garden') }} />
      </Screen>
    );
  }

  const waiting = items.filter((i) => i.state !== 'expired');
  const expired = items.length - waiting.length;
  const room = queueRoom(items.length);
  const now = Date.now();

  const sendNow = async () => {
    if (offline) { toast(t('queue.offlineNow'), 'problem'); return; }
    setBusy(true);
    const s = await syncQueue().finally(() => setBusy(false));
    if (s.sent > 0) {
      toast(s.sent === 1 ? t('queue.sentOne') : t('queue.sentMany', { n: s.sent }), 'done');
      qc.invalidateQueries({ queryKey: ['garden'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    } else if (s.offline) {
      toast(t('queue.offlineNow'), 'problem');
    }
  };

  const status = (i: QueuedSnap): { icon: IconName; text: string; tone: SemanticColor } => {
    switch (i.state) {
      case 'sending': return { icon: 'refresh', text: t('queue.row.sending'), tone: 'accentText' };
      case 'failed': return { icon: 'alert-circle-outline', text: i.note ?? t('queue.row.failed'), tone: 'danger' };
      case 'expired': return { icon: 'time-outline', text: i.note ?? t('queue.row.expired'), tone: 'warningText' };
      default: return { icon: 'cloud-offline-outline', text: t('queue.row.waiting'), tone: 'textMuted' };
    }
  };

  return (
    <Screen withTabBar={false} underHeader>
      <View style={styles.head}>
        <Txt variant="h2" accessibilityRole="header">{waiting.length === 1 ? t('queue.headOne') : t('queue.head', { n: waiting.length })}</Txt>
        <Txt tone="textMuted">{t('queue.body')}</Txt>
      </View>
      {room !== 'ok' ? (
        <View style={styles.warn} accessibilityRole="alert">
          <SmoothFill {...WARN} />
          <Icon name="alert-circle-outline" size={18} tone="warningText" />
          <Txt variant="small" tone="warningText" style={styles.flex}>{room === 'full' ? t('queue.full') : t('queue.nearlyFull')} {`(${items.length}/${QUEUE_CAP})`}</Txt>
        </View>
      ) : null}

      <View>
        {items.map((i, n) => (
          <View key={i.id}>
            {n > 0 ? <Divider inset={false} /> : null}
            <QueueRow
              source={i.capture.photoUri ? { uri: i.capture.photoUri } : plantPhoto(i.plantId)}
              title={getPlant(i.plantId).name[locale]}
              sub={`${t('common.day', { n: i.day })} · ${t('queue.taken', { time: formatIstClock(new Date(i.takenAt)) })}`}
              status={status(i)}
              right={i.state === 'expired'
                ? <Button label={t('queue.remove')} variant="ghost" onPress={() => useQueue.getState().remove(i.id)} />
                : <Txt variant="caption" tone="textMuted">{t('queue.left', { h: Math.max(1, Math.ceil(queueHoursLeft(i.takenAt, now))) })}</Txt>}
            />
          </View>
        ))}
      </View>

      <Note icon="lock-closed-outline">{t('queue.private')}</Note>
      {waiting.length > 0 ? <Button label={t('queue.sendNow')} icon="refresh" size="lg" full loading={busy} onPress={() => { sendNow().catch(() => setBusy(false)); }} /> : null}
      {expired > 0 ? <Button label={t('queue.clear')} variant="secondary" full onPress={() => useQueue.getState().clearExpired()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs },
  warn: { ...smoothBox(WARN), flexDirection: 'row', gap: space.xs, alignItems: 'flex-start', padding: space.sm },
  flex: { flex: 1 },
});
