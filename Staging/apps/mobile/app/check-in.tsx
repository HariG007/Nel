import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { canTapStage, color as colors, expectedStage, getPlant, radius, space, STAGE_TAPS, type CheckInOutcome, type MessageKey, type Stage } from '@nel/shared';
import { failureOf, useSetStage } from '../src/services';
import { useCheckIn } from '../src/state/checkin';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { Button, Chip, FlowScreen, Icon, Note, Pill, Row, Txt } from '../src/ui';

const TITLE: Record<CheckInOutcome['kind'], MessageKey> = {
  pass: 'res.pass', soft_pass: 'res.soft', review: 'res.review', rejected: 'res.rejected', queued: 'res.queued',
};

/** Back to the garden, closing the camera stack. */
function toGarden() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/garden');
}

/**
 * S31: what happened to the snap, and the one optional Stage tap (PRD 5.1, 7.1). Part 9 adds milestones,
 * sharing and the offline queue; this screen already covers every outcome so the camera never dead-ends.
 */
export default function CheckInResultScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const last = useCheckIn((s) => s.last);
  const setStage = useSetStage();
  const [stage, setLocalStage] = useState<Stage | null>(null);

  if (!last) return <Redirect href="/garden" />;
  const { outcome } = last;
  const plant = getPlant(last.plantId).name[locale];
  const suggested = expectedStage(last.plantId, last.day);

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
    setStage.mutate({ growId: last.growId, stage: s }, {
      onSuccess: () => toast(t('res.stage.saved')),
      onError: (e) => { setLocalStage(before); toast(failureOf(e).message); },
    });
  };

  const retake = () => router.replace({ pathname: '/camera', params: { growId: last.growId } });
  const next = last.next;

  return (
    <FlowScreen
      top={
        <View style={styles.photo} accessible accessibilityLabel={t('res.yourSnap')}>
          {last.photoUri && !lite ? (
            <Image source={{ uri: last.photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.center]}><Icon name="camera-outline" size={36} tone="accentText" /></View>
          )}
          {outcome.kind === 'pass' || outcome.kind === 'soft_pass' ? (
            <View style={styles.badge}><Icon name="shield-checkmark" size={16} tone="textOnAccent" /><Txt variant="smallStrong" tone="textOnAccent">{t('res.dayCounted', { n: last.day })}</Txt></View>
          ) : null}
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
        ) : (
          <>
            {next ? (
              <Button label={t('res.next', { plant: getPlant(next.plantId).name[locale] })} icon="camera" size="lg" full onPress={() => router.replace({ pathname: '/camera', params: { growId: next.growId } })} />
            ) : null}
            <Button label={t('common.done')} variant={next ? 'ghost' : 'primary'} size="lg" full onPress={toGarden} />
          </>
        )
      }
    >
      {outcome.kind === 'pass' || outcome.kind === 'soft_pass' ? (
        <Row wrap gap={space.xs}>
          <Pill tone="accent" icon="flame" label={t('res.streak', { n: outcome.streak })} />
          {outcome.xp > 0 ? <Pill tone="accent" icon="sparkles" label={t('res.xp', { n: outcome.xp })} /> : null}
          {outcome.kind === 'pass' && outcome.morning ? <Pill tone="today" icon="sunny" label={t('res.morning')} /> : null}
          {outcome.kind === 'pass' && outcome.bonusXp > 0 ? <Pill tone="accent" label={t('res.bonus', { n: outcome.bonusXp })} /> : null}
          {outcome.kind === 'pass' && outcome.milestone ? <Pill tone="dark" icon="trophy" label={t('res.milestone', { name: outcome.milestone })} /> : null}
        </Row>
      ) : null}

      {tip ? <Note icon="bulb-outline">{`${t(`cam.issue.${tip}` as MessageKey)}. ${t(`cam.issue.${tip}.body` as MessageKey)}`}</Note> : null}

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
  );
}

const styles = StyleSheet.create({
  photo: { aspectRatio: 4 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.accentSoft },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', left: space.sm, bottom: space.sm, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 },
  stage: { gap: space.xs },
});
