import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getPlant, searchPeople, space, type ConnectionPerson, type FollowState } from '@nel/shared';
import { failureOf, useConnections, useSetFollow } from '../src/services';
import { useT } from '../src/lib/i18n';
import { cityLabel } from '../src/lib/place';
import { usePrefs, useToast } from '../src/state/prefs';
import { useWatchNav } from '../src/state/watchNav';
import { selectFeedback } from '../src/lib/haptics';
import { FollowRequestsBlock } from '../src/features/watch/Requests';
import { EmptyState, ErrorState, GrowerSuggestion, ListGroup, LoadingState, QuietTabs, Screen, SearchField, Txt } from '../src/ui';
import { openStepFromError, useStepGate } from '../src/features/steps/StepGate';

type Tab = 'followers' | 'following';

/**
 * Followers and following (PRD 6.2, S10; founder, 30 Dec 2026). Follow requests first (Approve, or Decline
 * silently), then two quiet tabs, Followers and Following, each with its count, and one search over both: typing
 * shows matches from both lists, each row saying which (Follows you, Following, or both). Rows show a city and what
 * they grow now, never anything finer. A follower you don't follow yet has Follow back; a watcher has no button.
 * Unfollowing keeps the row until you leave, so a mistaken tap can be undone in place. `?tab=` picks the tab.
 */
export default function FollowingScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ tab?: string }>();
  const lite = usePrefs((s) => s.lite);
  const data = useConnections();
  const [tab, setTab] = useState<Tab>(params.tab === 'following' ? 'following' : 'followers');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const c = data.data;
  const refresh = () => { setRefreshing(true); data.refetch().finally(() => setRefreshing(false)); };

  return (
    <>
      <Stack.Screen options={{ title: t('profile.followRow') }} />
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={refresh}
        refreshing={refreshing}
        sticky={c ? (
          <View style={styles.bar}>
            <QuietTabs
              fill
              label={t('profile.followRow')}
              value={tab}
              onChange={(k) => { selectFeedback(lite); setTab(k); }}
              options={[
                { key: 'followers', label: t('conn.followersN', { n: c.followers.length }), testID: 'conn-tab-followers' },
                { key: 'following', label: t('conn.followingN', { n: c.following.length }), testID: 'conn-tab-following' },
              ]}
            />
            <SearchField value={query} onChangeText={(v) => setQuery(v.slice(0, 60))} placeholder={t('conn.search')} clearLabel={t('conn.clear')} testID="conn-search" />
          </View>
        ) : undefined}
        after={data.isPending ? <LoadingState rows={3} /> : data.isError && !c ? <ErrorState failure={failureOf(data.error)} onRetry={() => data.refetch()} /> : c ? <Lists followers={c.followers} following={c.following} tab={tab} query={query} /> : null}
      >
        <FollowRequestsBlock inset={false} />
      </Screen>
    </>
  );
}

function Lists({ followers, following, tab, query }: { followers: ConnectionPerson[]; following: ConnectionPerson[]; tab: Tab; query: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const follow = useSetFollow();
  const openWatch = useWatchNav((s) => s.open);
  // What you changed this visit, by id; and everyone shown under Following, so an unfollow keeps its row until you leave.
  const [states, setStates] = useState<Record<string, FollowState>>({});
  const seen = useRef(new Map<string, ConnectionPerson>());
  for (const p of following) seen.current.set(p.id, p);
  const followingShown = useMemo(() => {
    const ids = new Set(following.map((p) => p.id));
    return [...following, ...[...seen.current.values()].filter((p) => !ids.has(p.id))];
  }, [following]);

  const gate = useStepGate();
  const stateOf = (p: ConnectionPerson): FollowState => states[p.id] ?? p.follow;
  const toggle = (p: ConnectionPerson) => {
    const on = stateOf(p) === 'none';
    if (on && !gate('follow')) return;
    follow.mutate({ id: p.id, on }, {
      onSuccess: (st) => setStates((m) => ({ ...m, [p.id]: st })),
      onError: (e) => { if (!openStepFromError(e)) toast(failureOf(e).message, 'problem'); },
    });
  };
  const discover = () => {
    openWatch('discover');
    if (router.canGoBack()) router.back();
    else router.replace('/watch');
  };

  const q = query.trim();
  // One search over both lists: each person once, saying which list they are in.
  const everyone = useMemo(() => {
    const m = new Map<string, ConnectionPerson>();
    for (const p of [...followers, ...followingShown]) {
      const was = m.get(p.id);
      m.set(p.id, was ? { ...was, followsYou: was.followsYou || p.followsYou, follow: was.follow === 'following' ? was.follow : p.follow } : p);
    }
    return [...m.values()];
  }, [followers, followingShown]);
  const list = q ? searchPeople(everyone, q) : tab === 'followers' ? followers : followingShown;

  const tagOf = (p: ConnectionPerson): string | undefined => {
    const mine = stateOf(p) === 'following';
    if (p.followsYou && mine) return t('conn.mutual');
    if (!q) return undefined;
    return p.followsYou ? t('conn.followsYou') : mine ? t('sugg.following') : undefined;
  };
  const detail = (p: ConnectionPerson) => (p.plant ? `${getPlant(p.plant.plantId).name[locale]} · ${t('home.dayOf', { n: p.plant.day, total: p.plant.totalDays })}` : p.role === 'watcher' ? t('profile.role.watcher') : t('grower.noPlants'));

  if (!list.length) {
    if (q) return <EmptyState compact icon="search" title={t('conn.noneTitle')} body={t('conn.noneBody', { q })} />;
    return tab === 'followers'
      ? <EmptyState compact icon="people-outline" title={t('conn.noFollowers')} body={t('conn.noFollowersBody')} />
      : <EmptyState icon="people-outline" title={t('following.empty')} body={t('following.emptyBody')} action={{ label: t('following.find'), onPress: discover }} />;
  }
  return (
    <View style={styles.list}>
      {q ? <Txt variant="small" tone="textMuted" accessibilityLiveRegion="polite">{t('conn.results', { n: list.length })}</Txt> : null}
      <ListGroup>
        {list.map((p) => {
          const st = stateOf(p);
          const canFollow = p.role === 'grower';
          return (
            <View key={p.id} style={styles.row} testID={`conn-${p.id}`}>
              <GrowerSuggestion
                name={p.nickname}
                place={p.city ? cityLabel(p.city) : t('conn.noCity')}
                detail={detail(p)}
                tag={tagOf(p)}
                state={st}
                labels={{ follow: p.followsYou ? t('conn.followBack') : t('sugg.follow'), following: t('sugg.following'), requested: t('sugg.requested') }}
                onFollow={canFollow ? () => toggle(p) : undefined}
                onOpen={canFollow ? () => router.push({ pathname: '/grower/[id]', params: { id: p.id } }) : undefined}
              />
            </View>
          );
        })}
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: space.sm, paddingBottom: space.xs },
  list: { gap: space.sm },
  row: { paddingHorizontal: space.md, paddingVertical: space.xxs },
});
