import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { RepairState } from '@nel/shared';
import { failureOf, repairProgress, useFinishRepair, useStartRepair } from '../../services';
import { rewardedAds } from '../../lib/ads';
import { useT } from '../../lib/i18n';
import { successFeedback, tapFeedback } from '../../lib/haptics';
import { usePrefs, useToast } from '../../state/prefs';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Repair a broken streak (founder, 29 Dec 2026): open the session, show each rewarded video in turn, read back from the
 * server how many it verified (the reward is never trusted from the phone; the callback may lag a moment, so it is
 * read a few times), and finish once all are in. Stops quietly on a video closed early or none to show; progress
 * stays with the session, so trying again picks up where it left off. One run at a time; nothing after unmount.
 */
export function useRepairFlow(repair: RepairState) {
  const t = useT();
  const qc = useQueryClient();
  const lite = usePrefs((s) => s.lite);
  const start = useStartRepair();
  const finish = useFinishRepair();
  const [busy, setBusy] = useState<null | 'video' | 'finishing'>(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const toast = (m: string) => useToast.getState().show(m, 'problem');

  const run = async () => {
    if (running.current || repair.status !== 'available' || !repair.missedDay) return;
    running.current = true;
    setBusy('video');
    tapFeedback('light', lite);
    try {
      const session = await start.mutateAsync({ key: `repair:${repair.missedDay}` });
      let watched = (await repairProgress(session.sessionId)) ?? session.watched;
      while (alive.current && watched < session.needed) {
        const outcome = await rewardedAds.show({ sessionId: session.sessionId });
        if (outcome !== 'rewarded') {
          toast(outcome === 'closed' ? t('repair.closed') : t('repair.noVideo'));
          break;
        }
        // The server's count is the truth. It may take a moment to hear from the ad network.
        let next = watched;
        for (let i = 0; i < 4 && next <= watched; i++) {
          if (i) await wait(600);
          const n = await repairProgress(session.sessionId);
          if (n === null) { next = -1; break; }
          next = n;
        }
        if (next < 0) { toast(t('repair.gone')); break; }
        if (next <= watched) { toast(t('repair.notCounted')); break; }
        watched = next;
        qc.invalidateQueries({ queryKey: ['streakInfo'] });
      }
      if (alive.current && watched >= session.needed) {
        setBusy('finishing');
        const info = await finish.mutateAsync({ sessionId: session.sessionId, key: `repairDone:${session.sessionId}` });
        successFeedback(lite);
        useToast.getState().show(t('repair.done', { n: info.streak.current }), 'done');
      }
    } catch (e) {
      if (alive.current) toast(failureOf(e).message);
    } finally {
      running.current = false;
      if (alive.current) setBusy(null);
      qc.invalidateQueries({ queryKey: ['streakInfo'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    }
  };
  return { busy, run };
}
