import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  color as colors, formatIstClock, getPlant, space, sproutQueue, watcherProgress,
  type CheerReaction, type FeedItem, type FollowState, type Me, type MessageKey,
} from '@nel/shared';
import { useFeed, useGarden, useMe, useSetFollow, useStakes, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { seenToday, useSeenSprouts } from '../../src/state/sprouts';
import { useCheerAction, useCheersToday, useReactions } from '../../src/features/watch/cheer';
import { GuessSheet } from '../../src/features/watch/GuessSheet';
import { FactBlock, ImpactBlock, InviteBlock, StakeBlock } from '../../src/features/watch/Extras';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { PLANT_CATEGORY } from '../../src/lib/plantCategory';
import { DISTANCE_BAND } from '../../src/lib/place';
import {
  CategoryPager, Chip, Divider, EmptyState, ErrorState, FeedPost, FeedPostSkeleton, GrowerSuggestion, Icon, InfoPill, Inset, SproutStrip, Txt,
  type Category,
} from '../../src/ui';

type Tab = 'today' | 'following' | 'nearby' | 'discover';

const later = (what: string) => () => useToast.getState().show(`${what} arrive in Phase 4`);

/**
 * Watch (PRD 6.1 to 6.4): flat and minimal. A title with today's watcher-streak progress, text tabs with a
 * sliding underline over swipeable pages (Today, Following, Nearby, Discover), and flat posts separated
 * by hairlines. No cards and no shadows; the plant photos carry the colour.
 */
export default function WatchScreen() {
  const t = useT();
  const me = useMe();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const { picks, progress: served } = useCheersToday();
  const progress = served ?? watcherProgress([], new Date());
  const react = useCheerAction();

  const refresh = async () => {
    setRefreshing(true);
    await qc.invalidateQueries({ queryKey: ['feed'] }).catch(() => undefined);
    setRefreshing(false);
  };

  const items: Category[] = [
    { key: 'today', label: t('watch.tab.today') },
    { key: 'following', label: t('watch.tab.following') },
    { key: 'nearby', label: t('watch.tab.nearby') },
    { key: 'discover', label: t('watch.tab.discover') },
  ];
  // Cold start (PRD 3.3, 6.1): nobody followed yet. Latched for this visit so the list does not vanish the
  // moment someone taps Follow.
  const followingFeed = useFeed('following');
  const [coldStart, setColdStart] = useState(false);
  useEffect(() => {
    if (followingFeed.isSuccess && followingFeed.data.length === 0) setColdStart(true);
  }, [followingFeed.isSuccess, followingFeed.data]);
  const page = (tab: Tab) => <FeedPage key={tab} tab={tab} me={me.data} coldStart={coldStart} following={followingFeed.data} picks={picks} onReact={react} />;

  return (
    <CategoryPager
      top={
        <View style={styles.top}>
          <View style={styles.titleRow}>
            <Txt variant="h1" accessibilityRole="header" style={styles.flex}>{t('tab.watch')}</Txt>
            <Pressable
              onPress={later('Grower search and suggestions')}
              accessibilityRole="button"
              accessibilityLabel={t('watch.findGrowers')}
              hitSlop={8}
              style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Icon name="person-add-outline" size={22} />
            </Pressable>
          </View>
        </View>
      }
      sub={
        // The watcher-streak nudge (PRD 6.4): one quiet line; the full sentence is for screen readers.
        <View style={styles.streak} accessible accessibilityLabel={progress.done ? t('watch.streakDone') : t('watch.streak', { count: progress.growers, target: progress.target })}>
          <Icon name={progress.done ? 'flame' : 'flame-outline'} size={14} tone={progress.done ? 'accentText' : 'textMuted'} />
          <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.flex}>
            {progress.done ? t('watch.streakDone') : t('watch.streakShort', { target: progress.target })}
          </Txt>
          <View style={styles.dots}>
            {Array.from({ length: progress.target }, (_, i) => (
              <View key={i} style={[styles.dot, i < progress.growers && styles.dotOn]} />
            ))}
          </View>
        </View>
      }
      items={items}
      onRefresh={refresh}
      refreshing={refreshing}
      pages={[page('today'), page('following'), page('nearby'), page('discover')]}
    />
  );
}

function FeedPage({ tab, me, coldStart, following, picks, onReact }: {
  tab: Tab; me: Me | undefined; coldStart: boolean; following: FeedItem[] | undefined; picks: Record<string, CheerReaction>;
  onReact: (item: FeedItem, r: CheerReaction) => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const feed = useFeed(tab);
  const [filter, setFilter] = useState<MessageKey | 'all'>('all');
  const follow = useSetFollow();
  const [follows, setFollows] = useState<Record<string, FollowState>>({});
  const [guess, setGuess] = useState<string | null>(null);
  const data = feed.data ?? [];

  const categories = useMemo(() => [...new Set(data.map((f) => PLANT_CATEGORY[f.plantId]))], [data]);
  const shown = tab === 'discover' && filter !== 'all' ? data.filter((f) => PLANT_CATEGORY[f.plantId] === filter) : data;
  const reactions = useReactions();
  const garden = useGarden();
  const seen = useSeenSprouts();
  // The strip plays in the same order as the player (PRD 6.1), so a tap opens the player at that sprout.
  const sprouts = useMemo(() => (tab === 'today' && me ? sproutQueue(data, {
    meId: me.id,
    city: me.browseOnly ? null : me.city,
    following: new Set((following ?? []).map((f) => f.growerId)),
    myPlants: new Set((garden.data ?? []).map((g) => g.plantId)),
  }) : []), [tab, me, data, following, garden.data]);
  const watched = seenToday(seen, new Date());
  const stakeList = useStakes();
  const stakes = tab === 'today' ? stakeList.data ?? [] : [];
  // One weather stake after every third post (PRD 6.9); any left over follow the posts.
  const stakeAfter = (i: number) => ((i + 1) % 3 === 0 ? stakes[(i + 1) / 3 - 1] : undefined);
  const leftover = stakes.slice(Math.floor(shown.length / 3));

  if (feed.isPending) {
    return (
      <>
        <FeedPostSkeleton />
        <Divider />
        <FeedPostSkeleton />
      </>
    );
  }
  if (feed.isError) return <Inset><ErrorState failure={failureOf(feed.error)} onRetry={() => feed.refetch()} /></Inset>;
  if (data.length === 0) {
    return (
      <>
        <Inset><EmptyState icon="eye-outline" title={t('watch.empty.title')} body={t('watch.empty.body')} /></Inset>
        {tab === 'today' ? <Inset><InviteBlock /></Inset> : null}
      </>
    );
  }

  // Suggested growers by language, then city (PRD 3.3); always one Welcome Crew grower among them (PRD 6.1).
  const ranked = tab === 'today' && me && coldStart
    ? [...new Map<string, FeedItem>(data.map((f) => [f.growerId, f])).values()]
        .filter((f) => f.growerId !== me.id)
        .sort((a, b) => Number(b.language === locale) - Number(a.language === locale) || Number(b.city === me.city) - Number(a.city === me.city))
    : [];
  const crew = ranked.find((f) => f.welcomeCrew);
  const suggestions = crew && !ranked.slice(0, 4).includes(crew) ? [...ranked.slice(0, 3), crew] : ranked.slice(0, 4);
  const toggleFollow = (id: string) => {
    const on = (follows[id] ?? 'none') === 'none';
    follow.mutate({ id, on }, { onSuccess: (st) => setFollows((m) => ({ ...m, [id]: st })) });
  };

  return (
    <View style={styles.feed}>
      {tab === 'today' && me?.role === 'watcher' ? (
        <Inset>
          <InfoPill icon="seedling" text={`${t('sugg.growThis')}. ${t('sugg.growBody')}`} onPress={() => router.push('/grow-next')} />
        </Inset>
      ) : null}

      {suggestions.length ? (
        <View style={styles.sprouts}>
          <Inset gap={2}>
            <Txt variant="h3">{t('sugg.title')}</Txt>
            <Txt variant="small" tone="textMuted">{t('sugg.body')}</Txt>
          </Inset>
          <Inset gap={0}>
            {suggestions.map((f) => (
              <GrowerSuggestion
                key={f.growerId}
                name={f.growerNickname}
                place={`${f.city} · ${t(DISTANCE_BAND[f.distanceBand])}`}
                detail={`${getPlant(f.plantId).name[locale]} · ${t('home.dayOf', { n: f.day, total: f.totalDays })}`}
                tag={f.welcomeCrew ? t('sugg.crew') : undefined}
                state={follows[f.growerId] ?? 'none'}
                labels={{ follow: t('sugg.follow'), following: t('sugg.following'), requested: t('sugg.requested') }}
                onFollow={() => toggleFollow(f.growerId)}
                onOpen={() => router.push({ pathname: '/grower/[id]', params: { id: f.growerId } })}
              />
            ))}
            <InviteBlock />
          </Inset>
        </View>
      ) : null}

      {tab === 'today' && sprouts.length ? (
        <View style={styles.sprouts}>
          <Inset><Txt variant="h3">{t('watch.sprouts')}</Txt></Inset>
          <SproutStrip
            label={t('watch.sprouts')}
            items={sprouts.map((f) => ({ id: f.id, name: f.growerNickname, source: plantPhoto(f.plantId), seen: watched.has(f.id) }))}
            onOpen={(id) => router.push({ pathname: '/sprouts', params: { start: id } })}
          />
        </View>
      ) : null}

      {tab === 'today' ? <ImpactBlock /> : null}

      {tab === 'discover' && categories.length > 1 ? (
        <Inset>
          <View style={styles.chips}>
            <Chip label={t('watch.all')} selected={filter === 'all'} onPress={() => setFilter('all')} />
            {categories.map((c) => <Chip key={c} label={t(c)} selected={filter === c} onPress={() => setFilter(c)} />)}
          </View>
        </Inset>
      ) : null}

      {shown.map((f, i) => {
        const plant = getPlant(f.plantId).name[locale];
        const left = Math.max(0, f.totalDays - f.day);
        const picked = picks[f.growId];
        return (
          <View key={f.id}>
            {i > 0 || tab === 'today' || tab === 'discover' ? <Divider /> : null}
            <FeedPost
              grower={f.growerNickname}
              place={`${f.city} · ${t(DISTANCE_BAND[f.distanceBand])}`}
              live={t('watch.live', { time: formatIstClock(new Date(f.postedAt)) })}
              source={plantPhoto(f.plantId)}
              photoLabel={`${f.growerNickname}, ${plant}`}
              title={plant}
              dayLabel={t('home.dayOf', { n: f.day, total: f.totalDays })}
              progress={f.day / f.totalDays}
              progressLabel={left === 0 ? t('watch.harvestDay') : left === 1 ? t('watch.toHarvestOne') : t('watch.toHarvest', { count: left })}
              caption={f.caption}
              cheersLabel={t('watch.cheers', { count: f.cheers })}
              reactions={reactions}
              picked={picked}
              onReact={(key) => onReact(f, key as CheerReaction)}
              guessLabel={t('watch.guess')}
              onGuess={() => setGuess(f.growId)}
              growLabel={t('watch.grow')}
              onGrow={() => router.push({ pathname: '/grow-next', params: { plant: f.plantId, inspiredBy: f.growerId } })}
              onOpenPlant={() => router.push({ pathname: '/grow/[id]', params: { id: f.growId } })}
              onOpenGrower={() => router.push({ pathname: '/grower/[id]', params: { id: f.growerId } })}
            />
            {stakeAfter(i) ? (<><Divider /><StakeBlock stake={stakeAfter(i)!} /></>) : null}
          </View>
        );
      })}
      {leftover.map((st) => <View key={st.id}><Divider /><StakeBlock stake={st} /></View>)}
      {tab === 'today' ? <FactBlock divided /> : null}
      <GuessSheet growId={guess} onClose={() => setGuess(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {},
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 12, height: 3, borderRadius: 2, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.accentText },
  feed: { gap: 0 },
  sprouts: { gap: space.sm, paddingBottom: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: space.sm },
});
