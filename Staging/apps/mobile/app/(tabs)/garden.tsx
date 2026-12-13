import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { getPlant, type Grow, type GrowStatus } from '@nel/shared';
import { useGarden, useMe, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { Button, Card, EmptyState, ErrorState, LoadingState, Pill, PlantPhoto, ProgressBar, Row, Screen, Section, StatTile, StreakBars, Txt, type PillTone } from '../../src/ui';

const STATUS: Record<GrowStatus, { label: string; tone: PillTone }> = {
  snap_today: { label: 'Snap today', tone: 'today' },
  done_today: { label: 'Done today', tone: 'accent' },
  at_risk: { label: 'Streak at risk', tone: 'warning' },
  ready_to_harvest: { label: 'Ready to harvest', tone: 'accent' },
  paused: { label: 'Paused', tone: 'neutral' },
  harvested: { label: 'Harvested', tone: 'dark' },
  failed: { label: 'Learning log', tone: 'danger' },
};

function GrowCard({ grow }: { grow: Grow }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const plant = getPlant(grow.plantId);
  const status = STATUS[grow.status];
  const needsSnap = grow.status === 'snap_today' || grow.status === 'at_risk';
  return (
    <Card padded={false} accessibilityLabel={plant.name[locale]}>
      <PlantPhoto label={`${plant.name[locale]} photo`}>
        <Row>
          <Pill label={status.label} tone={status.tone} />
          <Txt variant="small" tone="textMuted">{t('common.dayOf', { n: grow.day, total: grow.totalDays })}</Txt>
        </Row>
      </PlantPhoto>
      <View style={styles.body}>
        <Txt variant="h2">{plant.name[locale]}</Txt>
        <ProgressBar value={grow.day / grow.totalDays} label={t('common.dayOf', { n: grow.day, total: grow.totalDays })} />
        <Txt tone="textMuted">Next: {grow.nextTask}</Txt>
        {needsSnap ? (
          <Button label={t('garden.snapNow')} icon="camera" full onPress={() => router.push('/camera')} />
        ) : (
          <Button label="See plant" variant="secondary" full onPress={() => useToast.getState().show('The plant hub arrives in Phase 3')} />
        )}
      </View>
    </Card>
  );
}

export default function GardenScreen() {
  const t = useT();
  const me = useMe();
  const garden = useGarden();
  const refresh = () => { me.refetch(); garden.refetch(); };

  return (
    <Screen title={t('tab.garden')} onRefresh={refresh} refreshing={garden.isRefetching}>
      {me.data ? (
        <Row gap={12}>
          <StatTile label={t('garden.streak')} value={String(me.data.streak.current)} unit="days" delta={{ text: `best ${me.data.streak.longest}`, up: true }} />
          <StatTile label="Freezes" value={String(me.data.streak.freezes)} unit="left" tone="tinted" />
        </Row>
      ) : null}

      {garden.isPending ? <LoadingState /> : null}
      {garden.isError ? <ErrorState failure={failureOf(garden.error)} onRetry={refresh} /> : null}
      {garden.data && garden.data.length === 0 ? (
        <EmptyState title={t('state.empty.garden.title')} body={t('state.empty.garden.body')} action={{ label: 'Start a plant', onPress: () => useToast.getState().show('Start a plant arrives in Phase 3') }} />
      ) : null}
      {garden.data?.map((g) => <GrowCard key={g.id} grow={g} />)}

      {garden.data && garden.data.length > 0 ? (
        <Section title="This week">
          <Card>
            <StreakBars values={[1, 1, 0, 1, 1, 1, 1]} label="Check-ins this week: 6 of 7 days" />
            <Txt variant="small" tone="textMuted">6 of 7 days. Sample data.</Txt>
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 10 },
});
