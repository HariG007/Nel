import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { canMove, istDayKey, space, type MoveKind } from '@nel/shared';
import { failureOf, useGrow, useMoveGrow } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { useToast } from '../../src/state/prefs';
import { Button, ChoiceRow, EmptyState, ErrorState, FlowSection, LoadingState, Note, Screen, Txt, LargeTitle } from '../../src/ui';

/**
 * S25 Move my plant (PRD 13, 16.2): twice per crop, 7 days apart. The next snap sets the new spot (no outline to
 * match) and, for a new area, re-checks the area once. Nothing finer than pass or fail is ever kept.
 */
export default function MovePlant() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const grow = useGrow(id ?? '');
  const toast = useToast((s) => s.show);
  const move = useMoveGrow();
  const [kind, setKind] = useState<MoveKind | null>(null);
  const attempt = useRef(0);
  const g = grow.data;

  const header = <Stack.Screen options={{ title: t('move.title') }} />;
  if (grow.isPending) return <>{header}<Screen withTabBar={false} underHeader title={t('move.title')}><LoadingState rows={3} /></Screen></>;
  if (grow.isError || !g) {
    return <>{header}<Screen withTabBar={false} underHeader title={t('move.title')}><ErrorState failure={failureOf(grow.error)} onRetry={() => grow.refetch()} /></Screen></>;
  }
  const check = canMove(g, istDayKey(new Date()));
  const back = { label: t('queue.back'), onPress: () => (router.canGoBack() ? router.back() : router.replace('/garden')) };
  if (!check.ok) {
    const body = check.reason === 'used' ? t('move.used') : check.reason === 'cooldown' ? t('move.cooldown', { n: check.daysLeft }) : t('harvest.ended.body');
    return <>{header}<Screen withTabBar={false} underHeader title={t('move.title')}><EmptyState icon="location-outline" title={t('move.title')} body={body} action={back} /></Screen></>;
  }

  const save = () => {
    if (!kind) return;
    attempt.current += 1;
    move.mutate({ growId: g.id, kind, key: `${g.id}:move:${g.movesUsed}:${attempt.current}` }, {
      onSuccess: () => {
        toast(t('move.saved'));
        if (router.canGoBack()) router.back();
        else router.replace({ pathname: '/plant/[id]', params: { id: g.id } });
      },
      onError: (e) => toast(failureOf(e).message),
    });
  };

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader>
        <View style={styles.intro}>
          <LargeTitle text={t('move.heading')} />
          <Txt tone="textMuted">{t('move.body')}</Txt>
        </View>
        <FlowSection title={t('move.where')}>
          <View style={styles.choices} accessibilityRole="radiogroup">
            <ChoiceRow label={t('move.spot')} sub={t('move.spotSub')} selected={kind === 'spot'} onPress={() => setKind('spot')} />
            <ChoiceRow label={t('move.area')} sub={t('move.areaSub')} selected={kind === 'area'} onPress={() => setKind('area')} />
          </View>
          <Txt variant="small" tone="textMuted">{t('move.left', { n: check.left })}</Txt>
        </FlowSection>
        <Note icon="camera-outline">{t('move.how')}</Note>
        <Note icon="shield-checkmark">{t('move.privacy')}</Note>
        <Button label={t('move.save')} icon="location-outline" size="lg" full disabled={!kind} loading={move.isPending} onPress={save} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xxs },
  choices: { gap: space.xs },
});
