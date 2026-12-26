import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useCompleteOnboarding, failureOf } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import type { AreaInput } from '@nel/shared';
import { useSession, type OnboardingDraft } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { finishOnboarding, resumeRoute } from '../../src/features/onboarding/flow';
import { storyText } from '../../src/features/onboarding/story';
import { Button, FlowScreen, Scene, Txt } from '../../src/ui';

/**
 * Last step: sends everything collected in first launch in one go, then opens the app. Growers see the
 * first-snap intro (S08); watchers land on Watch with suggested growers (PRD 3.3). Errors keep the answers and offer retry.
 */
export default function FinishScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const draft = useSession((s) => s.draft);
  const complete = useCompleteOnboarding();
  const ready =
    !!draft.dob && !!draft.nickname && draft.termsAccepted && !!draft.consents && !!draft.area && !!draft.picks &&
    draft.picks.every((id) => !!draft.plans?.[id]) && !!draft.reminders;
  const grower = !!draft.consents?.camera && !!draft.picks?.length;

  /** The typed pincode when we still have it (this session), otherwise the city label. */
  const areaInput = (a: OnboardingDraft['area']): AreaInput =>
    !a || a.source === 'skip' || !a.city ? { kind: 'skip' } : a.source === 'pincode' && a.pincode ? { kind: 'pincode', pincode: a.pincode } : { kind: a.source === 'gps' ? 'gps' : 'city', city: a.city };

  const run = () => {
    if (!ready || !draft.dob || !draft.consents || !draft.reminders) return;
    const r = draft.reminders;
    complete.mutate(
      {
        input: {
          locale,
          dob: draft.dob,
          nickname: draft.nickname,
          consents: draft.consents,
          reminderTime: r.time,
          role: grower ? 'grower' : 'watcher',
          ...(draft.mascot ? { mascot: draft.mascot } : {}),
          // Say hello, written in the app language now. Growers only, and only when something was picked:
          // skipping leaves the story empty.
          ...(grower && (draft.story?.who || draft.story?.why) ? { intro: storyText(t, locale, draft.story ?? null, draft.area?.city ?? null, draft.picks) } : {}),
        },
        privacy: draft.sharePhotos ? 'public' : 'private',
        area: areaInput(draft.area),
        settings: {
          reminderTime: r.time,
          digestTime: r.time,
          quietHours: r.quiet,
          eveningCare: r.evening,
          notify: { care: r.care, social: r.digest, harvest: true, sos: false, polls: true },
        },
        picks: grower
          ? (draft.picks ?? []).map((plantId) => {
              const plan = draft.plans?.[plantId];
              return { plantId, mode: plan?.mode ?? 'today', since: plan?.since, fertiliser: plan?.fertiliser };
            })
          : [],
      },
      { onSuccess: () => finishOnboarding(grower ? '/first-snap' : '/watch') },
    );
  };

  useEffect(() => {
    run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <Redirect href={resumeRoute(draft)} />;

  const error = complete.isError ? failureOf(complete.error) : null;
  return (
    <FlowScreen
      watermark={t('onb.wm.ready')}
      title={error ? t('err.generic') : t('onb.finish.title')}
      body={error ? (error.kind === 'offline' ? t('err.offline') : error.message) : t('onb.finish.body')}
      footer={error ? <Button label={t('common.retry')} size="lg" full onPress={run} /> : undefined}
    >
      {error ? null : (
        <View style={styles.wait}>
          <Scene kind="sprout" width={160} />
          <Txt variant="small" tone="textMuted">{draft.nickname}</Txt>
        </View>
      )}
    </FlowScreen>
  );
}

const styles = StyleSheet.create({ wait: { gap: 12, alignItems: 'center' } });
