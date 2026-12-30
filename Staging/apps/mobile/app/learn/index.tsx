import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  filterLearn, getPlant, isPlantId, orderLearn, regionOf, seasonOf, space,
  type LearnHub, type MessageKey, type PlantId,
} from '@nel/shared';
import { failureOf, useGarden, useLearnHub, useMe } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { selectFeedback } from '../../src/lib/haptics';
import { KIND_ICON, kicker, langLine, learnPhoto, isVideo } from '../../src/features/learn/learnText';
import { Button, ChoiceGroup, ChoiceRow, EmptyState, ErrorState, LearnRow, LoadingState, QuietTabs, RoundButton, Screen, Sheet, Txt } from '../../src/ui';
import { AskPanel } from '../../src/features/learn/AskPanel';
import { TalkPanel } from '../../src/features/talk/TalkPanel';

type Section = 'learn' | 'ask' | 'talk';
type Quick = 'saved' | 'mine' | 'season' | 'region' | 'lang';
const SECTIONS: Section[] = ['learn', 'ask', 'talk'];

/**
 * Learning Hub (PRD 7.8; 30 Dec 2026). Three quiet tabs, Learn, Ask a farmer and Grow Talk, each the same flow it had
 * on its own: Learn lists items (opening one goes to the item), Ask a farmer is this month's board, Grow Talk is a
 * plant's ten rooms (opening one goes to the room, Paati says to the cards). Learn's filters, Saved among them, live
 * in a sheet behind one button that counts how many are on. `?tab=ask|talk` and `?plant=` open it straight there.
 * Pull to refresh reloads the tab you are on.
 */
export default function LearnHubScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string; tab?: string }>();
  const qc = useQueryClient();
  const lite = usePrefs((s) => s.lite);
  const [section, setSection] = useState<Section>(SECTIONS.includes(params.tab as Section) ? (params.tab as Section) : 'learn');
  const [quick, setQuick] = useState<Set<Quick>>(new Set());
  const [only, setOnly] = useState<PlantId | null>(params.plant && isPlantId(params.plant) ? params.plant : null);
  const [filtering, setFiltering] = useState(false);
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
        after={section === 'learn' ? (
          <LearnPanel quick={quick} only={only} onFilters={() => { selectFeedback(lite); setFiltering(true); }} onClear={() => { setQuick(new Set()); setOnly(null); }} />
        ) : section === 'ask' ? (
          <AskPanel />
        ) : (
          <TalkPanel plant={only} />
        )}
      >
        {null}
      </Screen>
      <Filters open={filtering} onClose={() => setFiltering(false)} quick={quick} setQuick={setQuick} only={only} setOnly={setOnly} />
    </>
  );
}

/** Learn: what the list shows (For you or Saved) with the filter button beside it, then the items. */
function LearnPanel({ quick, only, onFilters, onClear }: { quick: Set<Quick>; only: PlantId | null; onFilters: () => void; onClear: () => void }) {
  const t = useT();
  const hub = useLearnHub();
  const data = hub.data;
  const on = quick.size + (only ? 1 : 0);
  if (hub.isPending) return <LoadingState rows={4} />;
  if (hub.isError && !data) return <ErrorState failure={failureOf(hub.error)} onRetry={() => hub.refetch()} />;
  if (!data) return null;
  return (
    <View style={styles.list}>
      <View style={styles.bar}>
        <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
          {quick.has('saved') ? t('lh.tab.savedN', { count: data.savedCount }) : t('lh.tab.all')}
        </Txt>
        <RoundButton icon="tune" label={on ? t('lh.filtersOn', { n: on }) : t('lh.filters')} badge={on || undefined} onPress={onFilters} testID="learn-filters" />
      </View>
      <List hub={data} quick={quick} only={only} onClear={onClear} />
    </View>
  );
}

/** The filters, in a sheet: each a checkbox row; the plant the Hub was opened for clears with one tap. */
function Filters({ open, onClose, quick, setQuick, only, setOnly }: {
  open: boolean; onClose: () => void; quick: Set<Quick>; setQuick: (q: Set<Quick>) => void; only: PlantId | null; setOnly: (p: PlantId | null) => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const hub = useLearnHub();
  const garden = useGarden();
  const grows = (garden.data ?? []).some((g) => g.status !== 'harvested' && g.status !== 'failed');
  const season = seasonOf(new Date());
  const region = regionOf(me.data?.city);
  const flip = (q: Quick) => { const n = new Set(quick); if (n.has(q)) n.delete(q); else n.add(q); setQuick(n); };
  return (
    <Sheet visible={open} onClose={onClose} title={t('lh.filters')}>
      <ChoiceGroup radio={false}>
        <ChoiceRow role="checkbox" label={hub.data?.savedCount ? t('lh.tab.savedN', { count: hub.data.savedCount }) : t('lh.tab.saved')} selected={quick.has('saved')} onPress={() => flip('saved')} />
        {only ? <ChoiceRow role="checkbox" label={getPlant(only).name[locale]} selected onPress={() => setOnly(null)} testLabel={t('lh.clearPlant', { plant: getPlant(only).name[locale] })} /> : null}
        {grows ? <ChoiceRow role="checkbox" label={t('lh.q.mine')} selected={quick.has('mine')} onPress={() => flip('mine')} /> : null}
        <ChoiceRow role="checkbox" label={t(`lh.season.${season}` as MessageKey)} selected={quick.has('season')} onPress={() => flip('season')} />
        {region ? <ChoiceRow role="checkbox" label={t(`lh.region.${region}` as MessageKey)} selected={quick.has('region')} onPress={() => flip('region')} /> : null}
        <ChoiceRow role="checkbox" label={t('lh.q.lang', { lang: t(`lh.lang.${locale}` as MessageKey) })} selected={quick.has('lang')} onPress={() => flip('lang')} />
      </ChoiceGroup>
      <View style={styles.sheetRow}>
        <View style={styles.flex}><Button label={t('lh.clear')} variant="secondary" full disabled={!quick.size && !only} onPress={() => { setQuick(new Set()); setOnly(null); }} /></View>
        <View style={styles.flex}><Button label={t('lh.filterDone')} full onPress={onClose} /></View>
      </View>
    </Sheet>
  );
}

function List({ hub, quick, only, onClear }: { hub: LearnHub; quick: Set<Quick>; only: PlantId | null; onClear: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const garden = useGarden();
  const myPlants = useMemo(() => [...new Set((garden.data ?? []).filter((g) => g.status !== 'harvested' && g.status !== 'failed').map((g) => g.plantId))], [garden.data]);
  const season = seasonOf(new Date());
  const region = regionOf(me.data?.city);

  const items = useMemo(() => {
    const base = filterLearn(hub.items, {
      plantId: only, season: quick.has('season') ? season : null, region: quick.has('region') ? region : null,
      language: quick.has('lang') ? locale : null, savedOnly: quick.has('saved'),
    });
    const mine = quick.has('mine') && myPlants.length ? base.filter((i) => !i.plantIds.length || i.plantIds.some((p) => myPlants.includes(p))) : base;
    return orderLearn(mine, { myPlants, season, locale });
  }, [hub.items, only, quick, season, region, locale, myPlants]);
  const savedOnly = quick.has('saved');
  const filtered = [...quick].some((q) => q !== 'saved') || !!only;

  return (
    <View style={styles.list}>
      {items.length ? (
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
      ) : savedOnly && !filtered ? (
        <EmptyState title={t('lh.savedEmpty.title')} body={t('lh.savedEmpty.body')} />
      ) : (
        <View style={styles.none}>
          <Txt tone="textMuted" align="center">{t('lh.none')}</Txt>
          {filtered ? <Button label={t('lh.clear')} variant="secondary" onPress={onClear} /> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  sheetRow: { flexDirection: 'row', gap: space.xs },
  list: { gap: space.md },
  rows: { gap: space.md },
  none: { gap: space.sm, alignItems: 'center', paddingVertical: space.lg },
});
