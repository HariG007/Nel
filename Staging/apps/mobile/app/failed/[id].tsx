import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { FAIL_REASONS, getPlant, space, type FailReason, type MessageKey } from '@nel/shared';
import { SosAskSheet } from '../../src/features/sos/SosAskSheet';
import { failureOf, useFailGrow, useGrow } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { usePrefs, useToast } from '../../src/state/prefs';
import { Button, ChoiceRow, EmptyState, ErrorState, FlowSection, LoadingState, NavRows, Note, Screen, Sheet, Txt, LargeTitle } from '../../src/ui';


/**
 * S24 Crop failed (PRD 5.5): a kind ask for what went wrong, a way back to Plant Doctor or Plant SOS first, then a
 * confirmation, because ending a crop cannot be undone. The crop becomes a learning log.
 */
export default function CropFailed() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const growId = id ?? '';
  const grow = useGrow(growId);
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const failGrow = useFailGrow();
  const [reason, setReason] = useState<FailReason | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [asking, setAsking] = useState(false);
  const g = grow.data;

  // Already ended (another device, or Back after logging): go to its log or its harvest.
  useEffect(() => {
    if (g?.status === 'failed') router.replace({ pathname: '/learned/[id]', params: { id: g.id } });
  }, [g?.status, g?.id]);

  const header = <Stack.Screen options={{ title: t('hub.failed.action') }} />;
  if (grow.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (grow.isError || !g) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(grow.error)} onRetry={() => grow.refetch()} /></Screen></>;
  }
  if (g.status === 'harvested') {
    return <>{header}<Screen withTabBar={false} underHeader><EmptyState icon="trophy" title={t('harvest.ended.title')} body={t('harvest.ended.body')} action={{ label: t('queue.back'), onPress: () => router.back() }} /></Screen></>;
  }
  const name = getPlant(g.plantId).name[locale];

  const submit = () => {
    if (!reason) return;
    setConfirm(false);
    failGrow.mutate({ growId: g.id, reason }, {
      onSuccess: (r) => router.replace({ pathname: '/learned/[id]', params: { id: r.growId } }),
      onError: (e) => toast(failureOf(e).message),
    });
  };

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader>
        <View style={styles.intro}>
          <LargeTitle text={t('fail.heading')} />
          <Txt tone="textMuted">{t('fail.body')}</Txt>
        </View>
        <FlowSection title={t('fail.reason')}>
          <View style={styles.choices} accessibilityRole="radiogroup">
            {FAIL_REASONS.map((r) => (
              <ChoiceRow key={r} label={t(`fail.reason.${r}` as MessageKey)} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
        </FlowSection>
        <Note icon="flame">{t('fail.keep')}</Note>
        <FlowSection title={t('fail.first')}>
          <NavRows
            items={[
              { icon: 'medkit-outline', label: t('fail.doctor'), sub: t('fail.doctor.sub'), onPress: () => router.push({ pathname: '/doctor/[id]', params: { id: g.id } }) },
              { icon: 'people-outline', label: t('fail.sos'), sub: t('fail.sos.sub'), onPress: () => setAsking(true) },
            ]}
          />
        </FlowSection>
        <View style={styles.cta}>
          <Button label={t('fail.confirm')} variant="danger" size="lg" full disabled={!reason} loading={failGrow.isPending} onPress={() => setConfirm(true)} />
          {!reason ? <Txt variant="small" tone="textMuted" align="center">{t('fail.pick')}</Txt> : null}
        </View>
      </Screen>
      <SosAskSheet g={g} visible={asking} onClose={() => setAsking(false)} />
      <Sheet visible={confirm} onClose={() => setConfirm(false)} title={t('fail.sheet.title')}>
        <Txt tone="textMuted">{t('fail.sheet.body', { plant: name })}</Txt>
        <Button label={t('fail.sheet.yes')} variant="danger" size="lg" full onPress={submit} />
        <Button label={t('fail.sheet.no')} variant="secondary" size="lg" full onPress={() => setConfirm(false)} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xxs },
  choices: { gap: space.xs },
  cta: { gap: space.xs, marginTop: space.xs },
});
