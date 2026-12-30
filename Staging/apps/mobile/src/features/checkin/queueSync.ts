import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { queueHoursLeft, t as translate } from '@nel/shared';
import { sendQueued } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useQueue } from '../../state/queue';

let running: Promise<SyncSummary> | null = null;

export interface SyncSummary { sent: number; offline: boolean; failed: number; expired: number }

/**
 * Sends waiting snaps one at a time, oldest first (PRD 16.3: resumable, never doubled; the key makes a resend
 * safe). Stops at the first "still offline". Snaps past 12 hours are marked too late without sending.
 * Concurrent calls share one run.
 */
export function syncQueue(): Promise<SyncSummary> {
  if (running) return running;
  running = (async () => {
    const summary: SyncSummary = { sent: 0, offline: false, failed: 0, expired: 0 };
    const store = useQueue.getState();
    const todo = [...store.items].filter((i) => i.state === 'waiting' || i.state === 'failed').sort((a, b) => a.takenAt - b.takenAt);
    const locale = usePrefs.getState().locale;
    for (const item of todo) {
      if (queueHoursLeft(item.takenAt, Date.now()) <= 0) {
        store.update(item.id, { state: 'expired', note: translate(locale, 'queue.tooLate') });
        summary.expired++;
        continue;
      }
      store.update(item.id, { state: 'sending', note: null });
      const r = await sendQueued(item).catch(() => ({ kind: 'failed' as const, message: translate(locale, 'state.error.body') }));
      if (r.kind === 'sent') {
        store.remove(item.id);
        store.markDone(item.growId);
        summary.sent++;
      } else if (r.kind === 'offline') {
        store.update(item.id, { state: 'waiting', note: null });
        summary.offline = true;
        break;
      } else if (r.kind === 'expired') {
        store.update(item.id, { state: 'expired', note: r.message });
        summary.expired++;
      } else {
        store.update(item.id, { state: 'failed', note: r.message });
        summary.failed++;
      }
    }
    return summary;
  })().finally(() => { running = null; });
  return running;
}

/**
 * Mounted once at the root: sends the queue whenever the app is online again (the preview's scenario stands in
 * for the network until NetInfo arrives with the real service) and whenever the app comes to the front.
 */
export function QueueSync() {
  const qc = useQueryClient();
  const scenario = usePrefs((s) => s.scenario);
  const pending = useQueue((s) => s.items.some((i) => i.state === 'waiting'));

  useEffect(() => {
    const run = () => {
      if (usePrefs.getState().scenario === 'offline' || !useQueue.getState().items.some((i) => i.state === 'waiting')) return;
      syncQueue().then((s) => {
        if (s.sent > 0) {
          const locale = usePrefs.getState().locale;
          useToast.getState().show(s.sent === 1 ? translate(locale, 'queue.sentOne') : translate(locale, 'queue.sentMany', { n: s.sent }), 'done');
          qc.invalidateQueries({ queryKey: ['garden'] });
          qc.invalidateQueries({ queryKey: ['me'] });
          qc.invalidateQueries({ queryKey: ['streakInfo'] });
        }
      }).catch(() => undefined);
    };
    run();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') run(); });
    return () => sub.remove();
  }, [scenario, pending, qc]);

  return null;
}
