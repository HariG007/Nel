import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  filterLearn, getPlant, isPlantId, istDayKey, orderLearn, regionOf, seasonOf, space,
  type LearnHub, type MessageKey, type PlantId, type QnaSession,
} from '@nel/shared';
import { failureOf, useGarden, useLearnHub, useMe } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { selectFeedback } from '../../src/lib/haptics';
import { KIND_ICON, kicker, langLine, learnPhoto, isVideo } from '../../src/features/learn/learnText';
import { Button, Chip, ChoiceGroup, ChoiceRow, EmptyState, ErrorState, LearnRow, LoadingState, RoundButton, Screen, Segmented, Sheet, Txt } from '../../src/ui';

type Tab = 'all' | 'saved';
type Quick = 'mine' | 'season' | 'region' | 'lang';

/**
 * Learning Hub (PRD 7.8; made calm 30 Dec 2026, founder's pick E4). Two small links on top (this month's Ask a
 * farmer, Grow Talk), then For you / Saved with one filter button beside it: the filters (my plants, this season,
 * my region, my language, and the plant it was opened for) live in a sheet, and the button counts how many are on.
 * Rows carry the picture, the title and how long it takes; the language only when it differs from the app's.
 */
export default function LearnHubScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string }>();
  const hub = useLearnHub();
  const [tab, setTab] = useState<Tab>('all');
  const [quick, setQuick] = useState<Set<Quick>>(new Set());
  const [only, setOnly] = useState<PlantId | null>(params.plant && isPlantId(params.plant) ? params.plant : null);
  const [filtering, setFiltering] = useState(false);
  const lite = usePrefs((s) => s.lite);
  const data = hub.data;
  const on = quick.size + (only ? 1 : 0);
  return (
    <>
      <Stack.Screen options={{ title: t('lh.title') }} />
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={() => hub.refetch()}
        refreshing={hub.isRefetching}
        sticky={data ? (
          <View style={styles.bar}>
            <View style={styles.flex}>
              <Segmented
                options={[
                  { key: 'all' as Tab, label: t('lh.tab.all') },
                  { key: 'saved' as Tab, label: data.savedCount ? t('lh.tab.savedN', { count: data.savedCount }) : t('lh.tab.saved') },
                ]}
                value={tab}
                onChange={(k) => { selectFeedback(lite); setTab(k); }}
              />
            </View>
            <RoundButton icon="tune" label={on ? t('lh.filtersOn', { n: on }) : t('lh.filters')} badge={on || undefined} onPress={() => { selectFeedback(lite); setFiltering(true); }} testID="learn-filters" />
          </View>
        ) : undefined}
        after={data ? <List hub={data} tab={tab} quick={quick} only={only} onClear={() => { setQuick(new Set()); setOnly(null); }} /> : undefined}
      >
        {hub.isPending ? (
          <LoadingState rows={4} />
        ) : hub.isError && !data ? (
          <ErrorState failure={failureOf(hub.error)} onRetry={() => hub.refetch()} />
        ) : data ? (
          <View style={styles.links}>
            {data.session ? <SessionLink s={data.session} /> : null}
            <Chip label={t('gt.title')} icon="chat-outline" onPress={() => router.push(only ? { pathname: '/talk', params: { plant: only } } : '/talk')} testID="talk-link" />
          </View>
        ) : null}
      </Screen>
      <Filters open={filtering} onClose={() => setFiltering(false)} quick={quick} setQuick={setQuick} only={only} setOnly={setOnly} />
    </>
  );
}

/** This month's Ask a farmer as one small link: "Ask a farmer · 4 Jan", or "live now". */
function SessionLink({ s }: { s: QnaSession }) {
  const t = useT();
  const locale = usePrefs((s2) => s2.locale);
  const at = new Date(s.startsAt);
  const when = istDayKey(at) === istDayKey(new Date()) ? t('in.today') : shortDay(istDayKey(at), locale);
  const label = s.status === 'live' ? t('lh.askLive') : t('lh.askChip', { when });
  return <Chip label={label} icon={s.status === 'live' ? 'live' : 'school-outline'} onPress={() => router.push('/ask-farmer')} accessibilityLabel={`${label}. ${s.title}`} testID="qna-card" />;
}

/** The filters, in a sheet: each a checkbox row; the plant the Hub was opened for clears with one tap. */
function Filters({ open, onClose, quick, setQuick, only, setOnly }: {
  open: boolean; onClose: () => void; quick: Set<Quick>; setQuick: (q: Set<Quick>) => void; only: PlantId | null; setOnly: (p: PlantId | null) => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const garden = useGarden();
  const grows = (garden.data ?? []).some((g) => g.status !== 'harvested' && g.status !== 'failed');
  const season = seasonOf(new Date());
  const region = regionOf(me.data?.city);
  const flip = (q: Quick) => { const n = new Set(quick); if (n.has(q)) n.delete(q); else n.add(q); setQuick(n); };
  return (
    <Sheet visible={open} onClose={onClose} title={t('lh.filters')}>
      <ChoiceGroup radio={false}>
        {only ? <ChoiceRow role="checkbox" label={getPlant(only).name[locale]} selected onPress={() => setOnly(null)} testLabel={t('lh.clearPlant', { plant: getPlant(only).name[locale] })} /> : null}
        {grows ? <ChoiceRow role="checkbox" label={t('lh.q.mine')} selected={quick.has('mine')} onPress={() => flip('mine')} /> : null}
        <ChoiceRow role="checkbox" label={t(`lh.season.${season}` as MessageKey)} selected={quick.has('season')} onPress={() => flip('season')} />
        {region ? <ChoiceRow role="checkbox" label={t(`lh.region.${region}` as MessageKey)} selected={quick.has('region')} onPress={() => flip('region')} /> : null}
        <ChoiceRow role="checkbox" label={t('lh.q.lang', { lang: t(`lh.lang.${locale}` as MessageKey) })} selected={quick.has('lang')} onPress={() => flip('lang')} />
      </ChoiceGroup>
      <View style={styles.sheetRow}>
        <View style={styles.flex}><Button label={t('lh.clear')} variant="secondary" full disabled={!quick.size && !only} onPress={() => { setQuick(new Set()); setOnly(null); }} /></View>
        <View style={styles.flex}><Button label={t('lh.filterDone')} full onPress={onClose} testID="learn-filters-done" /></View>
      </View>
    </Sheet>
  );
}

function List({ hub, tab, quick, only, onClear }: { hub: LearnHub; tab: Tab; quick: Set<Quick>; only: PlantId | null; onClear: () => void }) {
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
      language: quick.has('lang') ? locale : null, savedOnly: tab === 'saved',
    });
    const mine = quick.has('mine') && myPlants.length ? base.filter((i) => !i.plantIds.length || i.plantIds.some((p) => myPlants.includes(p))) : base;
    return orderLearn(mine, { myPlants, season, locale });
  }, [hub.items, only, quick, season, region, locale, tab, myPlants]);
  const filtered = quick.size > 0 || !!only;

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
      ) : tab === 'saved' && !filtered ? (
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
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  sheetRow: { flexDirection: 'row', gap: space.xs },
  list: { gap: space.md },
  rows: { gap: space.md },
  none: { gap: space.sm, alignItems: 'center', paddingVertical: space.lg },
});
