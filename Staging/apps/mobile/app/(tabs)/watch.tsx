import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  bandCounts, color as colors, DISCOVER_ALL, discoverFacets, discoverPosts, DISTANCE_BANDS, formatIstClock, getPlant, LOCALE_LABEL,
  nearbyPosts, settleFilter, space, sproutQueue, watcherProgress,
  type CheerReaction, type DiscoverFilter, type DistanceBand, type FeedItem, type FollowState, type Locale, type Me, type MessageKey,
} from '@nel/shared';
import { useFeed, useGarden, useMe, useSetFollow, useStakes, failureOf } from '../../src/services';
import { usePrefs } from '../../src/state/prefs';
import { useDrawer } from '../../src/state/drawer';
import { seenToday, useSeenSprouts } from '../../src/state/sprouts';
import { useCheerAction, useCheersToday, useReactions } from '../../src/features/watch/cheer';
import { GuessSheet } from '../../src/features/watch/GuessSheet';
import { FactBlock, ImpactBlock, InviteBlock, RevealBlock, StakeBlock } from '../../src/features/watch/Extras';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { DISTANCE_BAND, placeLabel } from '../../src/lib/place';
import { FollowRequestsBlock } from '../../src/features/watch/Requests';
import {
  CategoryPager, Chip, RoundButton, Divider, EmptyState, ErrorState, FeedPost, FeedPostSkeleton, GrowerSuggestion, Icon, InfoPill, Inset, SproutStrip, Txt,
  type Category,
} from '../../src/ui';

type Tab = 'today' | 'following' | 'nearby' | 'discover';
const TABS: Tab[] = ['today', 'following', 'nearby', 'discover'];
/** Growth order for the Discover stage row. */
const STAGE_ORDER = ['sown', 'sprouted', 'first_leaves', 'ready'];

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
  const openDrawer = useDrawer((s) => s.show);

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
  // "Find growers" and an empty Following both open Discover.
  const [show, setShow] = useState<{ index: number; id: number } | null>(null);
  const openDiscover = () => setShow({ index: TABS.indexOf('discover'), id: Date.now() });
  const page = (tab: Tab) => <FeedPage key={tab} tab={tab} me={me.data} coldStart={coldStart} following={followingFeed.data} picks={picks} onReact={react} onFind={openDiscover} />;

  return (
    <CategoryPager
      bar={{
        title: t('tab.watch'),
        leading: <RoundButton icon="menu" label={t('nav.menu')} onPress={openDrawer} />,
        actions: <RoundButton icon="person-add-outline" label={t('watch.findGrowers')} onPress={openDiscover} />,
      }}
      sub={
        <View style={styles.lead}>
          <Txt variant="h1" accessibilityRole="header">{t('tab.watch')}</Txt>
          {/* The watcher-streak nudge (PRD 6.4): one quiet line; the full sentence is for screen readers. */}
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
        </View>
      }
      items={items}
      onRefresh={refresh}
      refreshing={refreshing}
      show={show}
      pages={TABS.map(page)}
    />
  );
}

function FeedPage({ tab, me, coldStart, following, picks, onReact, onFind }: {
  tab: Tab; me: Me | undefined; coldStart: boolean; following: FeedItem[] | undefined; picks: Record<string, CheerReaction>;
  onReact: (item: FeedItem, r: CheerReaction) => void;
  onFind: () => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const feed = useFeed(tab);
  const [band, setBand] = useState<DistanceBand | 'all'>('all');
  const [picked, setPicked] = useState<DiscoverFilter>(DISCOVER_ALL);
  const follow = useSetFollow();
  const [follows, setFollows] = useState<Record<string, FollowState>>({});
  const [guess, setGuess] = useState<string | null>(null);
  const data = feed.data ?? [];

  // Nearby (S11): your city only, nearest band first; a band chip narrows it. Discover (S12): plant, stage and
  // language, offering only choices that lead to posts.
  const myCity = me && !me.browseOnly ? me.city : null;
  const counts = useMemo(() => bandCounts(data, myCity), [data, myCity]);
  const facets = useMemo(() => discoverFacets(data, picked, STAGE_ORDER), [data, picked]);
  const filter = settleFilter(picked, facets);
  const shown = tab === 'nearby' ? nearbyPosts(data, myCity, band) : tab === 'discover' ? discoverPosts(data, filter) : data;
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
    if (tab === 'following') {
      return (
        <>
          <FollowRequestsBlock />
          <Inset><EmptyState icon="people-outline" title={t('following.empty')} body={t('following.emptyBody')} action={{ label: t('following.find'), onPress: onFind }} /></Inset>
        </>
      );
    }
    if (tab === 'nearby') {
      return me?.browseOnly ? (
        <Inset><EmptyState icon="location-outline" title={t('nearby.noArea')} body={t('nearby.noAreaBody')} action={{ label: t('following.find'), onPress: onFind }} /></Inset>
      ) : (
        <>
          <Inset><EmptyState icon="location-outline" title={t('nearby.empty', { city: me?.city ?? '' })} body={t('nearby.emptyBody')} /></Inset>
          <Inset><InviteBlock /></Inset>
        </>
      );
    }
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

      {tab === 'today' ? <RevealBlock /> : null}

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
                place={placeLabel(t, f.city, f.distanceBand)}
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

      {tab === 'following' ? (
        <>
          <FollowRequestsBlock />
          <Inset><Txt variant="small" tone="textMuted">{t('following.lead')}</Txt></Inset>
        </>
      ) : null}

      {tab === 'nearby' && myCity ? (
        <View style={styles.head}>
          <Inset gap={2}>
            <Txt variant="h3" accessibilityRole="header">{t('nearby.lead', { city: myCity })}</Txt>
            <Txt variant="small" tone="textMuted">{t('nearby.note')}</Txt>
          </Inset>
          <ChipRow>
            <Chip label={t('watch.all')} selected={band === 'all'} onPress={() => setBand('all')} />
            {DISTANCE_BANDS.map((b) => (
              <Chip key={b} label={`${t(DISTANCE_BAND[b])} · ${counts[b]}`} selected={band === b} onPress={() => setBand(b)} />
            ))}
          </ChipRow>
          {shown.length === 0 ? <Inset><Txt tone="textMuted">{t('nearby.bandEmpty')}</Txt></Inset> : null}
        </View>
      ) : null}

      {tab === 'discover' ? (
        <View style={styles.head}>
          <Inset><Txt variant="small" tone="textMuted">{t('discover.lead')}</Txt></Inset>
          <FacetRow
            label={t('discover.plant')}
            all={t('watch.all')}
            value={filter.plant}
            options={facets.plant.map((x) => ({ key: x.key, label: getPlant(x.key as FeedItem['plantId']).name[locale] }))}
            onPick={(v) => setPicked({ ...filter, plant: v })}
          />
          <FacetRow
            label={t('discover.stage')}
            all={t('watch.all')}
            value={filter.stage}
            options={facets.stage.map((x) => ({ key: x.key, label: t(`stage.${x.key}` as MessageKey) }))}
            onPick={(v) => setPicked({ ...filter, stage: v })}
          />
          <FacetRow
            label={t('discover.language')}
            all={t('watch.all')}
            value={filter.language}
            options={facets.language.map((x) => ({ key: x.key, label: LOCALE_LABEL[x.key as Locale] ?? x.key }))}
            onPick={(v) => setPicked({ ...filter, language: v })}
          />
          <Inset>
            <View style={styles.countRow}>
              <Txt variant="small" tone="textMuted" style={styles.flex}>{shown.length === 1 ? t('discover.countOne') : t('discover.count', { count: shown.length })}</Txt>
              {filter.plant !== 'all' || filter.stage !== 'all' || filter.language !== 'all' ? (
                <Chip label={t('discover.clear')} icon="close" selected={false} onPress={() => setPicked(DISCOVER_ALL)} />
              ) : null}
            </View>
          </Inset>
        </View>
      ) : null}

      {shown.map((f, i) => {
        const plant = getPlant(f.plantId).name[locale];
        const left = Math.max(0, f.totalDays - f.day);
        const picked = picks[f.growId];
        return (
          <View key={f.id}>
            {/* Today opens on the impact card, so its first post needs no line above it. */}
            {i > 0 || tab !== 'today' ? <Divider /> : null}
            <FeedPost
              grower={f.growerNickname}
              place={placeLabel(t, f.city, f.distanceBand)}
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

/** A row of chips that scrolls sideways, starting at the page gutter. */
function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/** One Discover filter (plant, stage or language): a small label, then All and each choice that has posts. */
function FacetRow({ label, all, value, options, onPick }: {
  label: string; all: string; value: string; options: Array<{ key: string; label: string }>; onPick: (key: string) => void;
}) {
  return (
    <View style={styles.facet} accessibilityLabel={label}>
      <Inset><Txt variant="smallStrong" tone="textMuted">{label}</Txt></Inset>
      <ChipRow>
        <Chip label={all} selected={value === 'all'} onPress={() => onPick('all')} />
        {options.map((o) => <Chip key={o.key} label={o.label} selected={value === o.key} onPress={() => onPick(o.key)} />)}
      </ChipRow>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lead: { gap: space.xxs },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 12, height: 3, borderRadius: 2, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.accentText },
  feed: { gap: 0 },
  sprouts: { gap: space.sm, paddingBottom: space.md },
  head: { gap: space.sm, paddingBottom: space.sm },
  chipRow: { gap: space.xs, paddingHorizontal: space.gutter },
  facet: { gap: space.xxs },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
});
