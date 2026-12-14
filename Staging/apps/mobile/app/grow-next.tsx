import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { PLANTS, canStartPlant, typicalDays, type Grow, type Me, type Plant } from '@nel/shared';
import { useGarden, useMe, failureOf } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { plantPhoto } from '../src/lib/photos';
import { PLANT_CATEGORY as CATEGORY } from '../src/lib/plantCategory';
import {
  Carousel, ComingSoonCard, ErrorState, InfoPill, Inset, MediaCard, MediaSkeleton, Screen, SectionHeader, Txt, useCardWidth,
} from '../src/ui';

const soon = (what: string) => () => useToast.getState().show(`${what} arrives in a later phase`);

/**
 * Grow next: the deep-dive page behind "Growing now" on Home (and the Start a plant card).
 * Launch plants you can start, sorted by speed, then plants that unlock as you grow.
 */
export default function GrowNextScreen() {
  const t = useT();
  const me = useMe();
  const garden = useGarden();
  const cardW = useCardWidth();
  const refresh = () => { me.refetch(); garden.refetch(); };
  return (
    <Screen flush underHeader withTabBar={false} onRefresh={refresh} refreshing={me.isRefetching}>
      <Stack.Screen options={{ title: t('home.cat.next') }} />
      {me.isPending ? (
        <View style={styles.block}>
          <Carousel itemWidth={cardW} label={t('state.loading')}>
            <MediaSkeleton width={cardW} />
            <MediaSkeleton width={cardW} />
          </Carousel>
        </View>
      ) : me.isError ? (
        <Inset><ErrorState failure={failureOf(me.error)} onRetry={refresh} /></Inset>
      ) : (
        <GrowNextContent me={me.data} grows={garden.data ?? []} />
      )}
    </Screen>
  );
}

function GrowNextContent({ me, grows }: { me: Me | undefined; grows: Grow[] }) {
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
      <Inset><Txt tone="textMuted">{t('home.next.subtitle')}</Txt></Inset>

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


const styles = StyleSheet.create({
  block: { gap: 14 },
});
