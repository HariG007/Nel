import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  filterLearn, formatIstClock, getPlant, isPlantId, istDayKey, orderLearn, regionOf, seasonOf, space,
  type LearnHub, type MessageKey, type PlantId, type QnaSession,
} from '@nel/shared';
import { failureOf, useGarden, useLearnHub, useMe } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { selectFeedback } from '../../src/lib/haptics';
import { KIND_ICON, kicker, langLine, learnPhoto, isVideo } from '../../src/features/learn/learnText';
import { Button, Chip, ChipScroll, EmptyState, ErrorState, InfoPill, LearnRow, LoadingState, Screen, Segmented, SessionCard, Txt } from '../../src/ui';

type Tab = 'all' | 'saved';
type Quick = 'mine' | 'season' | 'region' | 'lang';

/**
 * Learning Hub (PRD 7.8): learnings from real agri people. Ask a farmer sits on top; then quick filters (my plants,
 * this season, my region, my language) and the list, pinned and most relevant first. Saved is the second tab.
 * Opened from a plant page it starts filtered to that plant.
 */
export default function LearnHubScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string }>();
  const hub = useLearnHub();
  const [tab, setTab] = useState<Tab>('all');
  const lite = usePrefs((s) => s.lite);
  const data = hub.data;
  return (
    <>
      <Stack.Screen options={{ title: t('lh.title') }} />
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={() => hub.refetch()}
        refreshing={hub.isRefetching}
        sticky={data ? (
          <Segmented
            options={[
              { key: 'all' as Tab, label: t('lh.tab.all') },
              { key: 'saved' as Tab, label: data.savedCount ? t('lh.tab.savedN', { count: data.savedCount }) : t('lh.tab.saved') },
            ]}
            value={tab}
            onChange={(k) => { selectFeedback(lite); setTab(k); }}
          />
        ) : undefined}
        after={data ? <List hub={data} tab={tab} plant={params.plant} /> : undefined}
      >
        {hub.isPending ? (
          <LoadingState rows={4} />
        ) : hub.isError && !data ? (
          <ErrorState failure={failureOf(hub.error)} onRetry={() => hub.refetch()} />
        ) : data ? (
          <>
            {data.session ? <Session s={data.session} open={data.openQuestions} /> : null}
            <InfoPill icon="chat-outline" text={`${t('gt.title')}: ${t('gt.openSub')}`} onPress={() => router.push(params.plant ? { pathname: '/talk', params: { plant: params.plant } } : '/talk')} />
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Session({ s, open }: { s: QnaSession; open: number }) {
  const t = useT();
  const locale = usePrefs((s2) => s2.locale);
  const at = new Date(s.startsAt);
  const when = `${istDayKey(at) === istDayKey(new Date()) ? t('in.today') : shortDay(istDayKey(at), locale)}, ${formatIstClock(at)}`;
  return (
    <SessionCard
      kicker={s.status === 'live' ? t('qna.liveNow') : t('qna.kicker')}
      title={s.title}
      expert={s.expert.name}
      when={when}
      status={s.status === 'done' ? t('qna.done') : open ? t('qna.openN', { count: open }) : t('qna.askFirst')}
      live={s.status === 'live'}
      onPress={() => router.push('/ask-farmer')}
      testID="qna-card"
    />
  );
}

function List({ hub, tab, plant }: { hub: LearnHub; tab: Tab; plant: string | undefined }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const me = useMe();
  const garden = useGarden();
  const [quick, setQuick] = useState<Set<Quick>>(new Set());
  const [only, setOnly] = useState<PlantId | null>(plant && isPlantId(plant) ? plant : null);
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

  const toggle = (q: Quick) => {
    selectFeedback(lite);
    setQuick((old) => { const n = new Set(old); if (n.has(q)) n.delete(q); else n.add(q); return n; });
  };
  const filtered = quick.size > 0 || !!only;
  const clear = () => { setQuick(new Set()); setOnly(null); };

  return (
    <View style={styles.list}>
      <ChipScroll label={t('lh.filters')}>
        {only ? <Chip label={getPlant(only).name[locale]} icon="close" selected onPress={() => setOnly(null)} accessibilityLabel={t('lh.clearPlant', { plant: getPlant(only).name[locale] })} /> : null}
        {myPlants.length ? <Chip label={t('lh.q.mine')} selected={quick.has('mine')} onPress={() => toggle('mine')} /> : null}
        <Chip label={t(`lh.season.${season}` as MessageKey)} selected={quick.has('season')} onPress={() => toggle('season')} />
        {region ? <Chip label={t(`lh.region.${region}` as MessageKey)} selected={quick.has('region')} onPress={() => toggle('region')} /> : null}
        <Chip label={t('lh.q.lang', { lang: t(`lh.lang.${locale}` as MessageKey) })} selected={quick.has('lang')} onPress={() => toggle('lang')} />
      </ChipScroll>
      {items.length ? (
        <View style={styles.rows}>
          {items.map((it) => (
            <LearnRow
              key={it.id}
              source={learnPhoto(it)}
              icon={KIND_ICON[it.kind]}
              kicker={kicker(it, t)}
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
          {filtered ? <Button label={t('lh.clear')} variant="secondary" onPress={clear} /> : null}
        </View>
      )}
      <Txt variant="small" tone="textMuted" align="center">{t('lh.footer')}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  rows: { gap: space.md },
  none: { gap: space.sm, alignItems: 'center', paddingVertical: space.lg },
});
