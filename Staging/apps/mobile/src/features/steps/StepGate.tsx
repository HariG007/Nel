/**
 * Step by step (founder, 2 Jan 2027; rules in @nel/shared steps.ts). Every section stays open; only a few actions
 * wait for a little progress. Tapping one early opens one simple sheet: a badge (what opens it), a title, one short
 * line, "Snap a plant" and "Not now". Nothing here decides anything the server does not also enforce: a server
 * refusal with code `step_locked:<action>` opens the same sheet, and a reading the app cannot parse leaves every
 * action open (the server still says no).
 */
import { useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { create } from 'zustand';
import { STEP_ACTIONS, STEP_LOCKED, newlyOpen, readSteps, space, stepLock, stepOpen, type MessageKey, type StepAction, type StepBadge, type StepProgress } from '@nel/shared';
import { failureOf, useMe } from '../../services';
import { useT } from '../../lib/i18n';
import { selectFeedback, tapFeedback } from '../../lib/haptics';
import { useSystemFlag } from '../../lib/a11y';
import { usePrefs } from '../../state/prefs';
import { useSession } from '../../state/session';
import { Button, Pill, Sheet, Txt, UnlockedCard } from '../../ui';

interface StepSheetState { action: StepAction | null; open(a: StepAction): void; close(): void }

/** The one step sheet for the whole app (mounted once, in the root layout). */
export const useStepSheet = create<StepSheetState>((set) => ({
  action: null,
  open: (action) => set({ action }),
  close: () => set({ action: null }),
}));

/** This account's steps, read tolerantly (see readSteps). */
export function useSteps(): StepProgress {
  const me = useMe();
  return readSteps(me.data);
}

/**
 * A guard for gated actions: returns true when the action may go ahead, or opens the step sheet and returns false.
 * Undoing (unfollow, taking a cheer back) should not call it.
 */
export function useStepGate(): (action: StepAction) => boolean {
  const me = useMe();
  const lite = usePrefs((s) => s.lite);
  return (action) => {
    if (stepOpen(action, readSteps(me.data))) return true;
    selectFeedback(lite);
    useStepSheet.getState().open(action);
    return false;
  };
}

/** True (and the sheet opens) when a service failure is the server's "this step is not open yet". */
export function openStepFromError(e: unknown): boolean {
  let code: string | undefined;
  try { code = failureOf(e).code; } catch { return false; }
  if (typeof code !== 'string' || !code.startsWith(`${STEP_LOCKED}:`)) return false;
  const action = code.slice(STEP_LOCKED.length + 1) as StepAction;
  if (!(STEP_ACTIONS as readonly string[]).includes(action)) return false;
  useStepSheet.getState().open(action);
  return true;
}

function badgeText(t: ReturnType<typeof useT>, b: StepBadge): string {
  switch (b.kind) {
    case 'firstSnap': return t('step.badge.firstSnap');
    case 'moreSnaps': return b.n === 1 ? t('step.badge.oneMore') : t('step.badge.more', { count: b.n });
    case 'harvest': return t('step.badge.harvest');
  }
}

/** The "now open" card after a snap opens something (cheer and follow open together, so they share one card). */
type Opened = 'social' | 'spend' | 'play' | 'board';
const OPENED: Record<StepAction, Opened> = { cheer: 'social', follow: 'social', spend: 'spend', play: 'play', board: 'board' };
const GO: Record<Opened, '/watch' | '/wallet' | '/splash' | '/leaderboards'> = { social: '/watch', spend: '/wallet', play: '/splash', board: '/leaderboards' };

/** Mount once, in the root layout; only a signed-in, onboarded account has steps. */
export function StepSheetHost() {
  const onboarded = useSession((s) => s.stage === 'onboarded');
  return onboarded ? <StepSheet /> : null;
}

/** The sheet, plus the one-time "You can … now" when a reading opens something. */
function StepSheet() {
  const t = useT();
  const me = useMe();
  const action = useStepSheet((s) => s.action);
  const close = useStepSheet((s) => s.close);
  const steps = readSteps(me.data);
  // What opened since the last reading, for this account only (a different account starts over, quietly).
  const last = useRef<{ id: string; steps: StepProgress } | null>(null);
  const [up, setUp] = useState<{ kind: Opened; n: number } | null>(null);
  const upSeq = useRef(0);
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const screenReader = useSystemFlag('screenReader');
  const insets = useSafeAreaInsets();
  const id = me.data?.id ?? null;
  useEffect(() => {
    if (!id) { last.current = null; return; }
    const before = last.current;
    last.current = { id, steps };
    if (!before || before.id !== id || before.steps.all) return;
    const opened = newlyOpen(before.steps, steps);
    if (opened.length === 0 || steps.all) return;
    // The newest step that opened; a card already showing gives way to it.
    setUp({ kind: OPENED[opened[opened.length - 1]!], n: (upSeq.current += 1) });
  }, [id, steps.all, steps.snaps, steps.harvests, steps.longestStreak]);
  // If the step opens while its sheet is up (the reading refreshed), the sheet has nothing left to say.
  const lock = action ? stepLock(action, steps) : null;
  useEffect(() => { if (action && !lock) close(); }, [action, lock, close]);
  const open = action && lock ? lock : null;
  // The last sheet stays drawn while it slides away, so the panel never empties mid-close.
  const kept = useRef(open);
  if (open) kept.current = open;
  const shown = kept.current;
  const snap = () => { close(); router.navigate('/snap'); };
  return (
    <>
    {up ? (
      <UnlockedCard
        key={up.n}
        title={t(`step.up.${up.kind}.title` as MessageKey)}
        line={t(`step.up.${up.kind}.line` as MessageKey)}
        actionLabel={t(`step.up.${up.kind}.go` as MessageKey)}
        onAction={() => router.navigate(GO[up.kind])}
        onDone={() => setUp(null)}
        onOpen={() => tapFeedback('light', lite)}
        top={insets.top}
        lite={lite}
        still={reduceMotion}
        holdMs={screenReader ? 8000 : 3600}
        testID={`step-up-${up.kind}`}
      />
    ) : null}
    <Sheet
      visible={!!open}
      onClose={close}
      title={shown ? t(`step.${shown.action}.title` as MessageKey) : ''}
      eyebrow={shown ? <Pill icon="lock-closed" label={badgeText(t, shown.badge)} /> : undefined}
    >
      {shown ? (
        <View style={styles.body} testID={`step-sheet-${shown.action}`}>
          <Txt variant="body" tone="textMuted">{t(`step.${shown.action}.body` as MessageKey)}</Txt>
          <View style={styles.actions}>
            <Button label={t('step.snap')} icon="camera" size="lg" full onPress={snap} />
            <Button label={t('step.notNow')} variant="ghost" full onPress={close} />
          </View>
        </View>
      ) : null}
    </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  // The line reads as the title's subtitle: pulled up under it.
  body: { gap: space.lg, marginTop: -space.sm },
  actions: { gap: space.xs },
});
