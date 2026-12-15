import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getPlant, istDayKey, space, type FailResult, type PlantId } from '@nel/shared';
import { failureOf, useFailure, useStartPlant } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { usePrefs, useToast } from '../../src/state/prefs';
import { clockText, shortDay } from '../../src/lib/dates';
import { Button, DetailRows, ErrorState, FlowSection, LoadingState, MilestoneCard, NavRows, Note, Screen, Txt } from '../../src/ui';

/**
 * The learning log of a failed crop (PRD 5.5, 7.2's Learning reveal): thanks for logging it honestly, the Brave
 * Sower badge the first time, credits, what probably happened and what to try next, and a one-tap restart
 * (the same plant or an easier one). Restarting within 48 hours keeps the streak.
 */
export default function LearningLog() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const f = useFailure(id ?? '');
  const header = <Stack.Screen options={{ title: '' }} />;
  if (f.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (f.isError || !f.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(f.error)} onRetry={() => f.refetch()} /></Screen></>;
  }
  return <>{header}<Log f={f.data} /></>;
}

function Log({ f }: { f: FailResult }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const start = useStartPlant();
  const name = getPlant(f.plantId).name[locale];
  const easier = getPlant(f.easier).name[locale];
  const by = new Date(f.restartBy);
  const open = Date.now() < by.getTime();
  const window = f.streak <= 0
    ? t('learn.windowFresh')
    : open
      ? t('learn.window', { time: clockText(by.getHours(), by.getMinutes()), date: shortDay(istDayKey(by), locale), n: f.streak })
      : t('learn.windowOver');
  const toGarden = () => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/garden');
  };
  const restart = (plantId: PlantId) => {
    if (start.isPending) return;
    start.mutate({ input: { plantId, mode: 'today', restartOf: f.growId }, key: `${f.growId}:restart:${plantId}` }, {
      onSuccess: (g) => {
        toast(t('learn.started'));
        router.replace({ pathname: '/plant/[id]', params: { id: g.id } });
      },
      onError: (e) => toast(failureOf(e).message),
    });
  };

  return (
    <Screen withTabBar={false} underHeader>
      <View style={styles.intro}>
        <Txt variant="h1" accessibilityRole="header">{t('learn.title')}</Txt>
        <Txt tone="textMuted">{f.checkIns === 1 ? t('learn.bodyOne', { plant: name }) : t('learn.body', { plant: name, n: f.checkIns })}</Txt>
      </View>
      {f.badge ? <MilestoneCard icon="trophy" title={t('learn.badge.title')} body={t('learn.badge.body')} foot={t('learn.credits', { n: f.credits })} /> : null}
      {!f.badge ? <Note icon="wallet-outline">{t('learn.credits', { n: f.credits })}</Note> : null}

      <FlowSection title={t('learn.restart')}>
        <Note icon="flame">{window}</Note>
        <NavRows
          items={[
            { icon: 'seedling', label: t('learn.easier', { plant: easier }), sub: t('learn.easierSub'), onPress: () => restart(f.easier) },
            { icon: 'refresh', label: t('learn.same', { plant: name }), sub: t('learn.sameSub'), onPress: () => restart(f.plantId) },
          ]}
        />
      </FlowSection>

      <FlowSection title={t('learn.lessons')}>
        <DetailRows
          items={[
            { icon: 'help-outline', label: t('learn.what'), text: f.learning.happened },
            { icon: 'bulb-outline', label: t('learn.next'), text: f.learning.nextTime },
          ]}
        />
        <Txt variant="small" tone="textMuted">{t('doctor.draft')}</Txt>
        {locale !== 'en' ? <Note icon="info-outline">{t('doctor.englishNote')}</Note> : null}
      </FlowSection>

      <Button label={t('harvest.toGarden')} variant="secondary" size="lg" full onPress={toGarden} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xxs },
});
