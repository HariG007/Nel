import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { isPlantId, orderLearn, seasonOf, space, type LearnHub, type PlantId } from '@nel/shared';
import { failureOf, useGarden, useLearnHub } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { selectFeedback } from '../../src/lib/haptics';
import { KIND_ICON, kicker, langLine, learnPhoto, isVideo } from '../../src/features/learn/learnText';
import { EmptyState, ErrorState, LearnRow, LoadingState, QuietTabs, Screen } from '../../src/ui';
import { AskPanel } from '../../src/features/learn/AskPanel';
import { TalkPanel } from '../../src/features/talk/TalkPanel';

type Section = 'learn' | 'ask' | 'talk';
const SECTIONS: Section[] = ['learn', 'ask', 'talk'];

/**
 * Learning Hub (PRD 7.8; 30 Dec 2026). Three quiet tabs across the full width, Learn, Ask a farmer and Grow Talk,
 * each the same flow it had on its own. Learn is one list with no heading or filters (founder, 30 Dec 2026): what
 * you saved first, then what fits your plants, the season and your language. Ask a farmer is this month's board;
 * Grow Talk is a plant's ten rooms. `?tab=ask|talk` opens a tab straight away and `?plant=` picks Grow Talk's plant.
 * Pull to refresh reloads the tab you are on.
 */
export default function LearnHubScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string; tab?: string }>();
  const qc = useQueryClient();
  const lite = usePrefs((s) => s.lite);
  const [section, setSection] = useState<Section>(SECTIONS.includes(params.tab as Section) ? (params.tab as Section) : 'learn');
  const plant: PlantId | null = params.plant && isPlantId(params.plant) ? params.plant : null;
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    qc.invalidateQueries({ queryKey: section === 'learn' ? ['learn'] : section === 'ask' ? ['qna'] : ['talkRooms'] })
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };
  return (
    <>
      <Stack.Screen options={{ title: t('lh.title') }} />
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={refresh}
        refreshing={refreshing}
        sticky={
          <QuietTabs
            fill
            label={t('lh.title')}
            value={section}
            onChange={(k) => { selectFeedback(lite); setSection(k); }}
            options={[
              { key: 'learn', label: t('lh.sec.learn'), testID: 'hub-tab-learn' },
              { key: 'ask', label: t('qna.title'), testID: 'hub-tab-ask' },
              { key: 'talk', label: t('gt.title'), testID: 'hub-tab-talk' },
            ]}
          />
        }
        // The pinned tabs sit after the page's first block, so each tab's content rides in `after`, under them.
        after={section === 'learn' ? <LearnPanel /> : section === 'ask' ? <AskPanel /> : <TalkPanel plant={plant} />}
      >
        {null}
      </Screen>
    </>
  );
}

/** Learn: the items, straight under the tabs. */
function LearnPanel() {
  const hub = useLearnHub();
  const data = hub.data;
  if (hub.isPending) return <LoadingState rows={4} />;
  if (hub.isError && !data) return <ErrorState failure={failureOf(hub.error)} onRetry={() => hub.refetch()} />;
  if (!data) return null;
  return <List hub={data} />;
}

function List({ hub }: { hub: LearnHub }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const garden = useGarden();
  const myPlants = useMemo(() => [...new Set((garden.data ?? []).filter((g) => g.status !== 'harvested' && g.status !== 'failed').map((g) => g.plantId))], [garden.data]);
  const season = seasonOf(new Date());

  // Saved first (that is where Save sends you), then the usual order; a stable sort keeps the rest as ranked.
  const items = useMemo(() => {
    const ranked = orderLearn(hub.items, { myPlants, season, locale });
    return [...ranked.filter((i) => i.saved), ...ranked.filter((i) => !i.saved)];
  }, [hub.items, season, locale, myPlants]);

  if (!items.length) return <EmptyState compact icon="book-outline" title={t('lh.emptyTitle')} body={t('lh.emptyBody')} />;
  return (
    <View style={styles.rows}>
      {items.map((it) => (
        <LearnRow
          key={it.id}
          source={learnPhoto(it)}
          icon={KIND_ICON[it.kind]}
          kicker={kicker(it, t)}
          meta={t('lh.minutes', { n: it.minutes })}
          title={it.title}
          expert={it.expert.name}
          verified={it.expert.verified}
          verifiedLabel={t('lh.verified')}
          lang={langLine(it, locale, t)}
          saved={it.saved}
          savedLabel={t('lh.saved')}
          video={isVideo(it)}
          onPress={() => router.push({ pathname: '/learn/[id]', params: { id: it.id } })}
          testID={`learn-${it.id}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.md },
});
