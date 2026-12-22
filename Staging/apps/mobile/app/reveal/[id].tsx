import { Pressable, Share, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { createURL } from 'expo-linking';
import {
  CHEER_REACTIONS, color as colors, getPlant, radius, revealScore, space,
  type HarvestReveal, type MessageKey, type RevealGuessRow,
} from '@nel/shared';
import { failureOf, useRecordInterest, useReveal } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { placeLabel } from '../../src/lib/place';
import { usePrefs, useToast } from '../../src/state/prefs';
import { REACTION_ICONS } from '../../src/features/watch/cheer';
import {
  Avatar, Button, CheerWall, DetailRows, EmptyState, ErrorState, FlowSection, GlowUp, Icon, LargeTitle, ImpactStrip, LoadingState, Note, Pill,
  Screen, Txt, type GlowFrame,
} from '../../src/ui';

/**
 * Harvest reveal (PRD 7.2, S18), for followers and anyone who guessed: the glow-up, final stats, your prediction
 * score, the Wall of cheers and Grow this too. A failed crop becomes a gentle Learning reveal (what probably
 * happened, what to try), where guesses still open are void and keep their 2 points. A plant deleted, blocked or
 * no longer shared shows one neutral message (PRD 16.6). Never a location finer than city and distance band.
 */
export default function RevealScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const reveal = useReveal(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/watch'));
  const r = reveal.data;
  const title = r?.outcome === 'failed' ? t('reveal.learnTitle') : t('reveal.title');
  return (
    <>
      <Stack.Screen options={{ title }} />
      <Screen withTabBar={false} underHeader onRefresh={() => reveal.refetch()} refreshing={reveal.isRefetching}>
        {reveal.isPending ? (
          <LoadingState rows={5} />
        ) : reveal.isError ? (
          ['not_found', 'forbidden'].includes(failureOf(reveal.error).kind) ? (
            <EmptyState icon="leaf-outline" title={failureOf(reveal.error).message} body="" action={{ label: t('sprouts.back'), onPress: back }} />
          ) : (
            <ErrorState failure={failureOf(reveal.error)} onRetry={() => reveal.refetch()} />
          )
        ) : r ? (
          <Reveal r={r} />
        ) : null}
      </Screen>
    </>
  );
}

function Reveal({ r }: { r: HarvestReveal }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const plant = getPlant(r.plantId).name[locale];
  const g = r.grower;
  const failed = r.outcome === 'failed';
  const interest = useRecordInterest();
  const place = g.city ? placeLabel(t, g.city, g.band) : t('grower.areaHidden');
  const frames: GlowFrame[] = r.reel.map((d) => ({
    day: d.day,
    source: d.photoUrl ? { uri: d.photoUrl } : plantPhoto(r.plantId),
    caption: d.caption,
    real: !!d.photoUrl,
  }));
  const score = revealScore(r.guesses);
  const totalCheers = CHEER_REACTIONS.reduce((n, k) => n + r.cheers[k], 0);
  const share = async () => {
    try {
      await Share.share({ message: `${t('reveal.shareText', { name: g.nickname, plant, n: r.days })} ${createURL(`/reveal/${r.growId}`)}` });
    } catch {
      toast(t('share.failed'));
    }
  };

  return (
    <>
      {r.photosHidden ? <Note icon="eye-outline">{t('grower.photosHidden', { name: g.nickname })}</Note> : frames.length ? <GlowUp frames={frames} /> : null}

      <View style={styles.intro}>
        <LargeTitle text={failed ? t('reveal.failed', { name: g.nickname, plant }) : t('reveal.ready', { name: g.nickname, plant })} />
        <Txt tone="textMuted">{failed ? t('reveal.failedBody') : t('reveal.readyBody', { n: r.days })}</Txt>
        {r.amount ? (
          <View style={styles.pillRow}><Pill label={`${t('harvest.stat.amount')}: ${t(`harvest.amount.${r.amount}` as MessageKey)}`} tone="accent" icon="content-cut" /></View>
        ) : null}
        {!failed ? (
          // Not built yet: a tap counts interest (PRD 7.6), once per harvest.
          <Pressable
            onPress={() => interest.mutate({ kind: 'buy_nearby', ref: r.growId }, { onSuccess: () => toast(t('pl.interest')) })}
            accessibilityRole="button"
            accessibilityLabel={`${t('pl.buyNearby')}, ${t('pl.soon')}`}
            style={({ pressed }) => [styles.soon, pressed && { opacity: 0.7 }]}
            testID="buy-nearby"
          >
            <Icon name="storefront-outline" size={16} tone="textMuted" />
            <Txt variant="smallStrong" tone="textMuted">{t('pl.buyNearby')}</Txt>
            <View style={styles.soonTag}><Txt variant="caption" tone="textFaint">{t('pl.soon')}</Txt></View>
          </Pressable>
        ) : null}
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

      <ImpactStrip
        inset={false}
        label={`${t('harvest.stat.days')} ${r.days}. ${t('harvest.stat.checkIns')} ${r.checkIns}. ${t('harvest.stat.streak')} ${r.streak}.`}
        items={[
          { value: String(r.days), label: t('harvest.stat.days'), icon: 'calendar-outline' },
          { value: String(r.checkIns), label: t('harvest.stat.checkIns'), icon: 'camera-outline' },
          { value: String(r.streak), label: t('harvest.stat.streak'), icon: 'flame-outline' },
        ]}
      />

      {failed && r.learning ? (
        <FlowSection title={t('learn.lessons')}>
          <DetailRows
            items={[
              { icon: 'help-outline', label: t('learn.what'), text: r.learning.happened },
              { icon: 'bulb-outline', label: t('learn.next'), text: r.learning.nextTime },
            ]}
          />
          <Txt variant="small" tone="textMuted">{t('doctor.draft')}</Txt>
          {locale !== 'en' ? <Note icon="info-outline">{t('doctor.englishNote')}</Note> : null}
        </FlowSection>
      ) : null}

      <FlowSection title={t('reveal.score')}>
        {r.guesses.length ? (
          <>
            <Txt variant="bodyStrong" tone="accentText">{t('reveal.scoreLine', { right: score.right, made: score.made, points: score.points })}</Txt>
            <DetailRows items={r.guesses.map((x) => ({ icon: 'trending-up' as const, label: question(t, x), text: result(t, x) }))} />
          </>
        ) : (
          <Txt tone="textMuted">{t('reveal.noGuess')}</Txt>
        )}
      </FlowSection>

      <FlowSection title={t('reveal.wall')}>
        <CheerWall
          label={t('grower.wallBody', { count: totalCheers, watchers: Math.min(r.watchers, totalCheers) })}
          stickers={CHEER_REACTIONS.map((k) => ({ key: k, icon: REACTION_ICONS[k][1], label: t(`watch.cheer.${k}` as MessageKey), count: r.cheers[k] }))}
        />
        <Txt variant="small" tone="textMuted">{t('grower.wallBody', { count: totalCheers, watchers: Math.min(r.watchers, totalCheers) })}</Txt>
      </FlowSection>

      <Button
        label={t('watch.grow')}
        icon="seedling"
        size="lg"
        full
        onPress={() => router.push({ pathname: '/grow-next', params: { plant: r.plantId, inspiredBy: g.id } })}
      />
      {!failed ? <Button label={t('reveal.share')} icon="share-outline" variant="secondary" size="lg" full onPress={share} /> : null}
    </>
  );
}

type T = ReturnType<typeof useT>;

/** The guess as it was asked, in the reader's language. */
function question(t: T, x: RevealGuessRow): string {
  return x.kind === 'sprout' ? t('guess.sprout', { n: x.byDay }) : x.kind === 'leaves' ? t('guess.leaves', { n: x.byDay }) : t('guess.harvest');
}

/** What you said and how it came out. */
function result(t: T, x: RevealGuessRow): string {
  const pick = (k: string) => (k === 'yes' ? t('guess.yes') : k === 'no' ? t('guess.no') : t('guess.day', { n: k }));
  const said = t('reveal.youSaid', { pick: pick(x.choice) });
  const how = x.answer === 'void'
    ? t('reveal.void', { points: x.points })
    : x.choice === x.answer
      ? t('guess.right', { points: x.points })
      : t('guess.wrong', { points: x.points });
  return `${said}. ${how}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { gap: space.xxs },
  pillRow: { flexDirection: 'row', marginTop: space.xxs },
  soon: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 36, marginTop: space.xxs,
    paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed',
  },
  soonTag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  grower: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
});
