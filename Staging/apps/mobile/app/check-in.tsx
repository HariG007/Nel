import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import {
  canTapStage, celebrate, color as colors, expectedStage, formatClock, getPlant, hashSeed, istDayKey, MILESTONES, radius, space,
  STAGE_TAPS, streakMilestone, themeIndexFor,
  type CheckInOutcome, type CountedSnap, type MessageKey, type MilestoneKey, type Stage,
} from '@nel/shared';
import { failureOf, useConsents, useSetStage, useSettings } from '../src/services';
import { useCheckIn } from '../src/state/checkin';
import { useSplashPreview } from '../src/state/splashPreview';
import { snapKey, useSnapSends } from '../src/state/snapSends';
import { useQueue } from '../src/state/queue';
import { shortDay, weekdayShort } from '../src/lib/dates';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { askNotificationPermission, scheduleDailyReminder } from '../src/lib/notifications';
import { AskPanel, Button, Chip, DetailRows, FlowScreen, Icon, MilestoneCard, Note, Row, StreakSplash, Txt, type IconName } from '../src/ui';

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
 * S31: what happened to the snap (PRD 5.1 to 5.3, 13, 16.3, 16.4). Counted snaps show the plant's daily voice,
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
  const today = istDayKey(new Date());
  const showAsk = !!c && !c.late && consents.data?.notifications === true
    && (notif.state === 'unasked' || (notif.state === 'later' && notif.day !== today));

  const body =
    outcome.kind === 'soft_pass' ? outcome.hint
    : outcome.kind === 'review' ? outcome.message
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
      toast(t('res.stage.saved'));
      return;
    }
    setStage.mutate({ growId: last.growId, stage: s }, {
      onSuccess: (r) => {
        if (r.milestone === 'first_leaves') setLeaves(true);
        toast(t('res.stage.saved'));
      },
      onError: (e) => { setLocalStage(before); toast(failureOf(e).message); },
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

  const xpRows: Array<{ icon: IconName; label: string; text: string }> = [];
  if (c) {
    xpRows.push({ icon: 'flame', label: t('res.row.streak'), text: t('res.streak', { n: c.streak }) });
    xpRows.push({
      icon: c.morning ? 'sunny' : 'sparkles',
      label: t('res.row.xp'),
      text: c.xp > 0 ? (c.morning ? t('res.row.xpMorning', { n: c.xp }) : t('res.row.xpSnap', { n: c.xp })) : t('res.row.xpNone'),
    });
    if (c.bonusXp > 0) xpRows.push({ icon: 'star', label: t('res.row.bonus'), text: t('res.row.bonusText', { n: c.bonusXp, d: c.streak }) });
    if (c.milestoneXp > 0 && c.milestone) xpRows.push({ icon: 'trophy', label: t('res.row.milestone'), text: t('res.row.milestoneXp', { n: c.milestoneXp, name: t(`ms.${c.milestone}` as MessageKey) }) });
    if (c.credits > 0) xpRows.push({ icon: 'wallet-outline', label: t('res.row.credits'), text: t('res.row.creditsText', { n: c.credits }) });
  }

  const seed = hashSeed(`${last.growId}:${today}`);
  const story = c ? splashStory(c, plant, t, locale) : null;
  const splashWeek = c ? c.week.map((d) => ({
    key: d.day, label: weekdayShort(d.day, locale), state: d.state, today: d.today,
    a11y: `${shortDay(d.day, locale)}: ${t(`cel.cell.${d.state}` as MessageKey)}`,
  })) : [];

  return (
    <View style={styles.root}>
    <FlowScreen
      top={
        <View>
        <View style={styles.photo} accessible accessibilityLabel={t('res.yourSnap')}>
          {last.photoUri && !lite ? (
            <Image source={{ uri: last.photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.center]}><Icon name="camera-outline" size={36} tone="accentText" /></View>
          )}
          {c ? (
            <View style={[styles.badge, styles.badgeOk]}><Icon name="shield-checkmark" size={16} tone="textOnAccent" /><Txt variant="smallStrong" tone="textOnAccent">{t('res.dayCounted', { n: c.plantDay })}</Txt></View>
          ) : outcome.kind === 'review' || outcome.kind === 'queued' ? (
            <View style={[styles.badge, styles.badgeWait]}>
              <Icon name={outcome.kind === 'review' ? 'time-outline' : 'cloud-offline-outline'} size={16} tone="warningText" />
              <Txt variant="smallStrong" tone="warningText">{outcome.kind === 'review' ? t('res.badge.review') : t('res.badge.queued')}</Txt>
            </View>
          ) : null}
        </View>
        {c && !c.late ? <SendPill count={sends[snapKey(last.growId, today)] ?? 0} onPress={() => router.push({ pathname: '/send/[growId]', params: { growId: last.growId, day: today } })} /> : null}
        </View>
      }
      title={title}
      body={body}
      footer={
        outcome.kind === 'rejected' && outcome.reason !== 'already_today' ? (
          <>
            <Button label={t('res.retake')} icon="camera" size="lg" full onPress={retake} />
            <Button label={t('res.mistake')} variant="ghost" full onPress={() => toast(t('res.mistakeSent'))} />
          </>
        ) : outcome.kind === 'queued' ? (
          <>
            <Button label={t('queue.see')} icon="cloud-offline-outline" size="lg" full onPress={() => router.replace('/queue')} />
            <Button label={t('common.done')} variant="ghost" size="lg" full onPress={toGarden} />
          </>
        ) : (
          <>
            {harvestReady ? (
              <Button label={t('res.harvestNow')} icon="content-cut" size="lg" full onPress={() => router.replace({ pathname: '/harvest/[id]', params: { id: last.growId } })} />
            ) : null}
            {next ? (
              <Button label={t('res.next', { plant: getPlant(next.plantId).name[locale] })} icon="camera" size="lg" full variant={harvestReady ? 'secondary' : 'primary'} onPress={() => router.replace({ pathname: '/camera', params: { growId: next.growId } })} />
            ) : null}
            <Button label={t('common.done')} variant={next || harvestReady ? 'ghost' : 'primary'} size="lg" full onPress={toGarden} />
          </>
        )
      }
    >
      {c && c.caption ? (
        <View style={styles.voice} accessible accessibilityLabel={`${plant}, ${t('common.day', { n: c.plantDay })}: ${c.caption}`}>
          <Txt variant="bodyStrong">{`“${c.caption}”`}</Txt>
          <Txt variant="small" tone="textMuted">{`${plant} · ${t('common.day', { n: c.plantDay })}`}</Txt>
        </View>
      ) : null}
      {c?.late ? <Note icon="cloud-offline-outline">{t('res.late')}</Note> : null}

      {milestone ? (
        <MilestoneCard
          key={milestone}
          icon={MILESTONE_ICON[milestone]}
          title={t(`ms.${milestone}` as MessageKey)}
          body={`${t(`ms.${milestone}.tip` as MessageKey)}${MILESTONES[milestone].badge ? ` ${t('ms.badge')}` : ''}`}
          foot={t('ms.cheer')}
        />
      ) : null}

      {xpRows.length ? <DetailRows items={xpRows} /> : null}

      {tip ? <Note icon="bulb-outline">{`${t(`cam.issue.${tip}` as MessageKey)}. ${t(`cam.issue.${tip}.body` as MessageKey)}`}</Note> : null}

      {showAsk && !denied ? (
        <AskPanel icon="bell-outline" title={t('notif.ask.title')} body={t('notif.ask.body', { time: formatClock(reminderTime) })}>
          <Button label={t('notif.ask.allow')} loading={asking} onPress={() => { allow().catch(() => setAsking(false)); }} />
          <Button label={t('notif.ask.later')} variant="ghost" onPress={() => setNotif({ state: 'later', day: today })} />
        </AskPanel>
      ) : null}
      {denied ? <Note icon="bell-outline">{t('notif.denied')}</Note> : null}

      {stageable ? (
        <View style={styles.stage}>
          <Txt variant="h3">{t('res.stage.title')}</Txt>
          <Txt variant="small" tone="textMuted">{t('res.stage.body')}</Txt>
          <Row wrap gap={space.xs}>
            {STAGE_TAPS.map((s) => (
              <Chip key={s} label={t(`stage.${s}` as MessageKey)} selected={stage === s} onPress={() => pick(s)} />
            ))}
          </Row>
          {suggested !== 'sown' ? <Txt variant="small" tone="textMuted">{t('res.stage.hint', { plant, stage: t(`stage.${suggested}` as MessageKey), n: last.day })}</Txt> : null}
        </View>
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

/** Send this snap to people (PRD 7.14): a glass pill on the photo; after sending it says to how many. */
function SendPill({ count, onPress }: { count: number; onPress: () => void }) {
  const t = useT();
  const label = count ? (count === 1 ? t('sn.sentCountOne') : t('sn.sentCount', { count })) : t('sn.send');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}. ${t('sn.sendA11y')}` : t('sn.sendA11y')}
      hitSlop={8}
      testID="send-snap"
      style={({ pressed }) => [styles.send, pressed && styles.sendPressed]}
    >
      <Icon name={count ? 'checkmark' : 'send-outline'} size={16} tone="textOnPrimary" />
      <Txt variant="smallStrong" tone="textOnPrimary">{label}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  send: {
    position: 'absolute', right: space.sm, top: space.sm, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36,
    paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.scrim,
  },
  sendPressed: { transform: [{ scale: 0.97 }] },
  photo: { aspectRatio: 4 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.accentSoft },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', left: space.sm, bottom: space.sm, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 },
  badgeOk: { backgroundColor: colors.accent },
  badgeWait: { backgroundColor: colors.warningSoft },
  voice: { gap: 2, borderLeftWidth: 3, borderLeftColor: colors.accent, paddingLeft: space.sm },
  stage: { gap: space.xs },
});
