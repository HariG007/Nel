import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams, usePathname } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  getPlant, harvestIn, istDayKey, plantRun, space,
  type GrowDetail, type InsightTopic, type MessageKey,
} from '@nel/shared';
import { failureOf, useGrow, useHarvestResult, usePlantInsights, useShareState } from '../../src/services';
import { DaysAccordion } from '../../src/features/days/DayTimeline';
import { SwapPlantSheet } from '../../src/features/grow/SwapPlantSheet';
import { PlantHero } from '../../src/features/grow/PlantHero';
import { TodayPanel } from '../../src/features/grow/TodayPanel';
import { AskGrowerCard } from '../../src/features/chat/AskGrowerCard';
import { INSIGHT_ICON, INSIGHT_TITLE, insightCards } from '../../src/features/insights/lines';
import { usePrefs } from '../../src/state/prefs';
import { useChrome } from '../../src/state/chrome';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import {
  Banner, EmptyState, ErrorState, FlowSection, InsightCard, InsightGrid, InsightSkeleton,
  LoadingState, NavRows, Pill, Screen, Sheet, Txt, RoundButton, type HeroStat,
} from '../../src/ui';
import { ShopPicks } from '../../src/features/shop/ShopPicks';

/**
 * S21: one plant (PRD 4.4, 11). The hero (name, four numbers, the illustration on its podium, the latest snaps), what
 * needs attention, today's card (the week, care, snap or send), Ask a grower, the insight cards (price, weather,
 * pests, feeding; the Feeding plan itself lives in its sheet), the day-by-day timeline, Plant Doctor and Harvest. The rare actions
 * (move, pause, crop failed) sit in the header's ⋯ menu. Care ticks and feeding never touch the streak.
 */
export default function PlantHub() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const grow = useGrow(id ?? '');
  const locale = usePrefs((s) => s.locale);
  const name = grow.data ? getPlant(grow.data.plantId).name[locale] : '';
  const [menu, setMenu] = useState(false);
  // The plant's name moves into the bar once its heading scrolls away (as on every other page, smaller there).
  const livePath = usePathname();
  const path = useRef(livePath).current;
  const titled = useChrome((s) => !!s.titled[path]);
  useEffect(() => () => useChrome.getState().titleAfter(path, null), [path]);
  const [swap, setSwap] = useState(false);
  const g = grow.data;
  const share = useShareState();
  const milestoneWaiting = !!g && !!share.data?.milestones?.some((m) => m.growId === g.id);
  const ended = g ? g.status === 'harvested' || g.status === 'failed' : true;
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  // Pull to refresh: everything on this page is keyed by the grow (or its plant), so ask for all of it again and
  // hold the leaf until the answers are in.
  const refresh = async () => {
    if (refreshing || !id) return;
    setRefreshing(true);
    try {
      await qc.invalidateQueries({ predicate: (q) => q.queryKey.includes(id) || (!!g && q.queryKey.includes(g.plantId)) });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: titled ? name : '',
          headerTitle: () => null,
          // Share to feed lives in the header (founder, 31 Dec 2026), beside ⋯; a dot when a milestone is waiting to be posted.
          headerRight: g && !ended
            ? () => (
              <View style={styles.headerActions}>
                <RoundButton
                  icon="share-up-outline"
                  label={milestoneWaiting ? t('hub.shareMilestone') : t('hub.share')}
                  dot={milestoneWaiting}
                  onPress={() => router.push({ pathname: '/post/[growId]', params: { growId: g.id } })}
                  testID="plant-share"
                />
                <RoundButton icon="more" label={t('hub.menu')} onPress={() => setMenu(true)} />
              </View>
            )
            : undefined,
        }}
      />
      {g ? (
        <Sheet visible={menu} onClose={() => setMenu(false)} title={name}>
          <NavRows
            items={[
              ...(g.changeableUntil ? [{ icon: 'refresh' as const, label: t('swap.menu'), sub: t('swap.menuSub'), onPress: () => { setMenu(false); setSwap(true); } }] : []),
              { icon: 'location-outline', label: t('hub.move'), sub: t('hub.move.sub', { n: Math.max(0, 2 - g.movesUsed) }), onPress: () => { setMenu(false); router.push({ pathname: '/move/[id]', params: { id: g.id } }); } },
              { icon: 'airplane', label: t('hub.pause'), sub: t('hub.pause.sub'), onPress: () => { setMenu(false); router.push('/streak'); } },
              { icon: 'book-outline', label: t('hub.failed.action'), sub: t('hub.failed.sub'), onPress: () => { setMenu(false); router.push({ pathname: '/failed/[id]', params: { id: g.id } }); }, tone: 'danger' },
            ]}
          />
        </Sheet>
      ) : null}
      {g?.changeableUntil ? <SwapPlantSheet g={g} visible={swap} onClose={() => setSwap(false)} /> : null}
      <Screen withTabBar={false} underHeader onRefresh={() => { refresh().catch(() => setRefreshing(false)); }} refreshing={refreshing}>
        {grow.isPending ? (
          <LoadingState rows={4} />
        ) : grow.isError ? (
          failureOf(grow.error).kind === 'not_found' ? (
            <EmptyState icon="leaf-outline" title={t('hub.gone.title')} body={t('hub.gone.body')} action={{ label: t('queue.back'), onPress: () => router.replace('/garden') }} />
          ) : (
            <ErrorState failure={failureOf(grow.error)} onRetry={() => grow.refetch()} />
          )
        ) : (
          <Hub g={grow.data} onTitleAt={(y) => useChrome.getState().titleAfter(path, y)} />
        )}
      </Screen>
    </>
  );
}

function Hub({ g, onTitleAt }: { g: GrowDetail; onTitleAt: (y: number) => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const plant = getPlant(g.plantId);
  const name = plant.name[locale];
  const today = istDayKey(new Date());
  const startDay = (g.days.find((d) => d.outcome === 'today') ?? g.days[Math.min(g.day, g.days.length) - 1] ?? g.days[0])?.day ?? 1;
  const ended = g.status === 'harvested' || g.status === 'failed';
  const openHarvest = () => router.push({ pathname: '/harvest/[id]', params: { id: g.id } });
  const due = g.status === 'snap_today' || g.status === 'at_risk';

  const statusPill =
    g.status === 'at_risk' ? { label: t('garden.badge.atRisk'), tone: 'warning' as const, icon: 'flame' as const }
    : g.status === 'done_today' ? { label: t('home.doneToday'), tone: 'accent' as const, icon: 'checkmark' as const }
    : g.status === 'paused' ? { label: t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? today, locale) }), tone: 'neutral' as const, icon: 'airplane' as const }
    : g.status === 'harvested' ? { label: t('hub.harvested'), tone: 'accent' as const, icon: 'scissors-outline' as const }
    : g.status === 'failed' ? { label: t('hub.failed'), tone: 'neutral' as const, icon: 'book-outline' as const }
    : g.optionalToday ? { label: t('garden.badge.optional'), tone: 'neutral' as const, icon: undefined }
    : { label: t('home.snapToday'), tone: 'accent' as const, icon: 'camera' as const };


  const run = plantRun(g.days, today);
  const left = harvestIn(g.day, plant.cycle.min, g.harvestReady);
  const stats: HeroStat[] = [
    { icon: 'calendar-outline', value: `${g.day}/${g.totalDays}`, label: t('hub.stat.day') },
    { icon: 'flame-outline', value: String(run), label: t('hub.stat.run'), tone: g.status === 'at_risk' ? 'warning' : undefined },
    {
      icon: 'scissors-outline',
      value: g.status === 'harvested' ? t('hub.stat.done') : g.status === 'failed' ? '–' : left === 0 ? t('hub.stat.ready') : t('hub.stat.inDays', { n: left }),
      label: t('hub.stat.harvest'),
    },
    { icon: 'eye-outline', value: String(g.watchers), label: t('hub.stat.watching') },
  ];

  // The heading's bottom on the page: the hub's own offset plus the heading's bottom inside the hero.
  const pageY = useRef(0);
  const headBottom = useRef<number | null>(null);
  const tellTitleAt = () => { if (headBottom.current !== null) onTitleAt(pageY.current + headBottom.current - 8); };

  return (
    <View style={styles.page} onLayout={(e) => { pageY.current = e.nativeEvent.layout.y; tellTitleAt(); }}>
      <PlantHero
        plantId={g.plantId}
        growId={g.id}
        mood={g.harvestReady && !ended ? 'ready' : due ? 'snap' : g.status === 'done_today' ? 'thanks' : null}
        onHeadingLayout={(b) => { headBottom.current = b; tellTitleAt(); }}
        title={name}
        subtitle={`${t(`stage.${g.stage}` as MessageKey)} · ${t('hub.started', { date: shortDay(g.startedOn, locale) })}`}
        status={<Pill label={statusPill.label} tone={statusPill.tone} icon={statusPill.icon} />}
        stats={stats}
        days={g.days}
        testID="plant-hero"
      />

      {g.needsHelp && due ? (
        <Banner
          icon="medkit-outline"
          title={t('garden.badge.help')}
          body={t('garden.line.help', { n: g.missedDays, days: 7 })}
          onPress={() => router.push({ pathname: '/doctor/[id]', params: { id: g.id } })}
          actionLabel={t('hub.doctor')}
        />
      ) : null}
      {g.status === 'paused' ? (
        <Banner icon="airplane" title={t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? today, locale) })} body={t('garden.line.paused')} onPress={() => router.push('/streak')} actionLabel={t('hub.resume')} />
      ) : null}
      {g.status === 'harvested' ? <HarvestStrip growId={g.id} /> : null}
      {g.status === 'failed' ? (
        <Banner icon="book-outline" title={t('learn.see')} body={t('hub.failed')} onPress={() => router.push({ pathname: '/learned/[id]', params: { id: g.id } })} actionLabel={t('learn.see')} />
      ) : null}
      {g.harvestReady && !ended ? (
        <Banner tone="accent" icon="scissors-outline" title={t('garden.line.ready')} body={t('hub.harvest.open')} onPress={openHarvest} actionLabel={t('hub.harvest')} />
      ) : null}

      {!ended ? <TodayPanel g={g} /> : null}

      <InsightStrip g={g} name={name} />

      {/* The two sections that fold away sit together: Day by day, then Ask a grower. */}
      <View style={styles.folds}>
        <DaysAccordion days={g.days} start={startDay} title={t('hub.days.title')} />
        {!ended ? <AskGrowerCard grow={g} /> : null}
      </View>

      <FlowSection title={t('hub.more')}>
        <NavRows
          items={[
            // The plant's snaps live in the journal on this phone; sharing a collage to the feed is the header's share button.
            { icon: 'journal-outline', label: t('hub.journal'), sub: t('hub.journal.sub'), onPress: () => router.push({ pathname: '/journal', params: { growId: g.id } }) },
            { icon: 'medkit-outline', label: t('hub.doctor'), sub: t('hub.doctor.sub'), onPress: () => router.push({ pathname: '/doctor/[id]', params: { id: g.id } }) },
            // Grow Talk (30 Dec 2026): this plant's ten rooms.
            { icon: 'chat-outline', label: t('gt.title'), sub: t('gt.openSub'), onPress: () => router.push({ pathname: '/learn', params: { tab: 'talk', plant: g.plantId } }) },
            { icon: 'school-outline', label: t('lh.forPlant'), sub: t('lh.forPlantSub'), onPress: () => router.push({ pathname: '/learn', params: { plant: g.plantId } }) },
            {
              icon: 'scissors-outline',
              label: g.status === 'harvested' ? t('harvest.see') : t('hub.harvest'),
              sub: g.status === 'harvested' ? undefined : g.harvestReady ? t('hub.harvest.open') : t('hub.harvest.opens', { n: plant.cycle.min }),
              onPress: g.status === 'harvested' ? () => router.push({ pathname: '/harvested/[id]', params: { id: g.id } }) : openHarvest,
              disabled: g.status === 'harvested' ? false : !g.harvestReady || ended,
            },
          ]}
        />
      </FlowSection>
      <ShopPicks plant={g.plantId} />
    </View>
  );
}

/**
 * Plant insights (PRD 4.5, S58): up to four cards under today's care. A topic without data has no card;
 * offline, the last saved values stand in and their sheet says when they were saved.
 */
function InsightStrip({ g, name }: { g: GrowDetail; name: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const ins = usePlantInsights(g.id);
  const open = (topic: InsightTopic) => router.push({ pathname: '/insight/[id]', params: { id: g.id, topic } });
  if (ins.isError) return null;
  return (
    <FlowSection title={t('ins.title')}>
      {ins.isPending || !ins.data ? (
        <InsightSkeleton />
      ) : (
        <InsightGrid>
          {insightCards(ins.data, g, t, name, locale).map((c) => (
            <InsightCard
              key={c.topic}
              icon={INSIGHT_ICON[c.topic]}
              title={t(INSIGHT_TITLE[c.topic])}
              line={c.short}
              nudge={c.nudge}
              onPress={() => open(c.topic)}
              a11yLabel={t('ins.open', { title: t(INSIGHT_TITLE[c.topic]), line: c.nudge ? `${c.line}. ${t('ins.nudge')}` : c.line })}
            />
          ))}
        </InsightGrid>
      )}
      {ins.savedAt ? <Txt variant="small" tone="warningText">{t('ins.saved', { date: shortDay(istDayKey(new Date(ins.savedAt)), locale) })}</Txt> : null}
    </FlowSection>
  );
}

/** A harvested plant: its harvest and How I used it (PRD 7.11: a small strip on the plant page). */
function HarvestStrip({ growId }: { growId: string }) {
  const t = useT();
  const h = useHarvestResult(growId);
  const open = () => router.push({ pathname: '/harvested/[id]', params: { id: growId } });
  if (!h.data) return null;
  const dish = h.data.dish;
  return (
    <Banner
      tone="accent"
      icon="trophy"
      title={t('harvest.see')}
      body={dish ? t('harvest.dish.strip', { caption: dish.caption }) : h.data.dishOpen ? t('harvest.dish.add') : t('harvest.done.body', { days: h.data.days })}
      onPress={open}
      actionLabel={t('harvest.see')}
    />
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  page: { gap: space.lg },
  folds: { gap: space.sm },
});
