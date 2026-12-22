import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getPlant, space, type CheerReaction } from '@nel/shared';
import { failureOf, useReactToSnap, useReceivedSnap } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { plantPhoto } from '../../src/lib/photos';
import { selectFeedback } from '../../src/lib/haptics';
import { useReactions } from '../../src/features/watch/cheer';
import { Avatar, Button, EmptyState, ErrorState, GlassPill, LoadingState, PlantPhoto, ReactionBar, Screen, Txt } from '../../src/ui';

/**
 * S62 A snap someone sent you (PRD 7.14): one large photo with the plant and Day N, who sent it and their note, a
 * cheer back in one tap (it counts as a cheer), and their garden. Expired, removed or from someone you blocked:
 * one neutral line.
 */
export default function ReceivedSnapScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const snap = useReceivedSnap(typeof id === 'string' ? id : '');
  const s = snap.data;
  const failure = snap.isError ? failureOf(snap.error) : null;
  return (
    <>
      <Stack.Screen options={{ title: t('rs.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => snap.refetch()} refreshing={snap.isRefetching}>
        {snap.isPending ? (
          <LoadingState rows={3} />
        ) : failure && !s ? (
          failure.kind === 'not_found'
            ? <EmptyState title={t('rs.gone.title')} body={t('rs.gone.body')} />
            : <ErrorState failure={failure} onRetry={() => snap.refetch()} />
        ) : s ? (
          <Body id={s.id} />
        ) : null}
      </Screen>
    </>
  );
}

function Body({ id }: { id: string }) {
  const t = useT();
  const locale = usePrefs((st) => st.locale);
  const lite = usePrefs((st) => st.lite);
  const snap = useReceivedSnap(id);
  const react = useReactToSnap(id);
  const reactions = useReactions();
  const s = snap.data;
  if (!s) return null;
  const plant = getPlant(s.plantId).name[locale];
  const cheer = (k: string) => {
    selectFeedback(lite);
    const next = s.reaction === k ? null : (k as CheerReaction);
    react.mutate(next, { onError: (err) => useToast.getState().show(failureOf(err).message) });
  };
  return (
    <>
      <PlantPhoto source={s.photoUrl ? { uri: s.photoUrl } : plantPhoto(s.plantId)} height={420} label={`${plant}, ${t('common.day', { n: s.day })}`}>
        <GlassPill icon="leaf" label={`${plant} · ${t('common.day', { n: s.day })}`} />
      </PlantPhoto>

      <View style={styles.from}>
        <Avatar name={s.from.nickname} size={40} />
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{t('rs.from', { name: s.from.nickname })}</Txt>
          <Txt variant="small" tone="textFaint" numberOfLines={1}>{t('rs.until', { date: shortDay(s.expiresOn, locale) })}</Txt>
        </View>
      </View>

      {s.note ? <Txt variant="h3" style={styles.note}>{`“${s.note}”`}</Txt> : null}

      <View style={styles.cheer}>
        <Txt variant="smallStrong" tone="textMuted">{s.reaction ? t('rs.cheered') : t('rs.cheer')}</Txt>
        <ReactionBar reactions={reactions} picked={s.reaction ?? undefined} onReact={cheer} />
      </View>

      <Button label={t('rs.garden', { name: s.from.nickname })} variant="secondary" onPress={() => router.push({ pathname: '/grower/[id]', params: { id: s.from.id } })} full />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  from: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  note: { paddingHorizontal: space.xxs },
  cheer: { gap: space.xs },
});
