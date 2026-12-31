import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  clampVitality, color as colors, getPlant, istDayKey, plantRun, radius, space, vitalityWord, type CheerReaction, type MessageKey, type PlantPage,
} from '@nel/shared';
import { failureOf, usePlantPage } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { placeLabel } from '../../src/lib/place';
import { usePrefs } from '../../src/state/prefs';
import { useCheerAction, useCheerGuard, useCheersToday, useReactions } from '../../src/features/watch/cheer';
import { DaysAccordion } from '../../src/features/days/DayTimeline';
import { PlantHero } from '../../src/features/grow/PlantHero';
import {
  Avatar, Button, CheerButton, EmptyState, ErrorState, LoadingState, Note, Pill, ProfileGate, RoundButton, Screen, Txt, VitalityChip,
} from '../../src/ui';

/**
 * S14 Plant page (PRD 6.6, 6.8): one plant, day by day. Today's picture, Day N of M and the grower's stage tap, the
 * vitality score, who grows it (city and band only), cheers, and Grow this too, which
 * starts the same plant for you and keeps the link to this grower. Followers-only plants show a gate.
 */
export default function PlantPageScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const page = usePlantPage(id);
  const p = page.data;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/watch'));

  return (
    <>
      <Stack.Screen options={{ title: p ? '' : t('pp.title'), headerTitle: p ? () => null : undefined }} />
      {/* Grow this too stays at the bottom while the days scroll (founder, 31 Dec 2026); none once the crop has ended. */}
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={() => page.refetch()}
        refreshing={page.isRefetching}
        footer={p && !p.harvested && !p.failed ? (
          <Button
            label={t('watch.grow')}
            icon="seedling"
            size="lg"
            full
            onPress={() => router.push({ pathname: '/grow-next', params: { plant: p.grow.plantId, inspiredBy: p.grower.id } })}
          />
        ) : undefined}
      >
        {page.isPending ? (
          <LoadingState rows={4} />
        ) : page.isError ? (
          failureOf(page.error).code === 'followers_only' ? (
            <ProfileGate icon="lock-closed-outline" title={failureOf(page.error).message} body="">
              <Button label={t('sprouts.back')} variant="secondary" onPress={back} />
            </ProfileGate>
          ) : failureOf(page.error).kind === 'not_found' ? (
            <EmptyState icon="leaf-outline" title={failureOf(page.error).message} body="" action={{ label: t('sprouts.back'), onPress: back }} />
          ) : (
            <ErrorState failure={failureOf(page.error)} onRetry={() => page.refetch()} />
          )
        ) : p ? (
          <Page p={p} />
        ) : null}
      </Screen>
    </>
  );
}

function Page({ p }: { p: PlantPage }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const { picks } = useCheersToday();
  const cheer = useCheerAction();
  const reactions = useReactions();
  const guard = useCheerGuard();
  const plant = getPlant(p.grow.plantId);
  const name = plant.name[locale];
  const g = p.grower;
  const picked = picks[p.grow.id] ?? p.myCheerToday ?? undefined;
  const total = Object.values(p.cheers).reduce((a, b) => a + b, 0);
  const score = clampVitality(p.vitality);
  const word = t(`sprouts.vital.${vitalityWord(score)}` as MessageKey);
  const place = g.city ? placeLabel(t, g.city, g.band) : t('grower.areaHidden');
  const ended = p.harvested || p.failed;
  const today = p.days.find((d) => d.day === p.grow.day) ?? p.days[p.days.length - 1];
  const openGrower = () => router.push({ pathname: '/grower/[id]', params: { id: g.id } });

  return (
    <>
      <PlantHero
        plantId={plant.id}
        growId={p.grow.id}
        title={name}
        subtitle={t('pp.by', { name: g.nickname })}
        status={
          <>
            <VitalityChip score={score} word={word} label={t('sprouts.vitality', { score, word })} />
            {p.stageToday ? <Pill label={t(`stage.${p.stageToday}` as MessageKey)} icon="seedling-outline" /> : null}
            {ended ? <Pill label={t('pp.ended')} /> : null}
          </>
        }
        stats={[
          { icon: 'calendar-outline', value: `${p.grow.day}/${p.grow.totalDays}`, label: t('hub.stat.day') },
          { icon: 'flame-outline', value: String(plantRun(p.days, istDayKey(new Date()))), label: t('hub.stat.run') },
          { icon: 'sparkles-outline', value: String(total), label: t('hub.stat.cheers') },
          { icon: 'seedling-outline', value: String(p.inspired), label: t('hub.stat.inspired') },
        ]}
        days={p.days}
        photosHidden={p.photosHidden}
        testID="plant-hero"
      />
      {/* The grower card (founder's pick 11, 31 Dec 2026): who grows it, a round cheer and a round open, in one row.
          The name and the arrow open the grower; the heart cheers (hold for the other reactions). */}
      <View style={styles.growerCard} testID="grower-card">
        <Pressable
          onPress={openGrower}
          accessibilityRole="button"
          accessibilityLabel={`${t('pp.by', { name: g.nickname })}, ${place}`}
          style={({ pressed }) => [styles.grower, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Avatar name={g.nickname} size={40} />
          <View style={styles.flex}>
            <Txt variant="bodyStrong" numberOfLines={1}>{t('pp.by', { name: g.nickname })}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{place}</Txt>
          </View>
        </Pressable>
        <CheerButton
          glass
          round
          muted
          reactions={reactions}
          picked={picked}
          onReact={(k) => cheer({ growId: p.grow.id, growerId: g.id, growerNickname: g.nickname }, k as CheerReaction | null)}
          canCheer={() => guard({ growId: p.grow.id, growerId: g.id })}
          label={t('watch.cheerBtn')}
          cheeredLabel={(n) => t('watch.cheeredAs', { name: n })}
        />
        <RoundButton muted icon="chevron-forward" label={t('pp.openGrower', { name: g.nickname })} onPress={openGrower} testID="grower-open" />
      </View>

      {p.photosHidden ? <Note icon="eye-outline">{t('grower.photosHidden', { name: g.nickname })}</Note> : null}

      {p.inspired > 0 ? (
        <Txt variant="small" tone="textMuted" align="center">{p.inspired === 1 ? t('pp.inspiredOne') : t('pp.inspired', { count: p.inspired })}</Txt>
      ) : null}

      <DaysAccordion days={p.days} start={today?.day ?? 1} title={t('pp.days')} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  growerCard: { flexDirection: 'row', alignItems: 'center', gap: space.xs, padding: space.sm, paddingLeft: space.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  grower: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
});
