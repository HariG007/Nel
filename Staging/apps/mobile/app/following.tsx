import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { formatIstClock, getPlant, space, type FeedItem, type FollowState } from '@nel/shared';
import { failureOf, useFeed, useSetFollow } from '../src/services';
import { useT } from '../src/lib/i18n';
import { placeLabel } from '../src/lib/place';
import { usePrefs, useToast } from '../src/state/prefs';
import { useWatchNav } from '../src/state/watchNav';
import { FollowRequestsBlock } from '../src/features/watch/Requests';
import { EmptyState, ErrorState, GrowerSuggestion, ListGroup, LoadingState, Screen, Section } from '../src/ui';

/**
 * Following (PRD 6.2, S10), its own page behind the people button on Watch: follow requests to a followers-only
 * account first (Approve, or Decline silently), then the growers you follow, newest check-in first, each with
 * its plant, day and a city and band (never finer). Tap a grower for their profile; Following unfollows.
 */
export default function FollowingScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const feed = useFeed('following');
  const follow = useSetFollow();
  const openWatch = useWatchNav((s) => s.open);
  // Unfollowing here keeps the row until you leave, so a mistaken tap can be undone in place.
  const [states, setStates] = useState<Record<string, FollowState>>({});

  const growers = [...new Map<string, FeedItem>((feed.data ?? []).map((f) => [f.growerId, f])).values()];
  const toggle = (id: string) => {
    const on = (states[id] ?? 'following') === 'none';
    follow.mutate({ id, on }, {
      onSuccess: (st) => setStates((m) => ({ ...m, [id]: st })),
      onError: (e) => toast(failureOf(e).message, 'problem'),
    });
  };
  const discover = () => {
    openWatch('discover');
    if (router.canGoBack()) router.back();
    else router.replace('/watch');
  };

  return (
    <Screen withTabBar={false} underHeader onRefresh={() => feed.refetch()} refreshing={feed.isRefetching}>
      <FollowRequestsBlock inset={false} />
      {feed.isPending ? (
        <LoadingState rows={3} />
      ) : feed.isError ? (
        <ErrorState failure={failureOf(feed.error)} onRetry={() => feed.refetch()} />
      ) : growers.length === 0 ? (
        <EmptyState icon="people-outline" title={t('following.empty')} body={t('following.emptyBody')} action={{ label: t('following.find'), onPress: discover }} />
      ) : (
        <Section title={t('following.growers')}>
          <ListGroup>
            {growers.map((f) => (
              <View key={f.growerId} style={styles.row}>
                <GrowerSuggestion
                  name={f.growerNickname}
                  place={`${placeLabel(t, f.city, f.distanceBand)} · ${t('watch.live', { time: formatIstClock(new Date(f.postedAt)) })}`}
                  detail={`${getPlant(f.plantId).name[locale]} · ${t('home.dayOf', { n: f.day, total: f.totalDays })}`}
                  state={states[f.growerId] ?? 'following'}
                  labels={{ follow: t('sugg.follow'), following: t('sugg.following'), requested: t('sugg.requested') }}
                  onFollow={() => toggle(f.growerId)}
                  onOpen={() => router.push({ pathname: '/grower/[id]', params: { id: f.growerId } })}
                />
              </View>
            ))}
          </ListGroup>
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.md, paddingVertical: space.xxs },
});

