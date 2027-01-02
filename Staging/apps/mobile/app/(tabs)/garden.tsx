import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { activeWeatherPause, deviceOnIst, getPlant, harvestIn, harvestRest, istDayKey, type MessageKey, gardenSummary, istMidnightLocal, minutesLeftToday, nextSlot, plantSlots, space, ARCHIVE_DAYS, skyIsDark, themeMode, alertKey, rootHairNoteDue, shownAlert, weatherAlert, type Grow, type Me } from '@nel/shared';
import { useAppStatus, useGarden, useMe, usePastCrops, useSky, useStreakInfo, failureOf } from '../../src/services';
import { useDayPhase } from '../../src/lib/sky';
import { useAppActive } from '../../src/lib/live';
import { useSystemFlag } from '../../src/lib/a11y';
import { GardenStreak } from '../../src/features/garden/GardenStreak';
import { useQueue } from '../../src/state/queue';
import { usePrefs } from '../../src/state/prefs';
import { FactBlock } from '../../src/features/watch/Extras';
import { RootHairsSheet } from '../../src/features/care/RootHairsSheet';
import { useT } from '../../src/lib/i18n';
import { BANNER_ART, plantArt, plantArtRatio, plantPhoto } from '../../src/lib/photos';
import { cityLabel } from '../../src/lib/place';
import { clockText, shortDay } from '../../src/lib/dates';
import {
  Banner, Card, DotGrid, NoteStrip,
  GrassFooter, HEART, EmptyState, ErrorState, GardenAddRow, GardenRow, GardenRowSkeleton, InfoPill, Inset, ListRow,
  PromoCarousel, RoundButton, Screen, SectionHeader, Sky, StreakNudge, type GardenAction, type PromoSlide,
} from '../../src/ui';
import { useSponsorBanner } from '../../src/features/sponsors/useSponsorBanner';

const needsSnap = (g: Grow) => g.status === 'snap_today' || g.status === 'at_risk';
const snap = (growId?: string) => router.push(growId ? { pathname: '/camera', params: { growId } } : '/camera');
const growNext = () => router.push('/grow-next');

/**
 * Home (My Garden). One scrolling page on a soft dot-grid header: search, the plants growing now (the section
 * opens the Grow next page), today's streak nudge, past crops and the fact of the day. The header carries the streak
 * (its pill opens the streak calendar); Care (feeding, freezes, pause, privacy) lives in the side panel.
 */
export default function GardenScreen() {
  const t = useT();
  const me = useMe();
  const garden = useGarden();
  const queued = useQueue((s) => s.items.filter((i) => i.state !== 'expired').length);
  const sky = useSky();
  const refresh = () => { me.refetch(); garden.refetch(); sky.refetch(); };
  // The sky over the city (founder, 2 Jan 2027): its weather now and the time of day there. It moves only while
  // this tab is showing and the app is open; a browse-only account or a missing reading gets the plain sky.
  const sunPhase = useDayPhase(me.data?.city);
  // While the app is in the night theme (it switches at the next start), the header keeps the night sky, so the
  // light title always sits on a dark sky.
  const phase = themeMode() === 'dark' ? 'night' : sunPhase;
  const weather = sky.data?.weather ?? 'clear';
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const appActive = useAppActive();
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  // The banners (founder, 24 Dec 2026): what the app can do. No subscription offer (founder, 29 Dec 2026).
  const slides: PromoSlide[] = [
    { key: 'snap', tone: 'ink', label: t('promo.snap.label'), title: t('promo.snap.title'), body: t('promo.snap.body'), cta: t('promo.snap.cta'), art: BANNER_ART.camera, onPress: () => router.navigate('/snap') },
    { key: 'ask', tone: 'clay', label: t('promo.ask.label'), title: t('promo.ask.title'), body: t('promo.ask.body'), cta: t('promo.ask.cta'), art: BANNER_ART.bubbles, onPress: () => router.push('/ask-farmer') },
    { key: 'ranks', tone: 'dusk', label: t('promo.ranks.label'), title: t('promo.ranks.title'), body: t('promo.ranks.body'), cta: t('promo.ranks.cta'), art: BANNER_ART.podium, onPress: () => router.navigate('/leaderboards') },
  ];
  // At most one sponsor's banner, second in the row, always marked (founder, 29 Dec 2026).
  const sponsor = useSponsorBanner('garden');
  if (sponsor.slide) slides.splice(1, 0, sponsor.slide);

  return (
    <Screen
      flush
      nav="menu"
      title={t('tab.garden')}
      // Search sits in the bar beside the streak, like Watch's (founder, 29 Dec 2026): no row of its own. Same place.
      actions={(
        <>
          <RoundButton icon="search-outline" label={t('home.search')} onPress={() => router.push('/search')} testID="garden-search" />
          <GardenStreak />
        </>
      )}
      onRefresh={refresh}
      refreshing={garden.isRefetching}
      grow
      sky={(g) => <Sky weather={weather} phase={phase} width={g.width} edgeY={g.edgeY} height={g.height} active={focused && appActive} lite={lite} still={reduceMotion} />}
      skyDark={skyIsDark(phase, weather)}
    >
      <DotGrid />
      {/* Only when there is something queued: an empty row would still take a gap above the first banner. */}
      {queued > 0 ? (
        <Inset gap={space.md}>
          <InfoPill icon="cloud-offline-outline" text={queued === 1 ? t('queue.bannerOne') : t('queue.bannerMany', { n: queued })} onPress={() => router.push('/queue')} />
        </Inset>
      ) : null}
      <MyGardenPage me={me.data} garden={garden} onRetry={refresh} banners={<PromoCarousel slides={slides} label={t('promo.label')} testID="garden-promos" />} />
      <GrassFooter
        wordmark={t('app.name')}
        tagline={t('garden.foot.tagline')}
        made={t('garden.foot.made', { heart: HEART })}
        testID="garden-foot"
      />
      {sponsor.sheet}
    </Screen>
  );
}

type GardenQuery = ReturnType<typeof useGarden>;

/**
 * The page under the search bar: today's word on the streak first (weather pause, streak at risk, or the snap nudge;
 * founder, 24 Dec 2026), then the banners, the plants growing now, past crops and the fact of the day.
 */
function MyGardenPage({ me, garden, onRetry, banners }: {
  me: Me | undefined; garden: GardenQuery; onRetry: () => void; banners: ReactNode;
}) {
  const appStatus = useAppStatus();
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const past = usePastCrops();
  const grows = garden.data ?? [];
  const sum = gardenSummary(grows);
  const total = me ? plantSlots(me.xp, me.harvests) : 2;
  const slotsLeft = Math.max(0, total - grows.length);
  const next = me ? nextSlot(me.xp, me.harvests) : null;
  // Slots (founder, 24 Dec 2026): a quiet "2/2" beside the title; the add row says when the next one opens.
  const nextXp = next ? next.xp.toLocaleString('en-IN') : '';
  const nextText = next ? t(next.orFirstHarvest ? 'home.slotsNextOr' : 'home.slotsNext', { n: next.slot, xp: nextXp }) : null;
  const slotBadge = me && grows.length > 0
    ? {
        text: t('garden.slots.badge', { used: grows.length, total }),
        icon: 'seedling-outline' as const,
        label: `${t('garden.slots', { used: grows.length, total })}${next ? ` ${t(next.orFirstHarvest ? 'garden.slots.nextOr' : 'garden.slots.next', { n: next.slot, xp: nextXp })}` : ''}`,
      }
    : undefined;
  const left = minutesLeftToday(new Date());
  const leftText = left >= 60 ? t('garden.left.hm', { h: Math.floor(left / 60), m: left % 60 }) : t('garden.left.m', { m: left });
  const offset = new Date().getTimezoneOffset();
  const midnight = istMidnightLocal(offset);
  const firstAtRisk = grows.find((g) => g.status === 'at_risk');
  // A streak that broke in the last 48 hours can be repaired with two videos (founder, 29 Dec 2026).
  const streakInfo = useStreakInfo();
  const repair = streakInfo.data?.repair;
  const today = istDayKey(new Date());
  // A regional weather pause the console declared (PRD 16.5); browse-only accounts have no city to pause.
  const weather = me && !me.browseOnly ? activeWeatherPause(appStatus.data, me.city, today) : null;
  // Care nudges (founder, 2 Jan 2027): one subtle weather line only when the sky asks for something (closed for the
  // day with its ×), and "Is this normal?" on a plant's card on Days 2 to 4 (closed for good with its ×).
  const sky = useSky();
  const alertsClosed = usePrefs((s) => s.alertsClosed);
  const closeAlert = usePrefs((s) => s.closeAlert);
  const notesHidden = usePrefs((s) => s.notesHidden);
  const hideNote = usePrefs((s) => s.hideNote);
  const hidden = Array.isArray(notesHidden) ? notesHidden : [];
  const [hairsFor, setHairsFor] = useState<string | null>(null);
  const alert = me && !me.browseOnly && !weather ? shownAlert(weatherAlert(sky.data), today, Array.isArray(alertsClosed) ? alertsClosed : []) : null;
  const alertText = alert === 'heat' ? t('care.heat', { temp: Math.round(sky.data?.tempC ?? 0) }) : alert ? t(`care.${alert}` as MessageKey) : '';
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

  /**
   * A garden row from the plant's live state: one line on where it stands (its state when that matters, else its
   * day and harvest), how far through its cycle, and the one action that fits.
   */
  const row = (g: Grow) => {
    const v = view(g);
    const plant = getPlant(g.plantId);
    const name = plant.name[locale];
    const left = harvestIn(g.day, plant.cycle.min, g.harvestReady);
    const harvestText = g.harvestReady || left === 0 ? t('hub.stat.ready') : t('hub.stat.inDays', { n: left });
    const dayText = t('home.dayOf', { n: g.day, total: g.totalDays });
    const special = g.status === 'at_risk' || (g.needsHelp && v.due) || g.status === 'paused' || g.optionalToday;
    const harvestLine = g.harvestReady || left === 0 ? t('hub.stat.ready') : t('garden.line.harvestIn', { n: left });
    const line = special ? v.badge.label : `${dayText} · ${harvestLine}`;
    const lineTone = g.status === 'at_risk' || (g.needsHelp && v.due) ? 'warningText' as const : 'textMuted' as const;
    const open = () => router.push({ pathname: '/plant/[id]', params: { id: g.id } });
    const action: GardenAction =
      v.due ? { label: t('garden.snapNow'), icon: 'camera-outline', tone: g.status === 'at_risk' ? 'warn' : 'accent', onPress: () => snap(g.id) }
      : g.status === 'paused' ? { label: t('garden.pill.paused'), icon: 'airplane', tone: 'quiet' }
      : g.harvestReady ? { label: t('garden.pill.harvest'), icon: 'scissors-outline', tone: 'accent', onPress: open }
      : g.status === 'done_today' ? { label: t('garden.pill.done'), icon: 'checkmark', tone: 'done' }
      : { label: t('garden.pill.open'), icon: 'chevron-forward', tone: 'quiet', onPress: open };
    return { name, line, lineTone, action, dayText, open, a11y: `${name}. ${v.badge.label}. ${dayText}. ${t('garden.stat.harvest', { text: harvestText })}` };
  };

  return (
    <>
      {alert ? (
        <Inset>
          <NoteStrip
            icon={alert === 'heat' ? 'sunny-outline' : 'rainy-outline'}
            text={alertText}
            onClose={() => closeAlert(alertKey(alert, today), today)}
            closeLabel={t('care.hide')}
            testID={`care-alert-${alert}`}
          />
        </Inset>
      ) : null}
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
      {repair?.status === 'available' && repair.lost > 0 ? (
        <Inset>
          <Banner
            tone="accent"
            icon="play-circle-outline"
            title={t('garden.repair.title', { n: repair.lost })}
            body={t('garden.repair.body')}
            onPress={() => router.push('/streak')}
            actionLabel={t('garden.repair.cta')}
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
      {me && grows.length > 0 && !firstAtRisk ? (
        <Inset>
          <StreakNudge
            title={
              sum.due > 0
                ? (sum.done > 0 ? t('nudge.some', { due: sum.due, done: sum.done }) : me.streak.current > 0 ? t('nudge.keep', { count: me.streak.current }) : t('nudge.start'))
                : sum.done > 0 ? t('nudge.safe', { count: me.streak.current }) : t('nudge.none')
            }
            body={sum.due > 0 ? t('nudge.by', { left: leftText }) : sum.done > 0 ? t('nudge.safeBody') : t('nudge.noneBody')}
            left={left / (24 * 60)}
            safe={sum.due === 0}
            onPress={sum.due > 0 ? () => snap() : undefined}
          />
        </Inset>
      ) : null}

      {banners}

      <View style={[styles.block, styles.growing]}>
        <Inset><SectionHeader title={t('home.growing')} onOpen={growNext} badge={slotBadge} /></Inset>
        {garden.isPending ? (
          <Inset gap={space.xs}>
            <GardenRowSkeleton />
            <GardenRowSkeleton />
          </Inset>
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
          <Inset gap={space.xs}>
            {grows.map((g) => {
              const r = row(g);
              return (
                <GardenRow
                  key={g.id}
                  art={plantArt(g.plantId)}
                  artRatio={plantArtRatio(g.plantId)}
                  title={r.name}
                  line={r.line}
                  lineTone={r.lineTone}
                  progress={g.totalDays > 0 ? g.day / g.totalDays : 0}
                  progressLabel={r.dayText}
                  action={r.action}
                  onPress={r.open}
                  a11yLabel={r.a11y}
                  testID={`garden-card-${g.id}`}
                  note={rootHairNoteDue(g, hidden) ? { text: t('normal.note'), onPress: () => { setHairsFor(g.id); hideNote(g.id); }, onClose: () => hideNote(g.id), closeLabel: t('normal.hide') } : undefined}
                />
              );
            })}
            <GardenAddRow
              label={t('home.startPlant')}
              sub={slotsLeft > 0 ? t('home.slotsFree', { count: slotsLeft }) : nextText ?? t('home.slotsFull')}
              onPress={growNext}
            />
          </Inset>
        )}
      </View>


      {/* No poll card in My Garden (founder, 2 Jan 2027): polls live in Play only. */}
      <RootHairsSheet growId={hairsFor} onClose={() => setHairsFor(null)} />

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

      <Inset><FactBlock /></Inset>
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  // A little more room under the title than elsewhere, so the plants read as one calm group.
  growing: { gap: space.md },
});
