import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getPlant, PLANTS, space, type PlantId, type TalkRoomCard } from '@nel/shared';
import { failureOf, useTalkRooms } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { selectFeedback } from '../../src/lib/haptics';
import { Banner, Chip, EmptyState, ErrorState, GroupLabel, GroupRow, InfoPill, ListGroup, LoadingState, Note, Screen, Txt, safeIcon } from '../../src/ui';

/**
 * Grow Talk (founder, 30 Dec 2026): one plant at a time, its ten rooms in the same order for every plant. Your
 * plants come first in the picker. The Paati says cards sit above the rooms. Everything here is server content;
 * a category or icon the app does not know still shows, with a plain icon.
 */
export default function TalkScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string }>();
  const start = PLANTS.some((p) => p.id === params.plant) ? (params.plant as PlantId) : null;
  const [plant, setPlant] = useState<PlantId | null>(start);
  const rooms = useTalkRooms(plant);
  const paused = usePrefs((s) => s.scenario === 'suspended');
  const d = rooms.data;
  return (
    <>
      <Stack.Screen options={{ title: t('gt.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => rooms.refetch()} refreshing={rooms.isRefetching}>
        <Txt tone="textMuted">{t('gt.tagline')}</Txt>
        {paused ? <Banner icon="lock-closed-outline" title={t('gt.gatePaused')} /> : null}
        {rooms.isPending ? (
          <LoadingState rows={6} />
        ) : rooms.isError && !d ? (
          <ErrorState failure={failureOf(rooms.error)} onRetry={() => rooms.refetch()} />
        ) : d ? (
          <Rooms plantId={d.plantId} mine={d.myPlants} rooms={d.rooms} myths={d.myths} onPlant={(p) => setPlant(p)} />
        ) : null}
      </Screen>
    </>
  );
}

function Rooms({ plantId, mine, rooms, myths, onPlant }: { plantId: PlantId; mine: PlantId[]; rooms: TalkRoomCard[]; myths: number; onPlant: (p: PlantId) => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  // Your plants first, then the rest of the launch plants (locked plants still have rooms to read).
  const order = useMemo(() => {
    const seen = new Set<PlantId>(mine);
    return [...mine, ...PLANTS.map((p) => p.id).filter((id) => !seen.has(id))];
  }, [mine]);
  const name = getPlant(plantId).name[locale];
  const posts = (n: number) => (n === 0 ? t('gt.postsNone') : n === 1 ? t('gt.postsOne') : t('gt.posts', { n }));
  return (
    <View style={styles.page}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed} accessibilityLabel={t('gt.myPlants')}>
        {order.map((id) => (
          <Chip key={id} label={getPlant(id).name[locale]} selected={id === plantId} onPress={() => { if (id !== plantId) { selectFeedback(lite); onPlant(id); } }} />
        ))}
      </ScrollView>

      {myths > 0 ? (
        <InfoPill icon="cards-outline" text={`${t('gt.myths')} ${t('gt.mythsSub', { n: myths })}`} onPress={() => router.push({ pathname: '/talk/myths', params: { plant: plantId } })} />
      ) : null}

      {rooms.length ? (
        <>
          <GroupLabel text={t('gt.rooms', { plant: name })} />
          <ListGroup>
            {rooms.map((r) => (
              <GroupRow
                key={r.id}
                icon={safeIcon(r.category.icon)}
                label={r.question}
                sub={`${r.number} · ${r.category.title} · ${posts(r.posts)}`}
                value={r.newCount > 0 ? t('gt.new', { n: r.newCount }) : undefined}
                onPress={() => router.push({ pathname: '/talk/[roomId]', params: { roomId: r.id } })}
                accessibilityLabel={`${t('gt.roomA11y', { n: r.number, category: r.category.title, question: r.question, posts: posts(r.posts) })}${r.newCount > 0 ? `. ${t('gt.new', { n: r.newCount })}` : ''}`}
                testID={`talk-room-${r.id}`}
              />
            ))}
          </ListGroup>
          <Note icon="shield-checkmark">{t('gt.privacy')}</Note>
        </>
      ) : (
        <EmptyState title={t('gt.emptyRooms')} body={t('gt.emptyRoomsBody')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  bleed: { marginHorizontal: -space.gutter, flexGrow: 0 },
  chips: { gap: space.xs, paddingHorizontal: space.gutter },
});
