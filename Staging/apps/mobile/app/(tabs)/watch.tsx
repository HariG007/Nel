import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  addDays, bandCounts, DEFAULT_CHEER, DISCOVER_ALL, discoverFacets, DISTANCE_BANDS, matchesDiscover, formatIstClock, getPlant,
  istDayKey, settleFilter, space, splitDigest, SPONSOR_FEED_AFTER, sproutQueue, watcherProgress,
  type CheerReaction, type DiscoverFilter, type Locale, type DistanceBand, type FeedItem, type FollowState, type Me,
} from '@nel/shared';
import { useProgressive } from '../../src/lib/progressive';
import { useFeed, useFollowRequests, useGarden, useMe, useSetFollow, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import { useDrawer } from '../../src/state/drawer';
import { useWatchNav } from '../../src/state/watchNav';
import { seenToday, useSeenSprouts } from '../../src/state/sprouts';
import { useCheerAction, useCheerGuard, useCheersToday, useReactions } from '../../src/features/watch/cheer';
import { FactBlock, InviteBlock, RevealBlock } from '../../src/features/watch/Extras';
import { FeedFallback } from '../../src/features/watch/FeedFallback';
import { useSeenPosts } from '../../src/state/seenPosts';
import { CheerGoal } from '../../src/features/watch/CheerGoal';
import { useT } from '../../src/lib/i18n';
import { shortDay, weekdayMid } from '../../src/lib/dates';
import { plantPhoto, postPhoto } from '../../src/lib/photos';
import { DISTANCE_BAND, placeLabel } from '../../src/lib/place';
import { DiscoverFilterSheet, STAGE_ORDER, useFacetLabel } from '../../src/features/watch/DiscoverFilters';
import {
  CategoryPager, Chip, FilterBar, FilterButton, RoundButton, TipBanner, Divider, EmptyState, ErrorState, FeedPost, FeedStatus, FeedPostSkeleton, GrowerSuggestion, InfoPill, Inset, SproutStrip, TodayDigest, Txt,
  type Category,
} from '../../src/ui';
import { SponsorFeedCard } from '../../src/features/sponsors/SponsorFeedCard';

// Following lives on its own page (the people button, top right); Watch keeps three tabs that do not swipe.
type Tab = 'today' | 'nearby' | 'discover';
const TABS: Tab[] = ['today', 'nearby', 'discover'];

/**
 * Watch (PRD 6.1 to 6.4): flat and minimal. The title in the bar like every tab, today's cheer goal beside it
 * (founder, 27 Dec 2026), text tabs with a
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

  // A pull to refresh: what was on screen counts as seen, so the server brings up what is new (founder, 31 Dec 2026).
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    useSeenPosts.getState().commit();
    try {
      await qc.invalidateQueries({ queryKey: ['feed'] });
    } catch { /* the pages keep what they had and say why */ } finally {
      setRefreshing(false);
    }
  };

  const items: Category[] = [
    { key: 'today', label: t('watch.tab.today') },
    { key: 'nearby', label: t('watch.tab.nearby') },
    { key: 'discover', label: t('watch.tab.discover') },
  ];
  // Cold start (PRD 3.3, 6.1): nobody followed yet. Latched for this visit so the list does not vanish the
  // moment someone taps Follow.
  const followingFeed = useFeed('following');
  const [coldStart, setColdStart] = useState(false);
  useEffect(() => {
    // Fewer than three people followed with anything today: suggest growers to follow (founder, 31 Dec 2026).
    if (followingFeed.isSuccess && new Set(followingFeed.data.map((f) => f.growerId)).size < 3) setColdStart(true);
  }, [followingFeed.isSuccess, followingFeed.data]);
  // Another screen can ask for a page (the Following page's "Discover growers").
  const request = useWatchNav((s) => s.request);
  const show = request ? { index: TABS.indexOf(request.tab), id: request.id } : null;
  const requests = useFollowRequests();
  const pending = requests.data?.length ?? 0;
  const suggestFeed = useFeed('suggest');
  const discoverFeed = useFeed('discover');
  const page = (tab: Tab) => <FeedPage key={tab} tab={tab} me={me.data} coldStart={coldStart} following={followingFeed.data} suggestPool={suggestFeed.data} othersPool={discoverFeed.data} picks={picks} onReact={react} />;

  return (
    <CategoryPager
      // Only Watch tucks the tab bar away while scrolling the feed (founder, 31 Dec 2026).
      hideTabBar
      bar={{
        title: t('tab.watch'),
        leading: <RoundButton icon="menu" label={t('nav.menu')} onPress={openDrawer} testID="menu-button" />,
        actions: (
          <>
            <CheerGoal growers={progress.growers} target={progress.target} done={progress.done} />
            <RoundButton icon="search-outline" label={t('search.title')} onPress={() => router.push('/search')} testID="watch-search" />
            <RoundButton
              icon="people-outline"
              label={pending === 0 ? t('following.title') : pending === 1 ? t('following.a11yOne') : t('following.a11y', { count: pending })}
              badge={pending}
              onPress={() => router.push({ pathname: '/following', params: { tab: 'following' } })}
            />
          </>
        ),
      }}
      items={items}
      onRefresh={refresh}
      refreshing={refreshing}
      show={show}
      swipe={false}
      pages={TABS.map(page)}
    />
  );
}

function FeedPage({ tab, me, coldStart, following, suggestPool, othersPool, picks, onReact }: {
  tab: Tab; me: Me | undefined; coldStart: boolean; following: FeedItem[] | undefined; suggestPool: FeedItem[] | undefined;
  othersPool: FeedItem[] | undefined;
  picks: Record<string, CheerReaction>;
  onReact: (item: FeedItem, r: CheerReaction | null, opts?: { quiet?: boolean }) => Promise<boolean>;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const feed = useFeed(tab);
  const [band, setBand] = useState<DistanceBand | 'all'>('all');
  const tips = usePrefs((s) => s.tips);
  const dismissTip = usePrefs((s) => s.dismissTip);
  const openWatch = useWatchNav((s) => s.open);
  const [picked, setPicked] = useState<DiscoverFilter>(DISCOVER_ALL);
  const follow = useSetFollow();
  const [follows, setFollows] = useState<Record<string, FollowState>>({});
  const pinned = useRef<string[] | null>(null);
  const data = feed.data ?? [];

  // Nearby (S11): your city only, nearest band first; a band chip narrows it. Discover (S12): plant, stage and
  // language, offering only choices that lead to posts.
  const myCity = me && !me.browseOnly ? me.city : null;
  const counts = useMemo(() => bandCounts(data, myCity), [data, myCity]);
  const facets = useMemo(() => discoverFacets(data, picked, STAGE_ORDER), [data, picked]);
  const filter = settleFilter(picked, facets);
  const [sheet, setSheet] = useState(false);
  const facetLabel = useFacetLabel();
  const active = (['plant', 'stage', 'language'] as const).filter((k) => filter[k] !== 'all').length;
  // Quick chips: the three plants with the most posts under the other filters, plus the picked one if it is not among them.
  const quickPlants = [...new Set([...facets.plant.slice(0, 3).map((x) => x.key), ...(filter.plant !== 'all' ? [filter.plant] : [])])];
  // Today's snap days from people I follow fold into one card at the top only when more than three of them snapped
  // (founder, 31 Dec 2026); fewer stay as ordinary rows.
  const followSet = useMemo(() => new Set((following ?? []).map((f) => f.growerId)), [following]);
  const split = useMemo(() => (tab === 'today' && me ? splitDigest(data, { meId: me.id, following: followSet }) : { digest: [] as FeedItem[], rest: data }), [tab, me, data, followSet]);
  const digest = split.digest;
  // The server ranks every page (buildFeed); here the band chip and Discover filters only narrow it, in its order.
  const shown = useMemo(() => (
    tab === 'nearby' ? data.filter((x) => band === 'all' || x.distanceBand === band)
      : tab === 'discover' ? data.filter((x) => matchesDiscover(x, filter))
        : split.rest
  ), [tab, data, band, filter, split.rest]);
  // The first posts paint at once; the rest mount just after the tab settles (PRD 17.11).
  const visible = useProgressive(shown.length, `${tab}:${band}:${JSON.stringify(filter)}`);
  // Note what is on screen (no re-render: the store is read only when a feed is fetched).
  useEffect(() => { useSeenPosts.getState().note(shown.slice(0, visible).map((x) => x.id)); }, [shown, visible]);
  const reactions = useReactions();
  const guard = useCheerGuard();
  const cheered = useCallback((name: string) => t('watch.cheeredAs', { name }), [t]);
  const garden = useGarden();
  const seen = useSeenSprouts();
  // The strip plays in the same order as the player (PRD 6.1), so a tap opens the player at that sprout.
  // Sprouts draw on everyone who snapped today (Today plus Discover, which holds the people I do not follow yet);
  // sproutQueue keeps them to people I follow once three of them have one.
  const sprouts = useMemo(() => (tab === 'today' && me ? sproutQueue([...data, ...(othersPool ?? [])], {
    meId: me.id,
    city: me.browseOnly ? null : me.city,
    following: new Set((following ?? []).map((f) => f.growerId)),
    myPlants: new Set((garden.data ?? []).map((g) => g.plantId)),
  }) : []), [tab, me, data, othersPool, following, garden.data]);
  const watched = seenToday(seen, new Date());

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
    if (tab === 'nearby' && me?.browseOnly) {
      return <Inset><EmptyState icon="location-outline" title={t('nearby.noArea')} body={t('nearby.noAreaBody')} action={{ label: t('following.find'), onPress: () => openWatch('discover') }} /></Inset>;
    }
    // Never a blank page: the month's top growers on a podium, or "be the first" when there is nobody yet.
    return <FeedFallback tab={tab} city={myCity} />;
  }

  // Suggested growers by language, then city (PRD 3.3); always one Welcome Crew grower among them (PRD 6.1).
  // The pool is every grower I do not follow yet (the server's suggest list), then anyone on Today; the rows stay put
  // for this visit once shown, so following someone turns their button to Following instead of moving the list.
  let suggestions: FeedItem[] = [];
  if (tab === 'today' && me && coldStart) {
    const pool = new Map<string, FeedItem>();
    for (const f of [...(suggestPool ?? []), ...data]) if (f && !pool.has(f.growerId)) pool.set(f.growerId, f);
    const kept = pinned.current;
    if (kept && kept.length && kept.every((id) => pool.has(id))) suggestions = kept.map((id) => pool.get(id)!);
    else {
      const followed = new Set((following ?? []).map((f) => f.growerId));
      const ranked = [...pool.values()]
        .filter((f) => f.growerId !== me.id && !followed.has(f.growerId) && (follows[f.growerId] ?? 'none') === 'none')
        .sort((a, b) => Number(b.language === locale) - Number(a.language === locale) || Number(b.city === me.city) - Number(a.city === me.city));
      const crew = ranked.find((f) => f.welcomeCrew);
      suggestions = crew && !ranked.slice(0, 4).includes(crew) ? [...ranked.slice(0, 3), crew] : ranked.slice(0, 4);
      if (suggestions.length) pinned.current = suggestions.map((f) => f.growerId);
    }
  }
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

      {digest.length ? <Digest items={digest} picks={picks} onReact={onReact} /> : null}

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

      {tab === 'nearby' && myCity ? (
        <View style={styles.head}>
          {/* Shown until closed once: where Nearby's places come from, and what is never shown. */}
          {!tips.nearbyPrivacy ? (
            <Inset>
              <TipBanner icon="location-outline" text={t('nearby.tip', { city: myCity })} dismissLabel={t('tip.dismiss')} onDismiss={() => dismissTip('nearbyPrivacy')} />
            </Inset>
          ) : null}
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
          {/* S12: the busiest plants as quick chips; every filter in the sheet behind the fixed Filters button. */}
          <FilterBar
            action={(
              <FilterButton
                label={t('discover.filters')}
                count={active}
                accessibilityLabel={active ? t('discover.filtersA11y', { count: active }) : t('discover.filtersNone')}
                onPress={() => setSheet(true)}
                clearLabel={t('discover.clear')}
                onClear={() => setPicked(DISCOVER_ALL)}
              />
            )}
          >
            {(['stage', 'language'] as const).filter((k) => filter[k] !== 'all').map((k) => (
              <Chip key={k} label={facetLabel(k, filter[k])} icon="close" selected accessibilityLabel={t('discover.remove', { name: facetLabel(k, filter[k]) })} onPress={() => setPicked({ ...filter, [k]: 'all' })} />
            ))}
            <Chip label={t('watch.all')} selected={filter.plant === 'all'} onPress={() => setPicked({ ...filter, plant: 'all' })} />
            {quickPlants.map((k) => (
              <Chip key={k} label={facetLabel('plant', k)} selected={filter.plant === k} onPress={() => setPicked({ ...filter, plant: k })} />
            ))}
          </FilterBar>
          <Inset>
            <Txt variant="small" tone="textMuted">{shown.length === 1 ? t('discover.countOne') : t('discover.count', { count: shown.length })}</Txt>
          </Inset>
          <DiscoverFilterSheet visible={sheet} onClose={() => setSheet(false)} items={data} value={filter} onApply={setPicked} />
        </View>
      ) : null}

      {shown.slice(0, visible).map((f, i) => {
        const plant = getPlant(f.plantId).name[locale];
        const picked = picks[f.growId];
        return (
          <View key={f.id}>
            {/* Today's first post follows the sprouts strip directly; posts after it get a hairline. */}
            {i > 0 || tab !== 'today' ? <Divider /> : null}
            {/* A snap day is a photo-free card (founder, 29 Dec 2026): the photo stayed in the grower's journal. */}
            {f.kind === 'status' ? (
              <FeedStatus
                grower={f.growerNickname}
                place={placeLabel(t, f.city, f.distanceBand)}
                line={t('watch.status', { n: f.day, total: f.totalDays })}
                plant={plant}
                art={plantPhoto(f.plantId)}
                reactions={reactions}
                picked={picked}
                onReact={(key) => onReact(f, key as CheerReaction | null)}
                canCheer={() => guard(f)}
                cheerLabel={t('watch.cheerBtn')}
                cheeredLabel={cheered}
                onOpenPlant={() => router.push({ pathname: '/grow/[id]', params: { id: f.growId } })}
                onOpenGrower={() => router.push({ pathname: '/grower/[id]', params: { id: f.growerId } })}
                testID={`status-${f.id}`}
              />
            ) : (
            <FeedPost
              grower={f.growerNickname}
              place={placeLabel(t, f.city, f.distanceBand)}
              live={postedText(f.postedAt, locale)}
              liveDot={false}
              source={plantPhoto(f.plantId)}
              photoLabel={`${f.growerNickname}, ${plant}`}
              title={plant}
              dayLabel={f.milestone ? (f.milestone.kind === 'streak' ? t('watch.badge.streak', { n: f.milestone.value }) : f.milestone.kind === 'harvest' ? t('watch.badge.harvest') : t('watch.badge.level', { n: f.milestone.value })) : t('home.dayOf', { n: f.day, total: f.totalDays })}
              collage={f.photos.length ? f.photos.map((uri) => postPhoto(uri) ?? plantPhoto(f.plantId)) : undefined}
              pageLabel={(page, count) => t('watch.photoOf', { page, count })}
              note={f.note || undefined}
              harvestLabel={harvestText(f, t, locale)}
              photoDays={f.photoDays && f.photoDays.length === f.photos.length ? f.photoDays.map((n) => t('jr.day', { n })) : undefined}
              moreLabel={t('watch.more')}
              lessLabel={t('watch.less')}
              cheersLabel={t('watch.cheers', { count: f.cheers })}
              reactions={reactions}
              picked={picked}
              onReact={(key) => onReact(f, key as CheerReaction | null)}
              canCheer={() => guard(f)}
              cheerLabel={t('watch.cheerBtn')}
              cheeredLabel={cheered}
              growLabel={t('watch.grow')}
              kicker={f.reason === 'suggested' ? t('feed.reason.suggested') : f.reason === 'top' ? t('feed.reason.top') : undefined}
              onGrow={() => router.push({ pathname: '/grow-next', params: { plant: f.plantId, inspiredBy: f.growerId } })}
              onOpenPlant={() => router.push({ pathname: '/grow/[id]', params: { id: f.growId } })}
              onOpenGrower={() => router.push({ pathname: '/grower/[id]', params: { id: f.growerId } })}
            />
            )}
            {tab === 'today' && i === SPONSOR_FEED_AFTER - 1 ? <SponsorFeedCard /> : null}
          </View>
        );
      })}
      {tab === 'today' ? <FactBlock divided /> : null}
    </View>
  );
}

/** A row of chips that scrolls sideways, starting at the page gutter. */
function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/**
 * Today's snaps from people I follow (founder, 30 Dec 2026): one card with their faces and Cheer all. Followers
 * only: they are the people I chose to watch, so one tap cheering them all is a fair shortcut, never a way to
 * reach strangers. Cheer all sends the green heart to each one not cheered yet, one after another, quietly, and
 * stops at the daily cap; one line then says how many it reached.
 */
function Digest({ items, picks, onReact }: {
  items: FeedItem[]; picks: Record<string, CheerReaction>; onReact: (item: FeedItem, r: CheerReaction | null, opts?: { quiet?: boolean }) => Promise<boolean>;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const [busy, setBusy] = useState(false);
  const guard = useCheerGuard();
  const cheerAll = async () => {
    if (busy) return;
    setBusy(true);
    tapFeedback('light', lite);
    let n = 0;
    try {
      for (const f of items) {
        if (picks[f.growId]) continue;
        const ok = await onReact(f, DEFAULT_CHEER, { quiet: true }).catch(() => false);
        if (!ok) break;
        n++;
      }
    } finally {
      setBusy(false);
    }
    if (n > 0) {
      tapFeedback('medium', lite);
      useToast.getState().show(n === 1 ? t('digest.cheeredOne') : t('digest.cheered', { count: n }), 'done');
    }
  };
  const people = items.map((f) => {
    const plant = getPlant(f.plantId).name[locale];
    const on = !!picks[f.growId];
    return {
      key: f.growerId,
      name: f.growerNickname,
      cheered: on,
      label: on ? t('digest.faceOn', { name: f.growerNickname, plant, n: f.day }) : t('digest.face', { name: f.growerNickname, plant, n: f.day }),
      onPress: () => {
        if (on) { router.push({ pathname: '/grow/[id]', params: { id: f.growId } }); return; }
        if (!guard(f)) return;
        selectFeedback(lite);
        void onReact(f, DEFAULT_CHEER);
      },
    };
  });
  return (
    <TodayDigest
      title={items.length === 1 ? t('digest.titleOne', { name: items[0]!.growerNickname }) : t('digest.title', { count: items.length })}
      sub={t(items.length === 1 ? 'digest.subOne' : 'digest.sub')}
      people={people}
      allLabel={t(items.length === 1 ? 'digest.allOne' : 'digest.all')}
      doneLabel={t('digest.done')}
      busy={busy}
      onAll={() => { void cheerAll(); }}
      testID="today-digest"
    />
  );
}

/** A shared post's time: the clock today, else the day (a post is not a live snap, so no "Live"). */
function postedText(iso: string, locale: Locale): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return istDayKey(at) === istDayKey(new Date()) ? formatIstClock(at) : shortDay(istDayKey(at), locale);
}

/** "Harvest · Sat 2 Jan" from the post's day and the plant's total; "Harvest day" once it is due. */
function harvestText(f: FeedItem, t: ReturnType<typeof useT>, locale: Locale): string {
  const at = new Date(f.postedAt);
  const left = Math.max(0, (Number.isFinite(f.totalDays) ? f.totalDays : 0) - (Number.isFinite(f.day) ? f.day : 0));
  if (Number.isNaN(at.getTime())) return left === 0 ? t('watch.harvestDay') : t('watch.toHarvest', { count: left });
  const due = addDays(istDayKey(at), left);
  if (left === 0 || due <= istDayKey(new Date())) return t('watch.harvestDay');
  return t('watch.harvestOn', { date: `${weekdayMid(due, locale)} ${shortDay(due, locale)}` });
}

const styles = StyleSheet.create({
  feed: { gap: 0 },
  sprouts: { gap: space.sm, paddingBottom: space.md },
  head: { gap: space.sm, paddingBottom: space.sm },
  chipRow: { gap: space.xs, paddingHorizontal: space.gutter },
});
