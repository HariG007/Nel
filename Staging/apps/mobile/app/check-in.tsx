import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import {
  canTapStage, celebrate, expectedStage, formatClock, getPlant, hashSeed, istDayKey, MILESTONES,
  STAGE_TAPS, streakMilestone, themeIndexFor,
  type CheckInOutcome, type CountedSnap, type MessageKey, type MilestoneKey, type Stage,
} from '@nel/shared';
import { failureOf, useConsents, useSetStage, useSettings, useSnapTargets } from '../src/services';
import { useCheckIn } from '../src/state/checkin';
import { useSplashPreview } from '../src/state/splashPreview';
import { snapKey, useSnapSends } from '../src/state/snapSends';
import { useQueue } from '../src/state/queue';
import { shortDay, weekdayShort } from '../src/lib/dates';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { askNotificationPermission, scheduleDailyReminder } from '../src/lib/notifications';
import { AskPanel, Button, FlowScreen, Note, StreakSplash, type IconName } from '../src/ui';
import { OutcomeCard, ResultNote, SnapPhoto, StageCard, type ResultTone } from '../src/features/checkin/ResultParts';

const TITLE: Record<CheckInOutcome['kind'], MessageKey> = {
  pass: 'res.pass', soft_pass: 'res.soft', review: 'res.review', rejected: 'res.rejected', queued: 'res.queued',
};

const MILESTONE_ICON: Record<MilestoneKey, IconName> = {
  first_sprout: 'seedling', streak_5: 'flame', week_warrior: 'trophy', first_leaves: 'leaf', harvest_window: 'content-cut',
};

/** Back to the garden, closing the camera stack. */
function toGarden() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/garden');
}

const counted = (o: CheckInOutcome): (CountedSnap & { kind: 'pass' | 'soft_pass' }) | null => (o.kind === 'pass' || o.kind === 'soft_pass' ? o : null);

/**
 * S31: what happened to the snap (PRD 5.1 to 5.3, 13, 16.3, 16.4). Counted snaps show
 * the streak and what the XP was for, any milestone (badge, tip, cheer prompt) and the optional Stage tap.
 * Review keeps the streak on hold; a retake explains the one fix; queued snaps wait on the phone (S55).
 * After the first counted snap, the one-time notification ask (PRD 9.3).
 */
export default function CheckInResultScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const notif = usePrefs((s) => s.notif);
  const setNotif = usePrefs((s) => s.setNotif);
  const toast = useToast((s) => s.show);
  const last = useCheckIn((s) => s.last);
  const setStage = useSetStage();
  const consents = useConsents();
  const settings = useSettings();
  const [stage, setLocalStage] = useState<Stage | null>(null);
  const [leaves, setLeaves] = useState(false); // first true leaves, reached from the stage tap
  const [asking, setAsking] = useState(false);
  const [denied, setDenied] = useState(false);
  const sends = useSnapSends((s) => s.sent);
  const dayKey = istDayKey(new Date());
  const lastGrow = useCheckIn((s) => s.last?.growId ?? '');
  const targets = useSnapTargets(lastGrow, dayKey);
  const themeOffset = useSplashPreview((s) => s.offset);
  // Every counted snap opens the streak splash (late snaps from the offline queue were celebrated nowhere live,
  // so they go straight to the result). Decided once, so a re-render never shows it again.
  const [splash, setSplash] = useState(() => {
    const o = useCheckIn.getState().last?.outcome;
    return !!o && (o.kind === 'pass' || o.kind === 'soft_pass') && !o.late;
  });

  if (!last) return <Redirect href="/garden" />;
  const { outcome } = last;
  const plant = getPlant(last.plantId).name[locale];
  const suggested = expectedStage(last.plantId, last.day);
  const c = counted(outcome);
  const milestone: MilestoneKey | null = c?.milestone ?? (leaves ? 'first_leaves' : null);
  const reminderTime = settings.data?.reminderTime ?? '07:30';
  const today = dayKey;
  const showAsk = !!c && !c.late && consents.data?.notifications === true
    && (notif.state === 'unasked' || (notif.state === 'later' && notif.day !== today));

  const body =
    outcome.kind === 'review' ? outcome.message
    : outcome.kind === 'rejected' ? outcome.hint
    : outcome.kind === 'queued' ? t('res.queued.body', { h: outcome.expiresInHours })
    : undefined;
  const title = outcome.kind === 'rejected' && outcome.reason === 'already_today' ? t('res.already') : t(TITLE[outcome.kind]);
  const tip = outcome.kind === 'pass' ? last.advice[0] : undefined;
  const stageable = canTapStage(outcome.kind);

  const pick = (s: Stage) => {
    const before = stage;
    setLocalStage(s);
    if (outcome.kind === 'queued' && last.queueId) {
      useQueue.getState().setStage(last.queueId, s); // sent with the snap when it uploads
      toast(t('res.stage.saved'), 'done');
      return;
    }
    setStage.mutate({ growId: last.growId, stage: s }, {
      onSuccess: (r) => {
        if (r.milestone === 'first_leaves') setLeaves(true);
        toast(t('res.stage.saved'), 'done');
      },
      onError: (e) => { setLocalStage(before); toast(failureOf(e).message, 'problem'); },
    });
  };

  const allow = async () => {
    setAsking(true);
    const r = await askNotificationPermission();
    setAsking(false);
    if (r === 'granted') {
      setNotif({ state: 'granted', day: today });
      await scheduleDailyReminder(reminderTime, t('notif.daily.title'), t('notif.daily.body'));
      toast(t('notif.on', { time: formatClock(reminderTime) }));
    } else {
      setNotif({ state: 'denied', day: today });
      setDenied(true);
    }
  };

  const retake = () => router.replace({ pathname: '/camera', params: { growId: last.growId } });
  const next = last.next;
  // A counted snap on or after the earliest harvest day is the final photo: offer Harvest now (PRD 5.4).
  const harvestReady = !!c && c.plantDay >= getPlant(last.plantId).cycle.min;

  const seed = hashSeed(`${last.growId}:${today}`);
  const story = c ? splashStory(c, plant, t, locale) : null;
  const splashWeek = c ? c.week.map((d) => ({
    key: d.day, label: weekdayShort(d.day, locale), state: d.state, today: d.today,
    a11y: `${shortDay(d.day, locale)}: ${t(`cel.cell.${d.state}` as MessageKey)}`,
  })) : [];

  // What the snap did, in one card: counted (with what it earned), being checked, retake, already today, or queued.
  const outcomeCard = ((): { tone: ResultTone; icon: IconName; title: string; body?: string; earned?: Array<{ icon: IconName; text: string }>; link?: { icon: IconName; label: string; onPress: () => void } } => {
    if (c) {
      const earned: Array<{ icon: IconName; text: string }> = [];
      if (milestone) earned.push({ icon: 'flame', text: t('res.streak', { n: c.streak }) });
      earned.push(c.xp > 0
        ? { icon: c.morning ? 'sunny' : 'sparkles', text: c.morning ? `${t('res.xp', { n: c.xp })} · ${t('res.morning')}` : t('res.xp', { n: c.xp }) }
        : { icon: 'sparkles', text: t('res.row.xpNone') });
      if (c.bonusXp > 0) earned.push({ icon: 'star', text: t('res.bonus', { n: c.bonusXp }) });
      if (c.milestoneXp > 0 && c.milestone) earned.push({ icon: 'trophy', text: t('res.row.milestoneXp', { n: c.milestoneXp, name: t(`ms.${c.milestone}` as MessageKey) }) });
      else if (milestone && MILESTONES[milestone].badge) earned.push({ icon: 'trophy', text: t('res.newBadge') });
      if (c.credits > 0) earned.push({ icon: 'wallet-outline', text: t('res.row.creditsText', { n: c.credits }) });
      // A streak milestone can go to the feed as a collage of this plant's journal (founder, 29 Dec 2026).
      const link = c.story.kind === 'grow' && streakMilestone(c.streak)
        ? { icon: 'share-up-outline' as const, label: t('res.shareMilestone', { n: c.streak }), onPress: () => router.push({ pathname: '/post/[growId]', params: { growId: last.growId } }) }
        : undefined;
      return milestone
        ? { tone: 'ok', icon: MILESTONE_ICON[milestone], title: t(`ms.${milestone}` as MessageKey), body: t(`ms.${milestone}.tip` as MessageKey), earned, link }
        : { tone: 'ok', icon: 'flame', title: t('res.streak', { n: c.streak }), body: title, earned, link };
    }
    if (outcome.kind === 'review') return { tone: 'wait', icon: 'time-outline', title, body };
    if (outcome.kind === 'queued') return { tone: 'wait', icon: 'cloud-offline-outline', title, body };
    if (outcome.kind === 'rejected' && outcome.reason === 'already_today') return { tone: 'quiet', icon: 'checkmark', title, body };
    return { tone: 'bad', icon: 'refresh', title, body };
  })();

  const badge: { tone: ResultTone; icon: IconName; text: string } | null =
    c ? { tone: 'ok', icon: 'shield-checkmark', text: t('res.dayCounted', { n: c.plantDay }) }
    : outcome.kind === 'review' ? { tone: 'wait', icon: 'time-outline', text: t('res.badge.review') }
    : outcome.kind === 'queued' ? { tone: 'wait', icon: 'cloud-offline-outline', text: t('res.badge.queued') }
    : outcome.kind === 'rejected' && outcome.reason === 'already_today' ? { tone: 'quiet', icon: 'checkmark', text: t('res.badge.already') }
    : outcome.kind === 'rejected' ? { tone: 'bad', icon: 'alert-circle-outline', text: t('res.badge.rejected') }
    : null;

  const people = (targets.data?.people ?? []).map((p) => p.nickname).filter((n) => n.trim().length > 0);
  const send = c && !c.late ? {
    people,
    sent: sends[snapKey(last.growId, today)] ?? 0,
    loading: targets.isPending,
    onPress: () => router.push({ pathname: '/send/[growId]', params: { growId: last.growId, day: today } }),
  } : null;

  const doneButton = (primary: boolean) => <Button label={t('common.done')} variant={primary ? 'primary' : 'ghost'} size="lg" full onPress={toGarden} />;

  return (
    <View style={styles.root}>
    <FlowScreen
      top={<SnapPhoto uri={last.photoUri && !lite ? last.photoUri : null} badge={badge} send={send} />}
      footer={
        outcome.kind === 'rejected' && outcome.reason !== 'already_today' ? (
          <>
            <Button label={t('res.retake')} icon="camera" size="lg" full onPress={retake} />
            <Button label={t('res.mistake')} variant="ghost" full onPress={() => toast(t('res.mistakeSent'), 'done')} />
          </>
        ) : outcome.kind === 'queued' ? (
          <>
            <Button label={t('queue.see')} icon="cloud-offline-outline" size="lg" full onPress={() => router.replace('/queue')} />
            {doneButton(false)}
          </>
        ) : harvestReady ? (
          // Harvest day: two actions only (founder, 1 Jan 2027). The next plant waits on the garden.
          <>
            <Button label={t('res.harvestNow')} icon="content-cut" size="lg" full onPress={() => router.replace({ pathname: '/harvest/[id]', params: { id: last.growId } })} />
            {doneButton(false)}
          </>
        ) : next ? (
          <>
            <Button label={t('res.next', { plant: getPlant(next.plantId).name[locale] })} icon="camera" size="lg" full onPress={() => router.replace({ pathname: '/camera', params: { growId: next.growId } })} />
            {doneButton(false)}
          </>
        ) : doneButton(true)
      }
    >
      <OutcomeCard {...outcomeCard} testID="result-card" />

      {c?.late ? <ResultNote icon="cloud-offline-outline">{t('res.late')}</ResultNote> : null}
      {outcome.kind === 'soft_pass' && outcome.hint ? <ResultNote icon="bulb-outline">{outcome.hint}</ResultNote> : null}
      {tip ? <ResultNote icon="bulb-outline">{`${t(`cam.issue.${tip}` as MessageKey)}. ${t(`cam.issue.${tip}.body` as MessageKey)}`}</ResultNote> : null}

      {showAsk && !denied ? (
        <AskPanel icon="bell-outline" title={t('notif.ask.title')} body={t('notif.ask.body', { time: formatClock(reminderTime) })}>
          <Button label={t('notif.ask.allow')} loading={asking} onPress={() => { allow().catch(() => setAsking(false)); }} />
          <Button label={t('notif.ask.later')} variant="ghost" onPress={() => setNotif({ state: 'later', day: today })} />
        </AskPanel>
      ) : null}
      {denied ? <Note icon="bell-outline">{t('notif.denied')}</Note> : null}

      {stageable ? (
        <StageCard
          taps={STAGE_TAPS}
          picked={stage}
          onPick={pick}
          hint={suggested !== 'sown' ? t('res.stage.hint', { plant, stage: t(`stage.${suggested}` as MessageKey), n: last.day }) : null}
        />
      ) : null}
    </FlowScreen>
    {splash && c && story ? (
      <StreakSplash
        streak={c.streak}
        from={story.from}
        title={story.title}
        body={story.body}
        note={story.note}
        cta={t('cel.cta')}
        week={splashWeek}
        a11y={`${story.title} ${story.body}`}
        seed={seed}
        theme={celebrate.themes[(themeIndexFor(today, celebrate.themes.length) + themeOffset) % celebrate.themes.length] ?? celebrate.themes[0]}
        confetti={story.confetti}
        onClose={() => setSplash(false)}
      />
    ) : null}
    </View>
  );
}

type T = ReturnType<typeof useT>;

/**
 * What the splash says for each way a snap can move the streak (domain/celebrate.ts streakStory): the number it
 * counts up from, the title, one line, an optional chip and how much confetti. Kind words when a streak ended.
 */
function splashStory(c: CountedSnap, plant: string, t: T, locale: Parameters<typeof shortDay>[1]): {
  from: number; title: string; body: string; note: { icon: 'snow' | 'sparkles' | 'airplane'; text: string } | null; confetti: number;
} {
  const n = c.streak;
  const bonus = c.bonusXp > 0 ? { icon: 'sparkles' as const, text: t('cel.bonus', { n: c.bonusXp }) } : null;
  const s = c.story;
  switch (s.kind) {
    case 'start':
      return { from: 0, title: t('cel.first'), body: t('cel.body'), note: null, confetti: 64 };
    case 'grow': {
      const m = streakMilestone(n);
      return { from: n - 1, title: t('cel.title', { n }), body: m ? t(`cel.ms.${m}` as MessageKey) : t('cel.body'), note: bonus, confetti: m ? 90 : 64 };
    }
    case 'saved':
      return {
        from: n - 1,
        title: t('cel.title', { n }),
        body: c.freezesLeft > 1 ? t('cel.savedBody', { n: c.freezesLeft }) : c.freezesLeft === 1 ? t('cel.savedBodyOne') : t('cel.savedBodyNone'),
        note: { icon: 'snow', text: s.frozen.length === 1 ? t('cel.saved', { day: shortDay(s.frozen[0]!, locale) }) : t('cel.savedMany', { n: s.frozen.length }) },
        confetti: 64,
      };
    case 'restart':
      return {
        from: 0,
        title: t('cel.restart'),
        body: s.lost > 0 && s.endedOn ? t('cel.restartBody', { lost: s.lost, day: shortDay(s.endedOn, locale) }) : t('cel.restartPlain'),
        note: s.comeback ? { icon: 'sparkles', text: t('cel.comeback') } : c.longest > 1 ? { icon: 'sparkles', text: t('cel.best', { n: c.longest }) } : null,
        confetti: 40,
      };
    case 'back':
      return { from: n - 1, title: t('cel.back'), body: t('cel.backBody', { n }), note: { icon: 'airplane', text: t('cel.backNote', { n: s.days }) }, confetti: 64 };
    case 'again':
      return { from: n, title: t('cel.again', { plant }), body: t('cel.againBody', { n }), note: null, confetti: 36 };
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
