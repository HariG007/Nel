import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { MAX_PAUSE_DAYS, activeWeatherPause, deviceOnIst, getPlant, harvestRest, istDayKey, type MessageKey, gardenSummary, istMidnightLocal, minutesLeftToday, nextSlot, plantSlots, space, ARCHIVE_DAYS, type Grow, type Me } from '@nel/shared';
import { useAppStatus, useDismissPlusCard, useDismissPollPrompt, useFeed, useGarden, useMe, usePastCrops, usePlusCard, usePollPrompt, failureOf } from '../../src/services';
import { PollBlock } from '../../src/features/polls/PollBlock';
import { useQueue } from '../../src/state/queue';
import { usePrefs } from '../../src/state/prefs';
import { FactBlock } from '../../src/features/watch/Extras';
import { useT } from '../../src/lib/i18n';
import { plantArt, plantPhoto } from '../../src/lib/photos';
import { PLANT_CATEGORY as CATEGORY } from '../../src/lib/plantCategory';
import { placeLabel, cityLabel } from '../../src/lib/place';
import { clockText, shortDay } from '../../src/lib/dates';
import {
  ActionCard, AddCard, Banner, Card, Carousel, ComingSoonCard, EmptyState, ErrorState, InfoPill, Inset, ListRow,
  MediaCard, MediaSkeleton, PlusNudge, Screen, SearchBar, SectionHeader, Segmented, Txt, useCardWidth,
} from '../../src/ui';

const needsSnap = (g: Grow) => g.status === 'snap_today' || g.status === 'at_risk';
const snap = (growId?: string) => router.push(growId ? { pathname: '/camera', params: { growId } } : '/camera');
const growNext = () => router.push('/grow-next');

type View_ = 'garden' | 'care';

/**
 * Home (My Garden). One scrolling page: search, then a My garden / Care toggle above the content.
 * My garden: plants growing now (the section opens the Grow next deep-dive page), today's streak nudge and
 * growers nearby. Care: feeding, freezes, pause, privacy and Sprout+.
 */
export default function GardenScreen() {
  const t = useT();
  const me = useMe();
  const garden = useGarden();
  const feed = useFeed('nearby');
  const [view, setView] = useState<View_>('garden');
  const queued = useQueue((s) => s.items.filter((i) => i.state !== 'expired').length);
  const prompt = usePollPrompt();
  const plus = usePlusCard();
  const refresh = () => { me.refetch(); garden.refetch(); feed.refetch(); prompt.refetch(); plus.refetch(); };

  return (
    <Screen flush nav="menu" title={t('tab.garden')} onRefresh={refresh} refreshing={garden.isRefetching || feed.isRefetching}>
      <Inset gap={space.md}>
        <View style={styles.searchRow}>
          <SearchBar placeholder={t('home.search')} onPress={() => router.push('/search')} />
        </View>
        <Segmented<View_>
          value={view}
          onChange={setView}
          options={[{ key: 'garden', label: t('home.cat.garden') }, { key: 'care', label: t('home.cat.care') }]}
        />
        {queued > 0 ? (
          <InfoPill icon="cloud-offline-outline" text={queued === 1 ? t('queue.bannerOne') : t('queue.bannerMany', { n: queued })} onPress={() => router.push('/queue')} />
        ) : null}
      </Inset>
      {view === 'garden' ? (
        <MyGardenPage me={me.data} garden={garden} feed={feed} prompt={prompt} plus={plus.data ?? null} onRetry={refresh} />
      ) : (
        <CarePage me={me.data} />
      )}
    </Screen>
  );
}

type GardenQuery = ReturnType<typeof useGarden>;
type FeedQuery = ReturnType<typeof useFeed>;

function MyGardenPage({ me, garden, feed, prompt, plus, onRetry }: {
  me: Me | undefined; garden: GardenQuery; feed: FeedQuery; prompt: ReturnType<typeof usePollPrompt>; plus: { shownOn: string } | null; onRetry: () => void;
}) {
  const dismiss = useDismissPollPrompt();
  const dismissPlus = useDismissPlusCard();
  const appStatus = useAppStatus();
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const past = usePastCrops();
  const cardW = useCardWidth();
  const grows = garden.data ?? [];
  const sum = gardenSummary(grows);
  const total = me ? plantSlots(me.xp, me.harvests) : 2;
  const slotsLeft = Math.max(0, total - grows.length);
  const next = me ? nextSlot(me.xp, me.harvests) : null;
  const nearby = feed.data ?? [];
  const left = minutesLeftToday(new Date());
  const leftText = left >= 60 ? t('garden.left.hm', { h: Math.floor(left / 60), m: left % 60 }) : t('garden.left.m', { m: left });
  const offset = new Date().getTimezoneOffset();
  const midnight = istMidnightLocal(offset);
  const firstAtRisk = grows.find((g) => g.status === 'at_risk');
  const today = istDayKey(new Date());
  // A regional weather pause the console declared (PRD 16.5); browse-only accounts have no city to pause.
  const weather = me && !me.browseOnly ? activeWeatherPause(appStatus.data, me.city, today) : null;
  // After a harvest with nothing growing, the streak rests while the next crop is set up (PRD 16.4).
  const rest = me && garden.isSuccess ? harvestRest({ harvestedOn: me.lastHarvestOn ?? null, activePlants: grows.length, today }) : null;

  /** One card's badge, second line and what a tap does, from the plant's live state. */
  const view = (g: Grow) => {
    const due = needsSnap(g);
    const badge =
      g.status === 'at_risk' ? { label: t('garden.badge.atRisk'), tone: 'dark' as const, icon: 'flame' as const }
      : g.needsHelp && due ? { label: t('garden.badge.help'), tone: 'dark' as const, icon: 'medkit-outline' as const }
      : g.status === 'paused' ? { label: t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? '', locale) }), tone: 'light' as const, icon: 'airplane' as const }
      : g.status === 'done_today' ? { label: t('home.doneToday'), tone: 'light' as const, icon: 'checkmark' as const }
      : g.optionalToday ? { label: t('garden.badge.optional'), tone: 'light' as const }
      : { label: t('home.snapToday'), tone: 'accent' as const };
    const line =
      g.needsHelp && due ? t('garden.line.help', { n: g.missedDays, days: ARCHIVE_DAYS })
      : g.status === 'paused' ? t('garden.line.paused')
      : g.optionalToday ? t('garden.line.optional')
      : g.harvestReady ? t('garden.line.ready')
      : g.nextTask;
    const name = getPlant(g.plantId).name[locale];
    // Card opens the plant page; the footer snaps straight away when a snap is due, else says where it stands.
    const footer =
      due ? { label: t('garden.snapNow'), icon: 'camera' as const, onPress: () => snap(g.id), a11yLabel: `${t('garden.snapNow')}: ${name}` }
      : g.status === 'done_today' ? { label: t('home.doneToday'), icon: 'checkmark' as const }
      : g.status === 'paused' ? { label: t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? '', locale) }), icon: 'airplane' as const }
      : { label: t('garden.snapNow'), icon: 'camera' as const, onPress: () => snap(g.id), a11yLabel: `${t('garden.snapNow')}: ${name}` };
    return { due, badge, line, footer };
  };

  return (
    <>
      {weather ? (
        <Inset>
          <Banner
            tone="accent"
            icon="rainy-outline"
            title={t(`garden.weather.${weather.reason}` as MessageKey, { city: cityLabel(me?.city) })}
            body={t('garden.weather.body', { date: shortDay(weather.to, locale) })}
          />
        </Inset>
      ) : null}
      {firstAtRisk && me ? (
        <Inset>
          <Banner
            icon="flame"
            title={t('garden.atRisk.title', { n: me.streak.current })}
            body={t('garden.atRisk.body', { left: leftText })}
            onPress={() => snap(firstAtRisk.id)}
            actionLabel={t('garden.snapNow')}
          />
        </Inset>
      ) : null}

      <View style={styles.block}>
        <Inset><SectionHeader title={t('home.growing')} onOpen={growNext} /></Inset>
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
                icon="seedling-outline"
                scene="tray"
                title={t('state.empty.garden.title')}
                body={me?.role === 'watcher' ? t('garden.watcher.body') : rest ? t(rest.daysLeft === 0 ? 'garden.rest.last' : 'garden.rest.body', { date: shortDay(rest.until, locale), n: me?.streak.current ?? 0 }) : t('state.empty.garden.body')}
                action={{ label: t('home.startPlant'), onPress: growNext }}
              />
            </Card>
          </Inset>
        ) : (
          <Carousel itemWidth={cardW} label={t('home.growing')}>
            {grows.map((g) => {
              const v = view(g);
              return (
                <MediaCard
                  key={g.id}
                  width={cardW}
                  source={g.photoUrl ? { uri: g.photoUrl } : plantPhoto(g.plantId)}
                  art={{
                    image: plantArt(g.plantId),
                    // The grower's latest snap stays in view as a small round picture on the card.
                    inset: g.photoUrl ? { uri: g.photoUrl } : g.lastSnapOn ? plantPhoto(g.plantId) : null,
                    insetLabel: t('garden.lastSnap'),
                  }}
                  title={getPlant(g.plantId).name[locale]}
                  lines={[`${t('home.dayOf', { n: g.day, total: g.totalDays })} · ${t(CATEGORY[g.plantId])}`, v.line]}
                  badge={v.badge}
                  footer={v.footer}
                  onPress={() => router.push({ pathname: '/plant/[id]', params: { id: g.id } })}
                />
              );
            })}
            <AddCard
              width={cardW}
              label={t('home.startPlant')}
              sub={slotsLeft > 0 ? t('home.slotsFree', { count: slotsLeft }) : t('home.slotsFull')}
              onPress={growNext}
            />
          </Carousel>
        )}
        {me && grows.length > 0 ? (
          <Inset>
            <Txt variant="small" tone="textMuted">
              {t('garden.slots', { used: grows.length, total })}
              {next ? ` ${next.orFirstHarvest ? t('garden.slots.nextOr', { n: next.slot, xp: next.xp.toLocaleString('en-IN') }) : t('garden.slots.next', { n: next.slot, xp: next.xp.toLocaleString('en-IN') })}` : ''}
            </Txt>
          </Inset>
        ) : null}
      </View>

      {me && grows.length > 0 && !firstAtRisk ? (
        <Inset>
          <InfoPill
            icon={sum.due > 0 ? 'flame' : 'shield-checkmark'}
            text={
              sum.due > 0
                ? (me.streak.current > 0 && sum.done === 0 ? t('home.streakNudge', { count: me.streak.current }) : sum.done > 0 ? t('garden.summary', { due: sum.due, done: sum.done }) : t('home.streakStart'))
                : sum.done > 0 ? t('home.streakSafe', { count: me.streak.current }) : t('garden.summary.optional')
            }
            onPress={sum.due > 0 ? () => snap() : undefined}
          />
        </Inset>
      ) : null}

      {/* The marketplace poll, after Day 5 or a harvest, at most every 2 weeks (PRD 7.6). */}
      {prompt.data ? (
        <Inset>
          <PollBlock poll={prompt.data} onDismiss={prompt.data.myVote ? undefined : () => dismiss.mutate(prompt.data!.id)} testID="garden-poll" />
        </Inset>
      ) : plus ? (
        // One quiet Sprout+ card at most once a week, never with a streak at risk or beside the poll (PRD 22.8.2).
        <Inset>
          <PlusNudge
            title={t('pc.title')}
            body={t('pc.body')}
            action={t('pc.cta')}
            closeLabel={t('pc.notNow')}
            onPress={() => router.push('/plus')}
            onClose={() => dismissPlus.mutate()}
          />
        </Inset>
      ) : null}

      {past.data && past.data.length > 0 ? (
        <View style={styles.block}>
          <Inset><SectionHeader title={t('harvest.past')} /></Inset>
          <Inset gap={space.xs}>
            {past.data.slice(0, 5).map((p) => (
              <ListRow
                key={p.growId}
                source={p.photoUrl ? { uri: p.photoUrl } : plantPhoto(p.plantId)}
                art={plantArt(p.plantId, 'thumb')}
                heading={getPlant(p.plantId).name[locale]}
                body={p.status === 'harvested'
                  ? t('harvest.past.harvested', { date: shortDay(p.endedOn, locale), days: p.days })
                  : t('harvest.past.failed', { date: shortDay(p.endedOn, locale) })}
                done={p.status === 'harvested'}
                onPress={() => router.push({ pathname: p.status === 'harvested' ? '/harvested/[id]' : '/learned/[id]', params: { id: p.growId } })}
              />
            ))}
          </Inset>
        </View>
      ) : null}

      {!deviceOnIst(-offset) && me && grows.length > 0 ? (
        <Inset><InfoPill icon="time-outline" text={t('garden.ist', { time: clockText(midnight.hour, midnight.minute) })} /></Inset>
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
                lines={[`${f.growerNickname} · ${t('home.dayOf', { n: f.day, total: f.totalDays })}`, placeLabel(t, f.city, f.distanceBand)]}
                meta={{ icon: 'heart', value: String(f.cheers), label: t('watch.cheers', { count: f.cheers }) }}
                onPress={() => router.navigate('/watch')}
              />
            ))}
          </Carousel>
        )}
      </View>

      <FactBlock />
    </>
  );
}

function CarePage({ me }: { me: Me | undefined }) {
  const t = useT();
  const garden = useGarden();
  // Feeding plans live on each plant's page; open the first plant that is growing, or Grow next with none.
  const firstGrow = garden.data?.[0];
  const openFeeding = () => (firstGrow ? router.push({ pathname: '/plant/[id]', params: { id: firstGrow.id } }) : growNext());
  return (
    <>
      <Inset><Txt tone="textMuted">{t('home.care.subtitle')}</Txt></Inset>
      <Inset gap={space.sm}>
        <ActionCard icon="water" title={t('home.care.feed.title')} body={t('home.care.feed.body')} accent={t('home.care.feed.accent')} action={t('home.care.open')} onPress={openFeeding} />
        <ActionCard icon="snow" title={t('home.care.freeze.title')} body={t('home.care.freeze.body')} accent={me ? t('home.care.freeze.accent', { count: me.streak.freezes }) : undefined} action={t('home.care.learn')} onPress={() => router.push('/streak')} />
        <ActionCard icon="airplane" title={t('home.care.pause.title')} body={t('home.care.pause.body')} accent={t('home.care.pause.accent', { count: MAX_PAUSE_DAYS })} action={t('home.care.learn')} onPress={() => router.push('/streak')} />
        <ActionCard icon="shield-checkmark" title={t('home.care.privacy.title')} body={t('home.care.privacy.body')} accent={t('home.care.privacy.accent')} action={t('home.care.learn')} onPress={() => router.push('/privacy')} />
        <ActionCard icon="sparkles" title={t('plus.name')} body={t('home.care.plus.body')} accent={t('home.care.plus.accent')} action={t('home.care.learn')} onPress={() => router.push('/plus')} />
      </Inset>
      <Inset><ComingSoonCard icon="book-outline" title={t('home.care.soonTitle')} body={t('home.care.soonBody')} /></Inset>
    </>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row' },
  block: { gap: 14 },
});
