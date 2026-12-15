import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  clampVitality, color as colors, getPlant, radius, space, vitalityWord, type CheerReaction, type MessageKey, type PlantPage,
} from '@nel/shared';
import { failureOf, usePlantPage } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { DISTANCE_BAND } from '../../src/lib/place';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useCheerAction, useCheersToday, useReactions } from '../../src/features/watch/cheer';
import { GuessSheet } from '../../src/features/watch/GuessSheet';
import { DayTimeline } from '../../src/features/days/DayTimeline';
import {
  Avatar, Button, EmptyState, ErrorState, FlowSection, Icon, LoadingState, Note, Pill, ProfileGate, ReactionBar, Screen, Txt, VitalityChip,
} from '../../src/ui';

/**
 * S14 Plant page (PRD 6.6, 6.8): one plant, day by day. Today's picture, Day N of M and the grower's stage tap, the
 * vitality score, who grows it (city and band only), the plant's voice today, cheers, and Grow this too, which
 * starts the same plant for you and keeps the link to this grower. Followers-only plants show a gate.
 */
export default function PlantPageScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const page = usePlantPage(id);
  const locale = usePrefs((s) => s.locale);
  const p = page.data;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/watch'));

  return (
    <>
      <Stack.Screen options={{ title: p ? getPlant(p.grow.plantId).name[locale] : t('pp.title') }} />
      <Screen withTabBar={false} underHeader title={p ? getPlant(p.grow.plantId).name[locale] : undefined} onRefresh={() => page.refetch()} refreshing={page.isRefetching}>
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
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const { picks } = useCheersToday();
  const [guess, setGuess] = useState(false);
  const cheer = useCheerAction();
  const reactions = useReactions();
  const [load, setLoad] = useState(false);
  const plant = getPlant(p.grow.plantId);
  const name = plant.name[locale];
  const g = p.grower;
  const picked = picks[p.grow.id] ?? p.myCheerToday ?? undefined;
  const total = Object.values(p.cheers).reduce((a, b) => a + b, 0);
  const score = clampVitality(p.vitality);
  const word = t(`sprouts.vital.${vitalityWord(score)}` as MessageKey);
  const lastPhoto = [...p.days].reverse().find((d) => d.photoUrl)?.photoUrl ?? null;
  const place = g.city ? `${g.city} · ${g.band ? t(DISTANCE_BAND[g.band]) : ''}`.replace(/ · $/, '') : t('grower.areaHidden');
  const ended = p.harvested || p.failed;
  const showPhoto = !lite && !p.photosHidden;
  const today = p.days.find((d) => d.day === p.grow.day) ?? p.days[p.days.length - 1];

  return (
    <>
      <View style={styles.photo} accessible accessibilityRole="image" accessibilityLabel={`${g.nickname}, ${name}, ${t('home.dayOf', { n: p.grow.day, total: p.grow.totalDays })}`}>
        {showPhoto && (!dataSaver || load) ? (
          <Image source={lastPhoto ? { uri: lastPhoto } : plantPhoto(plant.id)} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : showPhoto ? (
          <Pressable onPress={() => setLoad(true)} accessibilityRole="button" accessibilityLabel={t('pp.tapToLoad')} style={[StyleSheet.absoluteFill, styles.center]}>
            <Icon name="image-outline" size={28} tone="accentText" />
            <Txt variant="small" tone="textMuted">{t('pp.tapToLoad')}</Txt>
          </Pressable>
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center]}><Icon name="leaf" size={44} tone="accentText" /></View>
        )}
        <View style={styles.photoFoot}><Txt variant="smallStrong" tone="onCamera" fixed>{t('home.dayOf', { n: p.grow.day, total: p.grow.totalDays })}</Txt></View>
      </View>

      <View style={styles.meta}>
        <VitalityChip score={score} word={word} label={t('sprouts.vitality', { score, word })} />
        {p.stageToday ? <Pill label={t(`stage.${p.stageToday}` as MessageKey)} icon="seedling-outline" /> : null}
        {ended ? <Pill label={t('pp.ended')} /> : null}
      </View>

      <Pressable
        onPress={() => router.push({ pathname: '/grower/[id]', params: { id: g.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${t('pp.by', { name: g.nickname })}, ${place}`}
        style={({ pressed }) => [styles.grower, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Avatar name={g.nickname} size={40} />
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{t('pp.by', { name: g.nickname })}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{place}</Txt>
        </View>
        <Icon name="chevron-forward" size={18} tone="textMuted" />
      </Pressable>

      {p.voiceToday ? (
        <View style={styles.voice} accessible accessibilityLabel={`${t('pp.voice')}: ${p.voiceToday}`}>
          <Txt variant="smallStrong" tone="accentText">{t('pp.voice')}</Txt>
          <Txt variant="h3">{`“${p.voiceToday}”`}</Txt>
        </View>
      ) : null}

      {p.photosHidden ? <Note icon="eye-outline">{t('grower.photosHidden', { name: g.nickname })}</Note> : null}

      <View style={styles.cheers}>
        <ReactionBar reactions={reactions} picked={picked} onReact={(k) => cheer({ growId: p.grow.id, growerId: g.id, growerNickname: g.nickname }, k as CheerReaction)} />
        <Txt variant="small" tone="textMuted">{t('watch.cheers', { count: total })}</Txt>
      </View>

      <View style={styles.actions}>
        <View style={styles.flex}>
          <Button label={t('watch.guess')} variant="secondary" full onPress={() => setGuess(true)} />
        </View>
        <View style={styles.flex}>
          <Button label={t('pp.compare')} variant="secondary" full onPress={() => useToast.getState().show(t('pp.compareSoon'))} />
        </View>
      </View>
      {!ended ? (
        <Button
          label={t('watch.grow')}
          icon="seedling"
          size="lg"
          full
          onPress={() => router.push({ pathname: '/grow-next', params: { plant: plant.id, inspiredBy: g.id } })}
        />
      ) : null}
      {p.inspired > 0 ? (
        <Txt variant="small" tone="textMuted" align="center">{p.inspired === 1 ? t('pp.inspiredOne') : t('pp.inspired', { count: p.inspired })}</Txt>
      ) : null}

      <FlowSection title={t('pp.days')}>
        <DayTimeline days={p.days} name={name} start={today?.day ?? 1} photosHidden={p.photosHidden} />
      </FlowSection>
      <GuessSheet growId={guess ? p.grow.id : null} onClose={() => setGuess(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.xs },
  photo: { aspectRatio: 16 / 10, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  photoFoot: { position: 'absolute', left: space.sm, bottom: space.sm, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  grower: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  voice: { gap: space.xs, padding: space.md, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.accentSoft },
  cheers: { gap: space.xs },
  actions: { flexDirection: 'row', gap: space.xs },
});
