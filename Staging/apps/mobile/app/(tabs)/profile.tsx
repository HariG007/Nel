import { router } from 'expo-router';
import Constants from 'expo-constants';
import { levelFor } from '@nel/shared';
import { useMe, failureOf } from '../../src/services';
import { useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { Card, ErrorState, Icon, LoadingState, Pill, ProgressBar, Row, Screen, Section, StatTile, Txt, type IconName } from '../../src/ui';

function LinkRow({ icon, title, body, onPress }: { icon: IconName; title: string; body: string; onPress: () => void }) {
  return (
    <Card tone="outline" onPress={onPress} accessibilityLabel={title}>
      <Row>
        <Icon name={icon} />
        <Txt variant="bodyStrong" style={{ flex: 1 }}>{title}</Txt>
        <Icon name="chevron-forward" tone="textMuted" />
      </Row>
      <Txt variant="small" tone="textMuted">{body}</Txt>
    </Card>
  );
}

export default function ProfileScreen() {
  const t = useT();
  const me = useMe();
  return (
    <Screen title={t('tab.profile')} onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      {me.isPending ? <LoadingState rows={2} /> : null}
      {me.isError ? <ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /> : null}
      {me.data ? (() => {
        const lv = levelFor(me.data.xp);
        return (
          <>
            <Card>
              <Txt variant="h1">{me.data.nickname}</Txt>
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
          </>
        );
      })() : null}

      <Section title="Staging tools">
        <LinkRow icon="color-palette-outline" title="Component gallery" body="Every building block of the design system, in all its states." onPress={() => router.push('/gallery')} />
        <LinkRow icon="options-outline" title="Preview controls" body="Switch sample data to loading, empty, error, offline or paused. Change language, Large text and Lite mode." onPress={() => router.push('/dev')} />
        <LinkRow icon="sparkles-outline" title="Sprout+" body="Plans screen arrives in Phase 5." onPress={() => useToast.getState().show('Sprout+ arrives in Phase 5')} />
      </Section>
      <Txt variant="caption" tone="textFaint" align="center">Nel staging {Constants.expoConfig?.version ?? ''}</Txt>
    </Screen>
  );
}
