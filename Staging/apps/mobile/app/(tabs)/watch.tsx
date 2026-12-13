import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getPlant, type FeedItem } from '@nel/shared';
import { useFeed, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { Button, Card, EmptyState, ErrorState, LoadingState, PlantPhoto, Row, Screen, Segmented, Txt } from '../../src/ui';

type Tab = 'today' | 'following' | 'nearby' | 'discover';

const BAND: Record<FeedItem['distanceBand'], string> = {
  same_city: 'Same city',
  within_10km: 'Within 10 km',
  within_25km: 'Within 25 km',
};

function FeedCard({ item }: { item: FeedItem }) {
  const locale = usePrefs((s) => s.locale);
  const plant = getPlant(item.plantId);
  return (
    <Card padded={false}>
      <PlantPhoto height={220} label={`${item.growerNickname}'s ${plant.name[locale]}`}>
        <Txt variant="bodyStrong">{item.growerNickname}</Txt>
        {/* City and distance band only. Exact location is never shown (PRD 15.7). */}
        <Txt variant="small" tone="textMuted">{item.city} · {BAND[item.distanceBand]}</Txt>
      </PlantPhoto>
      <View style={styles.body}>
        <Row>
          <Txt variant="h3" style={styles.flex}>{plant.name[locale]}</Txt>
          <Txt variant="small" tone="textMuted">Day {item.day} of {item.totalDays}</Txt>
        </Row>
        <Txt variant="h3" tone="accentText" style={styles.voice}>"{item.caption}"</Txt>
        <Row>
          <Button label={`Cheer · ${item.cheers}`} icon="sparkles-outline" variant="secondary" onPress={() => useToast.getState().show('Cheers arrive in Phase 4')} />
          <Button label="Guess harvest" variant="ghost" onPress={() => useToast.getState().show('Predictions arrive in Phase 4')} />
        </Row>
      </View>
    </Card>
  );
}

export default function WatchScreen() {
  const t = useT();
  const [tab, setTab] = useState<Tab>('today');
  const feed = useFeed(tab);
  return (
    <Screen title={t('tab.watch')} subtitle="Today's Sprouts near you" onRefresh={() => feed.refetch()} refreshing={feed.isRefetching}>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[{ key: 'today', label: 'Today' }, { key: 'following', label: 'Following' }, { key: 'nearby', label: 'Nearby' }, { key: 'discover', label: 'Discover' }]}
      />
      {feed.isPending ? <LoadingState /> : null}
      {feed.isError ? <ErrorState failure={failureOf(feed.error)} onRetry={() => feed.refetch()} /> : null}
      {feed.data && feed.data.length === 0 ? <EmptyState icon="eye-outline" title="No sprouts yet today" body="Growers near you usually post by 10 AM. Check Discover to find growers to follow." /> : null}
      {feed.data?.map((f) => <FeedCard key={f.id} item={f} />)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 10 },
  flex: { flex: 1 },
  voice: { fontStyle: 'italic' },
});
