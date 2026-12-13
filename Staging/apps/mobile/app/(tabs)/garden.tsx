import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { getPlant, plantSlots, space, type Grow, type PlantId } from '@nel/shared';
import { useGarden, useMe, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { AddTile, Avatar, Button, EmptyState, ErrorState, ListCard, ListRow, LoadingState, PhotoTile, SearchBar, SummaryCard, Card, Screen } from '../../src/ui';

/** Short category shown under each plant tile. */
const CATEGORY: Partial<Record<PlantId, string>> = {
  mustard: 'Microgreens', sunflower: 'Microgreens', methi: 'Microgreens', radish: 'Microgreens',
  moong: 'Sprouts', onion: 'Regrow', coriander: 'Herb', pudina: 'Herb', palak: 'Leafy greens', keerai: 'Leafy greens',
};

const soon = (what: string) => () => useToast.getState().show(`${what} arrives in a later phase`);
const needsSnap = (g: Grow) => g.status === 'snap_today' || g.status === 'at_risk';

/**
 * Home (My Garden), laid out like the founder's monochrome reference:
 * search and avatar, a summary card with one big number, a "Today" list with a black main button,
 * and a two-column grid of plant photo tiles.
 */
export default function GardenScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const garden = useGarden();
  const refresh = () => { me.refetch(); garden.refetch(); };
  const name = (g: Grow) => getPlant(g.plantId).name[locale];
  const grows = garden.data ?? [];
  const toSnap = grows.filter(needsSnap);
  const slotsLeft = me.data ? Math.max(0, plantSlots(me.data.xp, me.data.harvests) - grows.length) : 0;

  return (
    <Screen onRefresh={refresh} refreshing={garden.isRefetching}>
      <View style={styles.top}>
        <SearchBar placeholder="Search plants and growers..." onPress={soon('Search')} />
        <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel={t('tab.profile')}>
          <Avatar name={me.data?.nickname ?? ' '} size={52} />
        </Pressable>
      </View>

      {me.data ? (
        <SummaryCard
          place={me.data.city}
          value={String(me.data.streak.current)}
          unit="days"
          side={[`Best: ${me.data.streak.longest}`, `Freezes: ${me.data.streak.freezes}`]}
          icon="flame-outline"
          metrics={[
            { label: 'This week', value: '6/7' },
            { label: 'XP', value: String(me.data.xp) },
            { label: 'Cheers', value: '18' },
            { label: 'Credits', value: String(me.data.credits) },
          ]}
        />
      ) : null}

      {garden.isPending || me.isPending ? <LoadingState rows={2} /> : null}
      {garden.isError ? <Card><ErrorState failure={failureOf(garden.error)} onRetry={refresh} /></Card> : null}
      {garden.data && grows.length === 0 ? (
        <Card><EmptyState title={t('state.empty.garden.title')} body={t('state.empty.garden.body')} action={{ label: 'Start a plant', onPress: soon('Start a plant') }} /></Card>
      ) : null}

      {grows.length > 0 ? (
        <>
          <ListCard
            title="Today"
            onOpen={soon('The full task list')}
            footer={
              toSnap.length > 0 ? (
                <Button label={t('garden.snapNow')} icon="camera" size="lg" full onPress={() => router.push('/camera')} />
              ) : (
                <Button label="All snaps done today" icon="checkmark-circle" size="lg" variant="secondary" full disabled onPress={() => undefined} />
              )
            }
          >
            {grows.map((g) => (
              <ListRow
                key={g.id}
                source={plantPhoto(g.plantId)}
                done={g.status === 'done_today'}
                heading={needsSnap(g) ? 'Today · by 11:59 pm' : 'Done today'}
                body={needsSnap(g) ? `Snap your ${name(g)}. Then: ${g.nextTask.toLowerCase()}.` : `${name(g)} snap counted. Next: ${g.nextTask.toLowerCase()}.`}
                onPress={needsSnap(g) ? () => router.push('/camera') : soon('The plant hub')}
              />
            ))}
          </ListCard>

          <View style={styles.grid}>
            {grows.map((g) => (
              <PhotoTile
                key={g.id}
                source={plantPhoto(g.plantId)}
                title={name(g).replace(/ microgreens$/i, '').replace(/ \(.*\)$/, '')}
                value={`${g.day}/${g.totalDays}`}
                sub={`Day ${g.day} · ${CATEGORY[g.plantId] ?? 'Plant'}`}
                onPress={soon('The plant hub')}
              />
            ))}
            {grows.length % 2 === 1 || slotsLeft > 0 ? (
              <AddTile label="Start a plant" sub={slotsLeft > 0 ? `${slotsLeft} slot${slotsLeft === 1 ? '' : 's'} free` : 'Slots full'} onPress={soon('Start a plant')} />
            ) : null}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
