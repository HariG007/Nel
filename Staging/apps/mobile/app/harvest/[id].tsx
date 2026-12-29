import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { color as colors, getPlant, harvestGate, harvestTips, HARVEST_AMOUNTS, istDayKey, radius, space, type HarvestAmount, type MessageKey } from '@nel/shared';
import { failureOf, useGrow, useHarvest } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { usePrefs, useToast } from '../../src/state/prefs';
import { plantPhoto } from '../../src/lib/photos';
import { Button, ChoiceRow, DetailRows, EmptyState, ErrorState, FlowSection, LoadingState, Note, Pill, Screen, Txt, LargeTitle } from '../../src/ui';
import { useLocalPhoto } from '../../src/features/journal/local';

/**
 * S23 Harvest (PRD 5.4): today's counted snap is the final photo, then how to cut and store, how much came off,
 * and Harvest now. Opens on the plant's earliest harvest day with no penalty; never while paused.
 */
export default function Harvest() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const growId = id ?? '';
  const grow = useGrow(growId);
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const harvest = useHarvest();
  const [amount, setAmount] = useState<HarvestAmount | null>(null);
  const g = grow.data;
  const today = istDayKey(new Date());
  // Today's snap from the journal on this phone (daily photos never reach the server).
  const localToday = useLocalPhoto(growId, { day: today });
  const gate = g ? harvestGate(g, today) : null;

  // A plant harvested already (another device, or Back after harvesting) goes straight to its harvest.
  useEffect(() => {
    if (g?.status === 'harvested') router.replace({ pathname: '/harvested/[id]', params: { id: g.id } });
  }, [g?.status, g?.id]);

  const header = <Stack.Screen options={{ title: t('harvest.title') }} />;
  if (grow.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (grow.isError || !g) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(grow.error)} onRetry={() => grow.refetch()} /></Screen></>;
  }
  const plant = getPlant(g.plantId);
  const name = plant.name[locale];
  const back = { label: t('queue.back'), onPress: () => (router.canGoBack() ? router.back() : router.replace('/garden')) };
  if (gate === 'ended') {
    return <>{header}<Screen withTabBar={false} underHeader><EmptyState icon="book-outline" title={t('harvest.ended.title')} body={t('harvest.ended.body')} action={back} /></Screen></>;
  }
  if (gate === 'too_early') {
    return <>{header}<Screen withTabBar={false} underHeader><EmptyState icon="seedling-outline" title={t('harvest.tooEarly.title')} body={t('harvest.tooEarly.body', { n: plant.cycle.min })} action={back} /></Screen></>;
  }
  if (gate === 'paused') {
    return <>{header}<Screen withTabBar={false} underHeader><EmptyState icon="airplane" title={t('harvest.paused.title')} body={t('harvest.paused.body')} action={{ label: t('hub.resume'), onPress: () => router.push('/streak') }} /></Screen></>;
  }

  const snapped = gate === 'ok';
  const todayPhoto = localToday ?? g.days.find((d) => d.outcome === 'today' || d.date === today)?.photoUrl ?? null;
  const tips = harvestTips(g.plantId);
  const submit = () => {
    if (!amount) return;
    harvest.mutate({ growId: g.id, amount }, {
      onSuccess: (r) => router.replace({ pathname: '/harvested/[id]', params: { id: r.growId } }),
      onError: (e) => toast(failureOf(e).message),
    });
  };

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader>
        <View style={styles.intro}>
          <LargeTitle text={t('harvest.ready', { plant: name })} />
          <Txt tone="textMuted">{t('harvest.readyBody', { n: g.day, total: g.totalDays })}</Txt>
        </View>

        <FlowSection title={t('harvest.snap')}>
          {snapped ? (
            <>
              {!lite ? (
                <View style={styles.photo} accessible accessibilityRole="image" accessibilityLabel={t('harvest.snapDone')}>
                  <Image source={todayPhoto ? { uri: todayPhoto } : plantPhoto(g.plantId)} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
                </View>
              ) : null}
              <Note icon="checkmark-circle">{t('harvest.snapDone')}</Note>
            </>
          ) : (
            <>
              <Note icon="camera-outline">{t('harvest.snapNeeded')}</Note>
              <Button label={t('harvest.snapBtn')} icon="camera" onPress={() => router.push({ pathname: '/camera', params: { growId: g.id } })} />
            </>
          )}
        </FlowSection>

        <FlowSection title={t('harvest.tips')} action={<Pill label={t('hub.feed.draft')} tone="warning" />}>
          <DetailRows
            items={[
              { icon: 'content-cut', label: t('harvest.cut'), text: tips.cut },
              { icon: 'water-outline', label: t('harvest.store'), text: tips.store },
              { icon: 'time-outline', label: t('harvest.eat'), text: tips.eat },
            ]}
          />
          <Txt variant="small" tone="textMuted">{t('harvest.tipsDraft')}</Txt>
        </FlowSection>

        <FlowSection title={t('harvest.amount')}>
          <View style={styles.choices} accessibilityRole="radiogroup">
            {HARVEST_AMOUNTS.map((a) => (
              <ChoiceRow key={a} label={t(`harvest.amount.${a}` as MessageKey)} selected={amount === a} onPress={() => setAmount(a)} />
            ))}
          </View>
        </FlowSection>

        <View style={styles.cta}>
          <Button label={t('harvest.now')} icon="content-cut" size="lg" full disabled={!snapped || !amount} loading={harvest.isPending} onPress={submit} />
          {snapped && !amount ? <Txt variant="small" tone="textMuted" align="center">{t('harvest.pickAmount')}</Txt> : null}
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xxs },
  photo: { aspectRatio: 16 / 10, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.accentSoft },
  choices: { gap: space.xs },
  cta: { gap: space.xs, marginTop: space.xs },
});
