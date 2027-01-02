import { useMemo } from 'react';
import { CHEER_EMOJI, CHEER_REACTIONS, isOwnPost, type CheerReaction, type MessageKey } from '@nel/shared';
import { failureOf, useCheer, useCheerState, useMe } from '../../services';
import { useT } from '../../lib/i18n';
import { useToast, type ToastKind } from '../../state/prefs';
import type { Reaction } from '../../ui';
import { openStepFromError, useStepGate } from '../steps/StepGate';

/** The five cheers, in the app language, each with its emoji (PRD 6.3, 8.4). */
export function useReactions(): Reaction[] {
  const t = useT();
  return useMemo(() => CHEER_REACTIONS.map((key) => ({ key, label: t(`watch.cheer.${key}` as MessageKey), emoji: CHEER_EMOJI[key] })), [t]);
}

/** Today's stickers by plant, and the watcher-streak progress, from the service. */
export function useCheersToday() {
  const state = useCheerState();
  const picks = useMemo(() => Object.fromEntries((state.data?.today ?? []).map((c) => [c.growId, c.reaction])) as Record<string, CheerReaction>, [state.data]);
  return { picks, progress: state.data?.progress ?? null, streak: state.data?.watcherStreak ?? null };
}

/**
 * Cheer a plant (PRD 6.3, 6.4), change today's cheer, or take it back with null (like LinkedIn, 24 Dec 2026). Quick
 * checks run first so the answer is instant; the service decides (one counted cheer per plant a day, the daily cap,
 * never your own). A cheer that goes through is quiet (founder, 30 Dec 2026): the button itself pops and bursts, like
 * Instagram and LinkedIn; only a refusal says why.
 */
export function useCheerAction() {
  const t = useT();
  const me = useMe();
  const state = useCheerState();
  const send = useCheer();
  const gate = useStepGate();
  // Resolves true when the cheer counted, false when it did not (the button then goes back).
  // `quiet`: no toast for each one (Cheer all says once what happened).
  return (item: { growId: string; growerId: string; growerNickname: string }, reaction: CheerReaction | null, opts?: { quiet?: boolean }): Promise<boolean> => new Promise((resolve) => {
    const loud = useToast.getState().show;
    const toast = (m: string, kind: ToastKind = 'note') => { if (!opts?.quiet) loud(m, kind); };
    if (me.data && isOwnPost(item.growerId, me.data.id)) { toast(t('watch.own')); resolve(false); return; }
    const had = state.data?.today.some((c) => c.growId === item.growId) ?? false;
    // A new cheer waits for the first snap (steps.ts); changing or taking back today's never does.
    if (!had && reaction !== null && !gate('cheer')) { resolve(false); return; }
    if (!had && reaction !== null && state.data && state.data.remaining <= 0) { toast(t('watch.cap')); resolve(false); return; }
    send.mutate({ growId: item.growId, growerId: item.growerId, reaction, key: `cheer:${item.growId}:${Date.now().toString(36)}` }, {
      onSuccess: () => resolve(true),
      onError: (e) => {
        resolve(false);
        if (openStepFromError(e)) return;
        const f = failureOf(e);
        // A refusal always says why, quiet or not.
        loud(f.code === 'already_today' ? t('watch.already') : f.code === 'daily_cap' ? t('watch.cap') : f.code === 'own_plant' ? t('watch.own') : f.message, 'problem');
      },
    });
  });
}

/**
 * The quick checks before a cheer shows (own plant, already cheered today, the daily cap): true when it may go,
 * otherwise false with the toast that says why. The button asks this first, so a refused cheer never flashes in.
 */
export function useCheerGuard() {
  const t = useT();
  const me = useMe();
  const state = useCheerState();
  const gate = useStepGate();
  return (item: { growId: string; growerId: string }): boolean => {
    const toast = useToast.getState().show;
    if (me.data && isOwnPost(item.growerId, me.data.id)) { toast(t('watch.own')); return false; }
    // Changing or taking back today's cheer is always fine; only a new one needs a cheer left today.
    if (state.data?.today.some((c) => c.growId === item.growId)) return true;
    if (!gate('cheer')) return false;
    if (state.data && state.data.remaining <= 0) { toast(t('watch.cap')); return false; }
    return true;
  };
}
