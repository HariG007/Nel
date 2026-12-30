import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { getPlant, PLANTS, space, type PlantId, type TalkRoomCard } from '@nel/shared';
import { failureOf, useTalkRooms } from '../../services';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { Chip, EmptyState, ErrorState, GroupLabel, GroupRow, InfoPill, ListGroup, LoadingState, Note, safeIcon } from '../../ui';

/**
 * Grow Talk (founder, 30 Dec 2026): one plant at a time, its ten rooms in the same order for every plant. Your
 * plants come first in the picker. The Paati says cards sit above the rooms. Everything here is server content;
 * a category or icon the app does not know still shows, with a plain icon.
 */
/** Grow Talk inside any screen (the Learning Hub's tab, or its own route): one plant's rooms, plant picker, myth cards. */
export function TalkPanel({ plant: start }: { plant: PlantId | null }) {
  const t = useT();
  const [plant, setPlant] = useState<PlantId | null>(start);
  const rooms = useTalkRooms(plant);
  const paused = usePrefs((s) => s.scenario === 'suspended');
  const d = rooms.data;
  return (
    <View style={styles.page}>
      {paused ? <Note icon="lock-closed-outline">{t('gt.gatePaused')}</Note> : null}
      {rooms.isPending ? (
        <LoadingState rows={6} />
      ) : rooms.isError && !d ? (
        <ErrorState failure={failureOf(rooms.error)} onRetry={() => rooms.refetch()} />
      ) : d ? (
        <Rooms plantId={d.plantId} mine={d.myPlants} rooms={d.rooms} myths={d.myths} onPlant={(p) => setPlant(p)} />
      ) : null}
    </View>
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
