import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { activeWeatherPause, deviceOnIst, getPlant, harvestIn, harvestRest, istDayKey, type MessageKey, gardenSummary, istMidnightLocal, minutesLeftToday, nextSlot, plantSlots, space, ARCHIVE_DAYS, type Grow, type Me } from '@nel/shared';
import { useAppStatus, useDismissPlusCard, useDismissPollPrompt, useGarden, useMe, usePastCrops, usePlusCard, usePollPrompt, failureOf } from '../../src/services';
import { PollBlock } from '../../src/features/polls/PollBlock';
import { useQueue } from '../../src/state/queue';
import { usePrefs } from '../../src/state/prefs';
import { FactBlock } from '../../src/features/watch/Extras';
import { useT } from '../../src/lib/i18n';
import { ART_ASPECT, plantArt, plantPhoto } from '../../src/lib/photos';
import { cityLabel } from '../../src/lib/place';
import { clockText, shortDay } from '../../src/lib/dates';
import {
  BarPill, Banner, Card, Carousel, DotGrid,
  GrassFooter, HEART, EmptyState, ErrorState, GardenAddCard, GardenCard, GardenCardSkeleton, InfoPill, Inset, ListRow,
  PlusNudge, Screen, SearchBar, SectionHeader, Txt, useCardWidth, type GardenAction, type GardenStat,
} from '../../src/ui';

const needsSnap = (g: Grow) => g.status === 'snap_today' || g.status === 'at_risk';
const snap = (growId?: string) => router.push(growId ? { pathname: '/camera', params: { growId } } : '/camera');
const growNext = () => router.push('/grow-next');

/**
 * Home (My Garden). One scrolling page on a soft dot-grid header: search, the plants growing now (the section
 * opens the Grow next page), today's streak nudge, past crops and the fact of the day. Care (feeding, freezes,
 * pause, privacy, Sprout+) opens from the header's Care button.
 */
export default function GardenScreen() {
  const t = useT();
  const me = useMe();
  const garden = useGarden();
  const queued = useQueue((s) => s.items.filter((i) => i.state !== 'expired').length);
  const prompt = usePollPrompt();
  const plus = usePlusCard();
  const refresh = () => { me.refetch(); garden.refetch(); prompt.refetch(); plus.refetch(); };

  return (
    <Screen
      flush
      nav="menu"
      title={t('tab.garden')}
      actions={<BarPill icon="water-outline" label={t('home.cat.care')} onPress={() => router.push('/care')} testID="garden-care" />}
      onRefresh={refresh}
      refreshing={garden.isRefetching}
      grow
    >
      <DotGrid />
      <Inset gap={space.md}>
        <View style={styles.searchRow}>
          <SearchBar placeholder={t('home.search')} onPress={() => router.push('/search')} />
        </View>
        {queued > 0 ? (
          <InfoPill icon="cloud-offline-outline" text={queued === 1 ? t('queue.bannerOne') : t('queue.bannerMany', { n: queued })} onPress={() => router.push('/queue')} />
        ) : null}
      </Inset>
      <MyGardenPage me={me.data} garden={garden} prompt={prompt} plus={plus.data ?? null} onRetry={refresh} />
      <GrassFooter
        wordmark={t('app.name')}
        tagline={t('garden.foot.tagline')}
        made={t('garden.foot.made', { heart: HEART })}
        testID="garden-foot"
      />
    </Screen>
  );
}

type GardenQuery = ReturnType<typeof useGarden>;

function MyGardenPage({ me, garden, prompt, plus, onRetry }: {
  me: Me | undefined; garden: GardenQuery; prompt: ReturnType<typeof usePollPrompt>; plus: { shownOn: string } | null; onRetry: () => void;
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
    return { due, badge, line };
  };

  /** A garden card from the plant's live state: today's state, its two numbers and the one action that fits. */
  const card = (g: Grow) => {
    const v = view(g);
    const plant = getPlant(g.plantId);
    const name = plant.name[locale];
    const left = harvestIn(g.day, plant.cycle.min, g.harvestReady);
    const harvestText = g.harvestReady || left === 0 ? t('hub.stat.ready') : t('hub.stat.inDays', { n: left });
    const stats: [GardenStat, GardenStat] = [
      { icon: 'calendar-outline', text: `${g.day}/${g.totalDays}`, a11y: t('home.dayOf', { n: g.day, total: g.totalDays }) },
      { icon: 'scissors-outline', text: harvestText, a11y: t('garden.stat.harvest', { text: harvestText }) },
    ];
    const open = () => router.push({ pathname: '/plant/[id]', params: { id: g.id } });
    const action: GardenAction =
      v.due ? { label: t('garden.pill.snap'), icon: 'camera', tone: 'accent', onPress: () => snap(g.id), a11yLabel: `${t('garden.snapNow')}: ${name}` }
      : g.status === 'paused' ? { label: t('garden.pill.paused'), icon: 'airplane', tone: 'quiet' }
      : g.harvestReady ? { label: t('garden.pill.harvest'), icon: 'scissors-outline', tone: 'accent', onPress: open, a11yLabel: `${t('garden.pill.harvest')}: ${name}` }
      : g.status === 'done_today' ? { label: t('garden.pill.done'), icon: 'checkmark', tone: 'done' }
      : { label: t('garden.pill.open'), icon: 'chevron-forward', tone: 'quiet', onPress: open, a11yLabel: `${t('garden.pill.open')}: ${name}` };
    return { name, sub: v.badge.label, stats, action, a11y: `${name}. ${v.badge.label}. ${stats.map((x) => x.a11y).join('. ')}` };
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

      <View style={[styles.block, styles.growing]}>
        <Inset><SectionHeader title={t('home.growing')} onOpen={growNext} /></Inset>
        {garden.isPending ? (
          <Carousel itemWidth={cardW} label={t('state.loading')}>
            <GardenCardSkeleton width={cardW} />
            <GardenCardSkeleton width={cardW} />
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
              const c = card(g);
              return (
                <GardenCard
                  key={g.id}
                  width={cardW}
                  art={plantArt(g.plantId)}
                  artRatio={ART_ASPECT}
                  title={c.name}
                  sub={c.sub}
                  stats={c.stats}
                  action={c.action}
                  snap={g.photoUrl ? { uri: g.photoUrl } : g.lastSnapOn ? plantPhoto(g.plantId) : null}
                  snapLabel={t('garden.lastSnap')}
                  onPress={() => router.push({ pathname: '/plant/[id]', params: { id: g.id } })}
                  a11yLabel={c.a11y}
                  testID={`garden-card-${g.id}`}
                />
              );
            })}
            <GardenAddCard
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

      <FactBlock />
    </>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row' },
  block: { gap: 14 },
  // The plants rise out of their cards, so the title needs more room above the art to stay grouped but calm.
  growing: { gap: space.lg },
});
