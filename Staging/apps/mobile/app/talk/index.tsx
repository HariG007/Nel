import { Stack, useLocalSearchParams } from 'expo-router';
import { PLANTS, type PlantId } from '@nel/shared';
import { useTalkRooms } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { Screen, Txt } from '../../src/ui';
import { TalkPanel } from '../../src/features/talk/TalkPanel';

/**
 * Grow Talk on its own (links). In the app it lives as a tab of the Learning Hub (30 Dec 2026); both show the
 * same rooms (see TalkPanel).
 */
export default function TalkScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string }>();
  const plant = PLANTS.some((p) => p.id === params.plant) ? (params.plant as PlantId) : null;
  const rooms = useTalkRooms(plant);
  return (
    <>
      <Stack.Screen options={{ title: t('gt.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => rooms.refetch()} refreshing={rooms.isRefetching}>
        <Txt tone="textMuted">{t('gt.tagline')}</Txt>
        <TalkPanel plant={plant} />
      </Screen>
    </>
  );
}
