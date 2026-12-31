import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { typicalDays, type Catalog, type CatalogEntry, type Plant } from '@nel/shared';
import { failureOf, useCatalog } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { plantArt, plantArtLocked, plantArtRatio, plantTile } from '../src/lib/photos';
import { PLANT_CATEGORY as CATEGORY } from '../src/lib/plantCategory';
import { LockedPlantSheet } from '../src/features/unlock/LockedPlantSheet';
import { unlockLeft, unlockProgress } from '../src/features/unlock/text';
import {
  Carousel, ErrorState, InfoPill, Inset, LockedPhotoCard, PlantPhotoCard, PlantPhotoCardSkeleton, QuietNote, Screen, SectionHeader, SlotPill, useCardWidth,
} from '../src/ui';

/** Open plants first by how they opened (launch, earned), then by speed. */
const VIA_ORDER = { launch: 0, earned: 1 } as const;

/**
 * S20 Grow next: the deep-dive behind "Growing now" on Home and the Start a plant card. Your plant slots as a quiet
 * pill in the header, plants you can start (each opens its guide), and plants that unlock as you grow (PRD 2.4, 4.3). Cards show
 * each plant's art on a tile in its pot's colour (founder's pick 12, 30 Dec 2026). A locked card carries everything:
 * a ring with the lock showing how far the free way in has come, what is left, and one credits button that opens
 * the confirm ticket (PRD 10.2); there is no second sheet. `?plant=` (from a share link or the next-plant
 * suggestion after a harvest or a failed crop) opens that plant straight away: its guide, or the confirm.
 */
export default function GrowNextScreen() {
  const t = useT();
  const catalog = useCatalog();
  const cardW = useCardWidth();
  return (
    <Screen flush underHeader withTabBar={false} onRefresh={() => catalog.refetch()} refreshing={catalog.isRefetching}>
      <Stack.Screen options={{ title: t('home.cat.next') }} />
      {/* Entitlement is the server's: wait for this visit's answer rather than flash an older one. */}
      {catalog.isPending || (!catalog.isFetchedAfterMount && catalog.isFetching) ? (
        <View style={styles.block}>
          <Carousel itemWidth={cardW} label={t('state.loading')}>
            <PlantPhotoCardSkeleton width={cardW} />
            <PlantPhotoCardSkeleton width={cardW} />
          </Carousel>
        </View>
      ) : catalog.isError ? (
        <Inset><ErrorState failure={failureOf(catalog.error)} onRetry={() => catalog.refetch()} /></Inset>
      ) : (
        <GrowNextContent catalog={catalog.data} />
      )}
    </Screen>
  );
}

function GrowNextContent({ catalog }: { catalog: Catalog }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const cardW = useCardWidth();
  const { plant: wanted, inspiredBy } = useLocalSearchParams<{ plant?: string; inspiredBy?: string }>();
  const [sheet, setSheet] = useState<CatalogEntry | null>(null);
  const toast = useToast((s) => s.show);

  const open = catalog.entries
    .filter((e) => e.state === 'open')
    .sort((a, b) => VIA_ORDER[a.via ?? 'launch'] - VIA_ORDER[b.via ?? 'launch'] || typicalDays(a.plant) - typicalDays(b.plant));
  const locked = catalog.entries.filter((e) => e.state === 'locked').sort((a, b) => a.plant.tier - b.plant.tier);
  const { used, total, next } = catalog.slots;
  const full = used >= total;
  const detail = (p: Plant) => `${t('home.next.days', { count: typicalDays(p) })} · ${t(CATEGORY[p.id])}`;
  const startOf = (e: CatalogEntry, by?: string) => router.push({ pathname: '/start/[plant]', params: { plant: e.plant.id, ...(by ? { inspiredBy: by } : {}) } });

  // A deep link or a next-plant row: open that plant once, then drop the param so Back and refreshes don't repeat it.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!wanted || handled.current === wanted) return;
    handled.current = wanted;
    const e = catalog.entries.find((x) => x.plant.id === wanted);
    router.setParams({ plant: undefined, inspiredBy: undefined });
    if (!e) return;
    if (e.state === 'locked') setSheet(e);
    // Grow this too (PRD 6.6): the start keeps the link to the grower who inspired it.
    else if (e.state === 'open') startOf(e, inspiredBy);
  }, [wanted, catalog.entries]);

  // Keep an open sheet in step with fresh data (credits spent elsewhere, or the plant opened meanwhile).
  const shown = sheet ? catalog.entries.find((e) => e.plant.id === sheet.plant.id) ?? null : null;
  const live = shown?.state === 'locked' ? shown : null;
  useEffect(() => { if (sheet && !live) setSheet(null); }, [sheet, live]);

  const nextLine = next ? (next.orFirstHarvest ? t('garden.slots.nextOr', { n: next.slot, xp: next.xp.toLocaleString('en-IN') }) : t('garden.slots.next', { n: next.slot, xp: next.xp.toLocaleString('en-IN') })) : '';
  const slotLine = full && !next ? t('next.fullBody') : nextLine;

  return (
    <>
      {/* The slots sit light in the header (founder, 31 Dec 2026); a tap says what opens the next one. */}
      <Stack.Screen
        options={{
          headerRight: () => (
            <SlotPill
              used={used}
              total={total}
              upcoming={!!next}
              label={t('next.slotsLabel')}
              count={t('next.slotsCount', { used, total })}
              short={t('next.slotsPill', { used, total })}
              line={slotLine}
              onPress={slotLine ? () => toast(slotLine) : undefined}
            />
          ),
        }}
      />

      <View style={styles.block}>
        <Inset><SectionHeader title={t('home.next.start')} /></Inset>
        {open.length === 0 ? (
          <Inset><InfoPill icon="checkmark" text={t('home.next.allGrowing')} /></Inset>
        ) : (
          <Carousel itemWidth={cardW} label={t('home.next.start')}>
            {open.map((e) => {
              const p = e.plant;
              const name = p.name[locale];
              const chip = p.feeding === 'none' && typicalDays(p) <= 10 ? { label: t('home.next.easy') } : undefined;
              const care = p.feeding === 'none' ? t('fert.none') : t('home.care.feed.title');
              return (
                <PlantPhotoCard
                  key={p.id}
                  width={cardW}
                  art={plantArt(p.id)}
                  artRatio={plantArtRatio(p.id)}
                  tile={plantTile(p.id)}
                  title={name}
                  sub={detail(p)}
                  chip={chip}
                  action={{ icon: 'add', label: t('home.startPlant'), onPress: () => startOf(e) }}
                  onPress={() => startOf(e)}
                  a11yLabel={[name, detail(p), care, chip ? chip.label : ''].filter(Boolean).join('. ')}
                  testID={`next-open-${p.id}`}
                />
              );
            })}
          </Carousel>
        )}
      </View>

      {locked.length > 0 ? (
        <View style={styles.block}>
          <Inset><SectionHeader title={t('home.next.locked')} /></Inset>
          <Carousel itemWidth={cardW} label={t('home.next.locked')}>
            {locked.map((e) => {
              const name = e.plant.name[locale];
              const u = e.unlock;
              const sub = u ? unlockLeft(t, u) : detail(e.plant);
              const progress = u ? unlockProgress(t, u) : '';
              return (
                <LockedPhotoCard
                  key={e.plant.id}
                  width={cardW}
                  art={plantArtLocked(e.plant.id)}
                  artRatio={plantArtRatio(e.plant.id)}
                  tile={plantTile(e.plant.id, true)}
                  title={name}
                  sub={sub}
                  progress={u?.ratio ?? 0}
                  progressLabel={progress}
                  primary={{ label: u ? t('unlock.cardBtn', { count: u.credits.toLocaleString('en-IN') }) : t('home.next.lockedBadge'), onPress: () => setSheet(e), testID: `next-unlock-${e.plant.id}` }}
                  onPress={() => setSheet(e)}
                  a11yLabel={[name, t('home.next.lockedBadge'), sub, progress].filter(Boolean).join('. ')}
                  testID={`next-locked-${e.plant.id}`}
                />
              );
            })}
          </Carousel>
        </View>
      ) : null}

      <Inset><QuietNote icon="sunny-outline" text={t('home.next.subtitle')} /></Inset>

      <LockedPlantSheet
        entry={live}
        credits={catalog.credits}
        onClose={() => setSheet(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
});
