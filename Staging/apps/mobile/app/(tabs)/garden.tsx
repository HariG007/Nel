import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  MAX_PAUSE_DAYS, PLANTS, canStartPlant, getPlant, plantSlots, space, typicalDays,
  type FeedItem, type Grow, type Me, type MessageKey, type Plant, type PlantId,
} from '@nel/shared';
import { useFeed, useGarden, useMe, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import {
  ActionCard, AddCard, Card, Carousel, CategoryPager, ComingSoonCard, EmptyState, ErrorState, InfoPill, Inset,
  MediaCard, MediaSkeleton, PageTitle, SearchBar, SectionHeader, useCardWidth, type Category,
} from '../../src/ui';

/** Short category shown on plant cards. */
const CATEGORY: Record<PlantId, MessageKey> = {
  mustard: 'cat.microgreens', sunflower: 'cat.microgreens', methi: 'cat.microgreens', radish: 'cat.microgreens', wheatgrass: 'cat.microgreens',
  moong: 'cat.sprouts', onion: 'cat.regrow', coriander: 'cat.herb', pudina: 'cat.herb', tulsi: 'cat.herb', curry: 'cat.herb', lemongrass: 'cat.herb',
  palak: 'cat.greens', keerai: 'cat.greens', chilli: 'cat.fruiting', ctomato: 'cat.fruiting', okra: 'cat.fruiting', brinjal: 'cat.fruiting',
};

/** Watchers only ever see a city and one of these bands, never a finer location. */
const BAND: Record<FeedItem['distanceBand'], MessageKey> = {
  same_city: 'band.same_city',
  within_10km: 'band.within_10km',
  within_25km: 'band.within_25km',
};

const soon = (what: string) => () => useToast.getState().show(`${what} arrives in a later phase`);
const needsSnap = (g: Grow) => g.status === 'snap_today' || g.status === 'at_risk';
const snap = () => router.push('/camera');

/**
 * Home (My Garden), following the founder's screen recording: a fixed search pill and three category tabs
 * with a sliding underline, over pages that swipe sideways.
 * 1. My garden: plants growing now, today's streak nudge, growers nearby.
 * 2. Grow next: launch plants to start, plants that unlock later.
 * 3. Care: feeding, freezes, pause, privacy and Sprout+.
 */
export default function GardenScreen() {
  const t = useT();
  const me = useMe();
  const garden = useGarden();
  const feed = useFeed('nearby');
  const refresh = () => { me.refetch(); garden.refetch(); feed.refetch(); };

  const items: Category[] = [
    { key: 'garden', label: t('home.cat.garden'), icon: 'leaf-outline', iconOn: 'leaf' },
    { key: 'next', label: t('home.cat.next'), icon: 'flower-outline', iconOn: 'flower', badge: t('home.new') },
    { key: 'care', label: t('home.cat.care'), icon: 'medkit-outline', iconOn: 'medkit' },
  ];

  return (
    <CategoryPager
      top={
        <View style={styles.searchRow}>
          <SearchBar placeholder={t('home.search')} onPress={soon('Search')} />
        </View>
      }
      items={items}
      onRefresh={refresh}
      refreshing={garden.isRefetching || feed.isRefetching}
      pages={[
        <MyGardenPage key="garden" me={me.data} garden={garden} feed={feed} onRetry={refresh} />,
        <GrowNextPage key="next" me={me.data} grows={garden.data ?? []} />,
        <CarePage key="care" me={me.data} />,
      ]}
    />
  );
}

type GardenQuery = ReturnType<typeof useGarden>;
type FeedQuery = ReturnType<typeof useFeed>;

function MyGardenPage({ me, garden, feed, onRetry }: { me: Me | undefined; garden: GardenQuery; feed: FeedQuery; onRetry: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const cardW = useCardWidth();
  const grows = garden.data ?? [];
  const toSnap = grows.filter(needsSnap);
  const slotsLeft = me ? Math.max(0, plantSlots(me.xp, me.harvests) - grows.length) : 0;
  const nearby = feed.data ?? [];

  return (
    <>
      <View style={styles.block}>
        <Inset><SectionHeader title={t('home.growing')} onOpen={grows.length ? soon('The plant hub') : undefined} /></Inset>
        {garden.isPending ? (
          <Carousel itemWidth={cardW} label={t('state.loading')}>
            <MediaSkeleton width={cardW} />
            <MediaSkeleton width={cardW} />
          </Carousel>
        ) : garden.isError ? (
          <Inset><Card><ErrorState failure={failureOf(garden.error)} onRetry={onRetry} /></Card></Inset>
        ) : grows.length === 0 ? (
          <Inset>
            <Card>
              <EmptyState
                title={t('state.empty.garden.title')}
                body={t('state.empty.garden.body')}
                action={{ label: t('home.startPlant'), onPress: soon('Start a plant') }}
              />
            </Card>
          </Inset>
        ) : (
          <Carousel itemWidth={cardW} label={t('home.growing')}>
            {grows.map((g) => {
              const due = needsSnap(g);
              return (
                <MediaCard
                  key={g.id}
                  width={cardW}
                  source={plantPhoto(g.plantId)}
                  title={getPlant(g.plantId).name[locale]}
                  lines={[`${t('home.dayOf', { n: g.day, total: g.totalDays })} · ${t(CATEGORY[g.plantId])}`, g.nextTask]}
                  badge={due ? { label: t('home.snapToday'), tone: 'accent' } : { label: t('home.doneToday'), tone: 'light' }}
                  corner={due ? { icon: 'camera', label: t('garden.snapNow'), onPress: snap } : undefined}
                  onPress={due ? snap : soon('The plant hub')}
                />
              );
            })}
            <AddCard
              width={cardW}
              label={t('home.startPlant')}
              sub={slotsLeft > 0 ? t('home.slotsFree', { count: slotsLeft }) : t('home.slotsFull')}
              onPress={soon('Start a plant')}
            />
          </Carousel>
        )}
      </View>

      {me && grows.length > 0 ? (
        <Inset>
          <InfoPill
            icon={toSnap.length > 0 ? 'flame' : 'shield-checkmark'}
            text={toSnap.length > 0 ? t('home.streakNudge', { count: me.streak.current }) : t('home.streakSafe', { count: me.streak.current })}
            onPress={toSnap.length > 0 ? snap : undefined}
          />
        </Inset>
      ) : null}

      <View style={styles.block}>
        <Inset><SectionHeader title={t('home.nearby')} onOpen={() => router.navigate('/watch')} /></Inset>
        {feed.isPending ? (
          <Carousel itemWidth={cardW} label={t('state.loading')}>
            <MediaSkeleton width={cardW} />
            <MediaSkeleton width={cardW} />
          </Carousel>
        ) : feed.isError ? (
          <Inset><Card><ErrorState failure={failureOf(feed.error)} onRetry={onRetry} /></Card></Inset>
        ) : nearby.length === 0 ? (
          <Inset><InfoPill icon="people" text={t('home.nearbyEmpty')} /></Inset>
        ) : (
          <Carousel itemWidth={cardW} label={t('home.nearby')}>
            {nearby.map((f) => (
              <MediaCard
                key={f.id}
                width={cardW}
                source={plantPhoto(f.plantId)}
                title={getPlant(f.plantId).name[locale]}
                lines={[`${f.growerNickname} · ${t('home.dayOf', { n: f.day, total: f.totalDays })}`, `${f.city} · ${t(BAND[f.distanceBand])}`]}
                meta={{ icon: 'heart', value: String(f.cheers), label: `${f.cheers} cheers` }}
                corner={{ icon: 'heart-outline', label: `Cheer ${f.growerNickname}`, onPress: soon('Cheers') }}
                onPress={() => router.navigate('/watch')}
              />
            ))}
          </Carousel>
        )}
      </View>
    </>
  );
}

function GrowNextPage({ me, grows }: { me: Me | undefined; grows: Grow[] }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const cardW = useCardWidth();
  const growing = new Set(grows.map((g) => g.plantId));
  const unlocks = { xp: me?.xp ?? 0, harvests: me?.harvests ?? 0, permanent: me?.permanentUnlocks ?? [], sub: me?.sub ?? 'free' };
  const checks = PLANTS.map((p) => ({ p, check: canStartPlant(p.id, unlocks) }));
  const open = checks.filter((c) => c.check.allowed && !growing.has(c.p.id)).map((c) => c.p).sort((a, b) => typicalDays(a) - typicalDays(b));
  const locked = checks.filter((c) => !c.check.allowed);
  const detail = (p: Plant) => `${t('home.next.days', { count: typicalDays(p) })} · ${t(CATEGORY[p.id])}`;

  return (
    <>
      <Inset><PageTitle title={t('home.cat.next')} subtitle={t('home.next.subtitle')} /></Inset>

      <View style={styles.block}>
        <Inset><SectionHeader title={t('home.next.start')} onOpen={open.length ? soon('Start a plant') : undefined} /></Inset>
        {open.length === 0 ? (
          <Inset><InfoPill icon="checkmark" text={t('home.next.allGrowing')} /></Inset>
        ) : (
          <Carousel itemWidth={cardW} label={t('home.next.start')}>
            {open.map((p) => (
              <MediaCard
                key={p.id}
                width={cardW}
                source={plantPhoto(p.id)}
                title={p.name[locale]}
                lines={[detail(p), p.feeding === 'none' ? t('fert.none') : t('home.care.feed.title')]}
                badge={p.feeding === 'none' && typicalDays(p) <= 10 ? { label: t('home.next.easy'), tone: 'accent' } : undefined}
                onPress={soon('Start a plant')}
              />
            ))}
          </Carousel>
        )}
      </View>

      {locked.length > 0 ? (
        <View style={styles.block}>
          <Inset><SectionHeader title={t('home.next.locked')} /></Inset>
          <Carousel itemWidth={cardW} label={t('home.next.locked')}>
            {locked.map(({ p, check }) => (
              <MediaCard
                key={p.id}
                width={cardW}
                source={plantPhoto(p.id)}
                title={p.name[locale]}
                lines={[detail(p), check.allowed ? '' : t('home.next.unlockAt', { path: check.freePath })]}
                badge={{ label: t('home.next.lockedBadge'), tone: 'dark', icon: 'lock-closed' }}
                locked
                onPress={soon('Unlocking plants')}
              />
            ))}
          </Carousel>
        </View>
      ) : null}

      <Inset><ComingSoonCard icon="bulb-outline" title={t('home.next.soonTitle')} body={t('home.next.soonBody')} /></Inset>
    </>
  );
}

function CarePage({ me }: { me: Me | undefined }) {
  const t = useT();
  return (
    <>
      <Inset><PageTitle title={t('home.cat.care')} subtitle={t('home.care.subtitle')} /></Inset>
      <Inset gap={space.sm}>
        <ActionCard icon="water" title={t('home.care.feed.title')} body={t('home.care.feed.body')} accent={t('home.care.feed.accent')} action={t('home.care.open')} onPress={soon('Feeding plans')} />
        <ActionCard icon="snow" title={t('home.care.freeze.title')} body={t('home.care.freeze.body')} accent={me ? t('home.care.freeze.accent', { count: me.streak.freezes }) : undefined} action={t('home.care.learn')} onPress={soon('Streak freezes')} />
        <ActionCard icon="airplane" title={t('home.care.pause.title')} body={t('home.care.pause.body')} accent={t('home.care.pause.accent', { count: MAX_PAUSE_DAYS })} action={t('home.care.learn')} onPress={soon('Pause for travel')} />
        <ActionCard icon="shield-checkmark" title={t('home.care.privacy.title')} body={t('home.care.privacy.body')} accent={t('home.care.privacy.accent')} action={t('home.care.learn')} onPress={soon('Privacy settings')} />
        <ActionCard icon="sparkles" title={t('plus.name')} body={t('home.care.plus.body')} accent={t('home.care.plus.accent')} action={t('home.care.learn')} onPress={soon('Sprout+')} />
      </Inset>
      <Inset><ComingSoonCard icon="book-outline" title={t('home.care.soonTitle')} body={t('home.care.soonBody')} /></Inset>
    </>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row' },
  block: { gap: 14 },
});
