import { router } from 'expo-router';
import Constants from 'expo-constants';
import { levelFor } from '@nel/shared';
import { useMe, failureOf } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { ImpactBlock } from '../../src/features/watch/Extras';
import { Card, ErrorState, GroupRow, ListGroup, LoadingState, Pill, ProgressBar, Row, Screen, Section, StatTile, Txt } from '../../src/ui';

export default function ProfileScreen() {
  const t = useT();
  const me = useMe();
  return (
    <Screen nav="menu" title={t('tab.profile')} onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      {me.isPending ? <LoadingState rows={2} /> : null}
      {me.isError ? <ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /> : null}
      {me.data ? (() => {
        const lv = levelFor(me.data.xp);
        return (
          <>
            <Card>
              <Txt variant="h2">{me.data.nickname}</Txt>
              <Row>
                <Pill label={me.data.city} icon="location-outline" />
                <Pill label={me.data.role === 'grower' ? 'Grower' : 'Watcher'} tone="accent" />
              </Row>
            </Card>
            <Row gap={12}>
              <StatTile label="Level" value={String(lv.n)} unit={lv.name} />
              <StatTile label="XP" value={String(me.data.xp)} unit="xp" tone="tinted" />
            </Row>
            <Card>
              <Txt variant="small" tone="textMuted">{lv.nextAt ? `${lv.nextAt - me.data.xp} XP to level ${lv.n + 1}` : 'Top level reached'}</Txt>
              <ProgressBar value={lv.progress} tone="dark" label="Progress to next level" />
            </Card>
            {/* Your impact as a watcher (PRD 6.4): moved here from Watch, where it competed with the feed. */}
            <Section title={t('impact.title')}>
              <ImpactBlock inset={false} />
            </Section>
          </>
        );
      })() : null}

      <Section title="Staging tools">
        <ListGroup>
          <GroupRow icon="color-palette-outline" label="Component gallery" sub="Every building block of the design system, in all its states." accessibilityLabel="Component gallery" onPress={() => router.push('/gallery')} />
          <GroupRow icon="options-outline" label="Preview controls" sub="Switch sample data to loading, empty, error, offline or paused. Change language, Large text and Lite mode." accessibilityLabel="Preview controls" onPress={() => router.push('/dev')} />
          <GroupRow icon="sparkles-outline" label="Sprout+" sub="Plans, the free trial and what it adds." accessibilityLabel="Sprout+" onPress={() => router.push('/plus')} />
        </ListGroup>
      </Section>
      <Txt variant="caption" tone="textFaint" align="center">Nel staging {Constants.expoConfig?.version ?? ''}</Txt>
    </Screen>
  );
}
