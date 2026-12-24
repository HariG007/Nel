import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { typicalDays, type Catalog, type CatalogEntry, type Plant } from '@nel/shared';
import { failureOf, useCatalog } from '../src/services';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { plantArt, plantArtLocked, plantArtRatio, plantPhoto } from '../src/lib/photos';
import { PLANT_CATEGORY as CATEGORY } from '../src/lib/plantCategory';
import { LockedPlantSheet } from '../src/features/unlock/LockedPlantSheet';
import { unlockPath, unlockProgress } from '../src/features/unlock/text';
import {
  Banner, Carousel, ErrorState, InfoPill, Inset, LockedPhotoCard, PlantPhotoCard, PlantPhotoCardSkeleton, QuietNote, Screen, SectionHeader, useCardWidth,
} from '../src/ui';

/** Open plants first by how they opened (launch, earned, Sprout+), then by speed. */
const VIA_ORDER = { launch: 0, earned: 1, sprout_plus: 2 } as const;

/**
 * S20 Grow next: the deep-dive behind "Growing now" on Home and the Start a plant card. Plants you can start (each
 * opens its guide), your plant slots, and plants that unlock as you grow (PRD 2.4, 4.3). A locked plant opens a sheet
 * with the free path first, an early unlock with credits, then Sprout+ (PRD 10.2, 22.8.2). `?plant=` (from a share
 * link or the next-plant suggestion after a harvest or a failed crop) opens that plant straight away.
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

  const slotLine = `${t('garden.slots', { used, total })}${
    next ? ` ${next.orFirstHarvest ? t('garden.slots.nextOr', { n: next.slot, xp: next.xp.toLocaleString('en-IN') }) : t('garden.slots.next', { n: next.slot, xp: next.xp.toLocaleString('en-IN') })}` : ''
  }`;

  return (
    <>
      <Inset>
        {full ? (
          <Banner tone="accent" icon="seedling-outline" title={t('next.fullTitle')} body={`${t('next.fullBody')} ${slotLine}`} actionLabel={t('next.myGarden')} onPress={() => router.navigate('/garden')} />
        ) : (
          <InfoPill icon="seedling-outline" text={slotLine} />
        )}
      </Inset>

      <View style={styles.block}>
        <Inset><SectionHeader title={t('home.next.start')} /></Inset>
        {open.length === 0 ? (
          <Inset><InfoPill icon="checkmark" text={t('home.next.allGrowing')} /></Inset>
        ) : (
          <Carousel itemWidth={cardW} label={t('home.next.start')}>
            {open.map((e) => {
              const p = e.plant;
              const plus = e.via === 'sprout_plus';
              const name = p.name[locale];
              const chip = plus
                ? { label: t('unlock.plusBadge'), icon: 'sparkles' as const, dark: true }
                : p.feeding === 'none' && typicalDays(p) <= 10 ? { label: t('home.next.easy') } : undefined;
              const care = plus ? t('unlock.plusLine') : p.feeding === 'none' ? t('fert.none') : t('home.care.feed.title');
              return (
                <PlantPhotoCard
                  key={p.id}
                  width={cardW}
                  photo={plantPhoto(p.id)}
                  art={plantArt(p.id)}
                  artRatio={plantArtRatio(p.id)}
                  title={name}
                  sub={plus ? t('unlock.plusLine') : detail(p)}
                  chip={chip}
                  action={{ icon: 'add', label: t('home.startPlant'), onPress: () => startOf(e) }}
                  onPress={() => startOf(e)}
                  a11yLabel={[name, detail(p), care, chip && !plus ? chip.label : ''].filter(Boolean).join('. ')}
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
              const sub = u ? t('home.next.unlockAt', { path: unlockPath(t, u.tier) }) : detail(e.plant);
              const progress = u ? unlockProgress(t, u) : '';
              return (
                <LockedPhotoCard
                  key={e.plant.id}
                  width={cardW}
                  photo={plantPhoto(e.plant.id)}
                  art={plantArt(e.plant.id)}
                  softArt={plantArtLocked(e.plant.id)}
                  artRatio={plantArtRatio(e.plant.id)}
                  title={name}
                  sub={sub}
                  progress={u?.ratio ?? 0}
                  progressLabel={progress}
                  primary={{ label: u ? t('unlock.short.credits', { count: u.credits }) : t('home.next.lockedBadge'), onPress: () => setSheet(e) }}
                  secondary={{ label: t('unlock.plusBadge'), onPress: () => router.push('/plus') }}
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
        onPlus={() => { setSheet(null); router.push('/plus'); }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
});
