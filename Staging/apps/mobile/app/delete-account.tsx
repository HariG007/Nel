import { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  alternativeFor, color as colors, deleteWordOk, eraseOn, istDayKey, LEAVE_REASONS, radius, space,
  type LeaveAlternative, type LeaveReason,
} from '@nel/shared';
import { failureOf, useDeleteAccount, useSetPrivacy } from '../src/services';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { shortDay } from '../src/lib/dates';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import { useKnownMe } from '../src/features/account/knownMe';
import { forgetOnThisPhone } from '../src/features/account/leave';
import { Button, ChoiceGroup, ChoiceRow, FlowScreen, GroupRow, Icon, ListGroup, Reveal, Scene, TextField, Txt, type IconName } from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';

const ALT_CARD: SmoothSpec = { radius: radius.md, fill: colors.accentSoft };

const STEPS = 4;
const COMMENT_MAX = 500;

type Step = 1 | 2 | 3 | 4 | 'bye';

const ALT: Record<Exclude<LeaveAlternative, null>, { icon: IconName; action: boolean }> = {
  pause: { icon: 'pause-circle-outline', action: true },
  quiet: { icon: 'bell-outline', action: false },
  private: { icon: 'lock-closed-outline', action: true },
  watch: { icon: 'eye-outline', action: true },
};

/**
 * Delete account (PRD 16.1, 28a), four calm steps opened from Profile:
 *   1. what leaves with the account, in the person's own numbers;
 *   2. why (optional), with one gentler way to get what that reason wants;
 *   3. type DELETE;
 *   4. the last word, with the day it is erased.
 * "Keep my garden" is always the easy button. The account pauses at once and is erased after 7 days; signing in
 * before then brings it back. Needs the network (the server must record it); a paused account can still do it.
 */
export default function DeleteAccount() {
  const t = useT();
  const qc = useQueryClient();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const { me, known } = useKnownMe();
  const del = useDeleteAccount();
  const privacy = useSetPrivacy();
  const [step, setStep] = useState<Step>(1);
  const [reason, setReason] = useState<LeaveReason | null>(null);
  const [comment, setComment] = useState('');
  const [word, setWord] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [dueOn, setDueOn] = useState<string | null>(null);
  const busy = useRef(false);

  const keep = () => { tapFeedback('light', lite); router.back(); };
  const leaveNow = () => forgetOnThisPhone(qc);
  const back = () => {
    setProblem(null);
    if (step === 'bye') leaveNow();
    else if (step === 1) router.back();
    else setStep((step - 1) as Step);
  };

  // Android Back walks the steps; after deleting it closes like the button does.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  });

  const confirm = async () => {
    if (busy.current || !deleteWordOk(word)) return;
    busy.current = true;
    setProblem(null);
    tapFeedback('medium', lite);
    try {
      const r = await del.mutateAsync({ reason, comment: comment.trim().slice(0, COMMENT_MAX) });
      setDueOn(r.dueOn);
      setStep('bye');
    } catch (e) {
      const f = failureOf(e);
      setProblem(f.kind === 'offline' || f.kind === 'network' ? t('del.offline') : t('del.failed'));
    } finally {
      busy.current = false;
    }
  };

  const stepInfo = (n: number) => ({ n, total: STEPS, label: t('del.step', { n }) });
  const keepButton = <Button label={t('del.keep')} onPress={keep} full size="lg" icon="seedling-outline" />;

  if (step === 'bye') {
    return (
      <FlowScreen
        title={t('del.bye.title')}
        body={t('del.bye.body', { date: shortDay(dueOn ?? eraseOn(istDayKey(new Date())), locale) })}
        top={<View style={styles.scene}><Scene kind="tray" width={176} /></View>}
        footer={<Button label={t('del.bye.close')} onPress={leaveNow} full size="lg" variant="secondary" />}
      />
    );
  }

  if (step === 1) {
    const plants = me.plantsGrown ?? 0;
    const longest = me.streak?.longest ?? 0;
    const badges = me.badges?.length ?? 0;
    const credits = me.credits ?? 0;
    const lines: Array<{ icon: IconName; text: string }> = known
      ? [
          { icon: 'plant-outline', text: plants === 1 ? t('del.s1.plantOne') : plants > 1 ? t('del.s1.plants', { count: plants }) : t('del.s1.plantsAny') },
          ...(longest > 0 ? [{ icon: 'flame-outline' as const, text: t('del.s1.streak', { count: longest }) }] : []),
          ...(badges > 0 ? [{ icon: 'medal' as const, text: badges === 1 ? t('del.s1.badgeOne') : t('del.s1.badges', { count: badges }) }] : []),
          { icon: 'wallet-outline', text: credits > 0 ? t('del.s1.credits', { count: credits }) : t('del.s1.boards') },
          { icon: 'heart-outline', text: t('del.s1.cheers') },
        ]
      : [
          { icon: 'plant-outline', text: t('del.s1.plantsAny') },
          { icon: 'flame-outline', text: t('del.s1.streakAny') },
          { icon: 'wallet-outline', text: t('del.s1.creditsAny') },
          { icon: 'heart-outline', text: t('del.s1.cheers') },
        ];
    return (
      <FlowScreen
        step={stepInfo(1)}
        onBack={back}
        backLabel={t('common.back')}
        title={t('del.s1.title')}
        body={me.nickname ? t('del.s1.bodyName', { name: me.nickname }) : t('del.s1.body')}
        top={<View style={styles.scene}><Scene kind="sprout" width={150} /></View>}
        footer={
          <>
            {keepButton}
            <Button label={t('del.continue')} onPress={() => { selectFeedback(lite); setStep(2); }} variant="ghost" full />
          </>
        }
      >
        <ListGroup>
          {lines.map((l, i) => (
            <Reveal key={l.text} delay={i * 70}>
              <GroupRow icon={l.icon} label={l.text} />
            </Reveal>
          ))}
        </ListGroup>
      </FlowScreen>
    );
  }

  if (step === 2) {
    const alt = alternativeFor(reason);
    const altInfo = alt ? ALT[alt] : null;
    const runAlt = () => {
      if (!alt) return;
      tapFeedback('light', lite);
      if (alt === 'pause') router.replace('/streak');
      else if (alt === 'watch') { if (router.canDismiss()) router.dismissAll(); router.navigate('/watch'); }
      else if (alt === 'private') privacy.mutate('private');
    };
    const privateOn = alt === 'private' && (privacy.isSuccess || me.privacy === 'private');
    return (
      <FlowScreen
        step={stepInfo(2)}
        onBack={back}
        backLabel={t('common.back')}
        title={t('del.s2.title')}
        body={t('del.s2.body')}
        footer={
          <>
            {keepButton}
            <Button label={t('del.continue')} onPress={() => { selectFeedback(lite); setStep(3); }} variant="ghost" full />
          </>
        }
      >
        <ChoiceGroup>
          {LEAVE_REASONS.map((r) => (
            <ChoiceRow key={r} label={t(`del.reason.${r}`)} selected={reason === r} onPress={() => { selectFeedback(lite); setReason(reason === r ? null : r); privacy.reset(); }} />
          ))}
        </ChoiceGroup>
        {alt && altInfo ? (
          <Reveal key={alt}>
            <View style={styles.alt} testID="leave-alternative">
              <SmoothFill {...ALT_CARD} />
              <View style={styles.altHead}>
                <View style={styles.altIcon}><Icon name={altInfo.icon} size={20} tone="accentText" /></View>
                <View style={styles.flex}>
                  <Txt variant="bodyStrong">{t(`del.alt.${alt}.title`)}</Txt>
                  <Txt variant="small" tone="textMuted">{t(`del.alt.${alt}.body`)}</Txt>
                </View>
              </View>
              {privateOn ? (
                <View style={styles.done} accessibilityLiveRegion="polite">
                  <Icon name="checkmark-circle" size={18} tone="accentText" />
                  <Txt variant="smallStrong" tone="accentText">{t('del.private.done')}</Txt>
                </View>
              ) : altInfo.action ? (
                <Button label={t(`del.alt.${alt as 'pause' | 'private' | 'watch'}.action`)} onPress={runAlt} variant="secondary" loading={privacy.isPending} />
              ) : null}
              {privacy.isError ? <Txt variant="small" tone="danger">{t('del.failed')}</Txt> : null}
            </View>
          </Reveal>
        ) : null}
        <TextField
          label={t('del.comment')}
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={COMMENT_MAX}
          counter={comment.length > COMMENT_MAX * 0.8 ? `${comment.length} / ${COMMENT_MAX}` : undefined}
        />
      </FlowScreen>
    );
  }

  if (step === 3) {
    const ok = deleteWordOk(word);
    return (
      <FlowScreen
        step={stepInfo(3)}
        onBack={back}
        backLabel={t('common.back')}
        title={t('del.s3.title')}
        body={t('del.s3.body')}
        footer={
          <>
            {keepButton}
            <Button label={t('del.continue')} onPress={() => { selectFeedback(lite); setStep(4); }} variant="ghost" full disabled={!ok} />
          </>
        }
      >
        <TextField
          label={t('del.s3.label')}
          value={word}
          onChangeText={(v) => setWord(v.slice(0, 12))}
          placeholder="DELETE"
          autoCapitalize="characters"
          autoComplete="off"
          returnKeyType="next"
          onSubmitEditing={() => { if (ok) setStep(4); }}
          testID="delete-word"
        />
      </FlowScreen>
    );
  }

  // Step 4: the last word.
  const due = shortDay(eraseOn(istDayKey(new Date())), locale);
  return (
    <FlowScreen
      step={stepInfo(4)}
      onBack={back}
      backLabel={t('common.back')}
      title={t('del.s4.title')}
      body={t('del.s4.body', { date: due })}
      footer={
        <>
          {problem ? (
            <View style={styles.problem} accessibilityLiveRegion="polite">
              <Icon name="alert-circle-outline" size={16} tone="danger" />
              <Txt variant="small" tone="danger" style={styles.flex}>{problem}</Txt>
            </View>
          ) : null}
          {keepButton}
          <Button label={t('del.s4.confirm')} onPress={confirm} variant="danger" full loading={del.isPending} disabled={!deleteWordOk(word)} />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scene: { alignItems: 'center', paddingTop: space.sm },
  list: { gap: space.xs },
  alt: { ...smoothBox(ALT_CARD), gap: space.sm, padding: space.md },
  altHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  altIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  problem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
