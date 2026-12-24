import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { color as colors, formatClock, PLANTS, radius, space, typicalDays, type PlantId } from '@nel/shared';
import { failureOf, useCatalog, useGarden, useGrower, useMe, useSettings, useStartPlant } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { usePrefs, useToast } from '../../src/state/prefs';
import { plantArt, plantArtLocked, plantArtRatio } from '../../src/lib/photos';
import { PLANT_CATEGORY } from '../../src/lib/plantCategory';
import { unlockPath } from '../../src/features/unlock/text';
import { DEFAULT_CHOICE, PlantGuideBody, planOf, type GuideChoice } from '../../src/features/guide/PlantGuideBody';
import { Button, EmptyState, ErrorState, Icon, LoadingState, LockedStage, Note, PlantIntro, Screen, Txt } from '../../src/ui';

const isPlant = (v: string | undefined): v is PlantId => !!v && PLANTS.some((p) => p.id === v);

/**
 * S20 Start a plant, for growers already in the app (PRD 2.4, 4.3): the same guide as onboarding (S06), one plant at
 * a time, then Start. The plant slot limit applies and the server decides. Reminders are not asked again.
 */
export default function StartPlant() {
  const t = useT();
  const { plant: param, inspiredBy } = useLocalSearchParams<{ plant?: string; inspiredBy?: string }>();
  const inspirer = useGrower(inspiredBy);
  const catalog = useCatalog();
  const garden = useGarden();
  const settings = useSettings();
  const me = useMe();
  const start = useStartPlant();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const [choice, setChoice] = useState<GuideChoice>(DEFAULT_CHOICE);
  // One key per visit: a retry after a dropped connection never starts the plant twice.
  const key = useRef(`start:${param ?? ''}:${Date.now().toString(36)}`);

  const header = <Stack.Screen options={{ title: t('start.title') }} />;
  const wrap = (body: ReactNode) => <>{header}<Screen withTabBar={false} underHeader>{body}</Screen></>;

  if (!isPlant(param)) return <Redirect href="/grow-next" />;
  if (catalog.isPending || (!catalog.isFetchedAfterMount && catalog.isFetching)) return wrap(<LoadingState rows={4} />);
  if (catalog.isError) return wrap(<ErrorState failure={failureOf(catalog.error)} onRetry={() => catalog.refetch()} />);

  const c = catalog.data;
  const entry = c.entries.find((e) => e.plant.id === param);
  if (!entry) return <Redirect href="/grow-next" />;
  const plant = entry.plant;
  const name = plant.name[locale];

  if (entry.state === 'locked') {
    // Softly blurred with its lock, and the way to open it.
    return wrap(
      <View style={styles.locked}>
        <LockedStage art={plantArtLocked(plant.id)} artRatio={plantArtRatio(plant.id)} label={t('start.locked', { plant: name })} testID="locked-stage" />
        <Txt variant="h2" align="center">{t('start.locked', { plant: name })}</Txt>
        {entry.unlock ? <Txt tone="textMuted" align="center">{t('home.next.unlockAt', { path: unlockPath(t, entry.unlock.tier) })}</Txt> : null}
        <Button label={t('start.seeUnlock')} style={styles.lockedAction} onPress={() => router.replace({ pathname: '/grow-next', params: { plant: plant.id } })} />
      </View>,
    );
  }

  if (entry.state === 'growing') {
    const grow = garden.data?.find((g) => g.plantId === plant.id);
    return wrap(
      <EmptyState
        icon="seedling-outline"
        title={t('start.growing', { plant: name })}
        body={t('home.next.subtitle')}
        action={grow ? { label: t('start.openPlant', { plant: name }), onPress: () => router.replace({ pathname: '/plant/[id]', params: { id: grow.id } }) } : undefined}
      />,
    );
  }

  const full = c.slots.used >= c.slots.total;
  const reminder = settings.data?.reminderTime;

  const submit = () => {
    start.mutate({ input: { plantId: plant.id, ...planOf(plant, choice), ...(inspirer.data ? { inspiredBy: inspirer.data.id } : {}) }, key: key.current }, {
      onSuccess: (grow) => {
        toast(t('start.done', { plant: name }));
        router.replace({ pathname: '/plant/[id]', params: { id: grow.id } });
      },
      onError: (e) => {
        const f = failureOf(e);
        catalog.refetch();
        toast(f.code === 'slots_full' ? t('start.full', { total: c.slots.total }) : f.code === 'plant_locked' ? t('start.locked', { plant: name }) : f.message);
      },
    });
  };

  const facts = [
    { icon: 'time-outline' as const, label: t('home.next.days', { count: typicalDays(plant) }) },
    { icon: 'leaf-outline' as const, label: t(PLANT_CATEGORY[plant.id]) },
    ...(plant.feeding === 'none' ? [{ icon: 'water-outline' as const, label: t('fert.none') }] : []),
  ];

  // The action stays in reach at the foot of the screen: Start, with the reminder time under it; with every slot in
  // use, one line says so (tap for My Garden) over a resting button.
  const footer = (
    <View style={styles.footer}>
      {full ? (
        <Pressable onPress={() => router.navigate('/garden')} accessibilityRole="button" accessibilityLabel={`${t('start.fullShort')}. ${t('next.fullBody')}`} style={({ pressed }) => [styles.fullRow, pressed && styles.pressed]} testID="start-full">
          <Icon name="seedling-outline" size={16} tone="warningText" />
          <Txt variant="smallStrong" tone="warningText" style={styles.flex} numberOfLines={2}>{`${t('start.fullShort')} · ${t('next.myGarden')}`}</Txt>
          <Icon name="chevron-forward" size={16} tone="warningText" />
        </Pressable>
      ) : null}
      <Button label={t('start.cta', { plant: name })} icon="seedling" size="lg" full disabled={full} loading={start.isPending} onPress={submit} />
      {reminder && !full ? <Txt variant="caption" tone="textMuted" align="center">{t('start.reminderShort', { time: formatClock(reminder) })}</Txt> : null}
    </View>
  );

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader footer={footer} footerSolid>
        <PlantIntro
          art={plantArt(plant.id)}
          artRatio={plantArtRatio(plant.id)}
          kicker={entry.via === 'sprout_plus' ? t('unlock.plusLine') : t('start.kicker')}
          name={name}
          facts={facts}
          testID="start-intro"
        />
        {inspirer.data ? <Note icon="people-outline">{t('start.inspired', { name: inspirer.data.nickname })}</Note> : null}
        {entry.via === 'sprout_plus' ? <Note icon="sparkles-outline">{t('start.plusNote')}</Note> : null}
        <PlantGuideBody plant={plant} value={choice} onChange={setChoice} city={me.data?.city ?? null} grouped />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  footer: { gap: space.xs, paddingTop: space.xs },
  fullRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 40, paddingHorizontal: space.sm, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  pressed: { opacity: 0.8 },
  locked: { gap: space.sm, paddingTop: space.md },
  lockedAction: { alignSelf: 'center', marginTop: space.sm },
});
