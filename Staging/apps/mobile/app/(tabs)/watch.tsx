import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getPlant, type FeedItem } from '@nel/shared';
import { useFeed, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { Button, Card, EmptyState, ErrorState, LoadingState, MetaChip, PlantPhoto, ProgressBar, Row, Screen, Segmented, Txt } from '../../src/ui';

type Tab = 'today' | 'following' | 'nearby' | 'discover';

const BAND: Record<FeedItem['distanceBand'], string> = {
  same_city: 'Same city',
  within_10km: 'Within 10 km',
  within_25km: 'Within 25 km',
};

const later = (what: string) => () => useToast.getState().show(`${what} arrive in Phase 4`);

function FeedCard({ item }: { item: FeedItem }) {
  const locale = usePrefs((s) => s.locale);
  const plant = getPlant(item.plantId);
  const left = Math.max(0, item.totalDays - item.day);
  return (
    <Card padded={false}>
      <PlantPhoto source={plantPhoto(item.plantId)} height={240} label={`${item.growerNickname}'s ${plant.name[locale]}`}>
        <Txt variant="bodyStrong">{item.growerNickname}</Txt>
        {/* City and distance band only. Exact location is never shown (PRD 15.7). */}
        <Txt variant="small" tone="textMuted">{item.city} · {BAND[item.distanceBand]}</Txt>
      </PlantPhoto>
      <View style={styles.body}>
        <Txt variant="h2" numberOfLines={2}>{plant.name[locale]}</Txt>
        <Row wrap gap={6}>
          <MetaChip icon="calendar-outline" label={`Day ${item.day} of ${item.totalDays}`} />
          <MetaChip icon="sparkles-outline" label={`${item.cheers} cheers`} />
          <MetaChip icon="location-outline" label={item.city} />
        </Row>
        <Card tone="tinted" style={styles.harvest}>
          <Row>
            <Txt variant="bodyStrong" style={styles.flex}>{left === 0 ? 'Harvest day' : `${left} day${left === 1 ? '' : 's'} to harvest`}</Txt>
            <Txt variant="small" tone="accentText">{item.day}/{item.totalDays} days</Txt>
          </Row>
          <ProgressBar value={item.day / item.totalDays} tone="dark" label={`Day ${item.day} of ${item.totalDays}`} />
        </Card>
        <Txt variant="h3" tone="accentText" style={styles.voice}>"{item.caption}"</Txt>
        <Row gap={8}>
          <Button label="Cheer" icon="sparkles" onPress={later('Cheers')} style={styles.flex} />
          <Button label="Guess harvest" variant="secondary" onPress={later('Predictions')} style={styles.flex} />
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
      {feed.isError ? <Card><ErrorState failure={failureOf(feed.error)} onRetry={() => feed.refetch()} /></Card> : null}
      {feed.data && feed.data.length === 0 ? <Card><EmptyState icon="eye-outline" title="No sprouts yet today" body="Growers near you usually post by 10 AM. Check Discover to find growers to follow." /></Card> : null}
      {feed.data?.map((f) => <FeedCard key={f.id} item={f} />)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  harvest: { gap: 8 },
  flex: { flex: 1 },
  voice: { fontStyle: 'italic' },
});
