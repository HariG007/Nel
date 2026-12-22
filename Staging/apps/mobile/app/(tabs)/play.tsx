import { StyleSheet, View } from 'react-native';
import { canUpvote, color as colors, space, type MessageKey } from '@nel/shared';
import { failureOf, useIdeas, usePolls, useUpvoteIdea } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { selectFeedback } from '../../src/lib/haptics';
import { PollBlock } from '../../src/features/polls/PollBlock';
import { ComingSoonCard, EmptyState, ErrorState, IdeaRow, LoadingState, Screen, Section, Txt } from '../../src/ui';

/**
 * Play (PRD 7.6, 8; S34): your say first, then games when they come. Open polls (results show after you vote), closed
 * ones with their results, and the ideas board, where people upvote what Nel builds next. Games are a later phase.
 */
export default function PlayScreen() {
  const t = useT();
  const polls = usePolls();
  const ideas = useIdeas();
  const refresh = () => { polls.refetch(); ideas.refetch(); };
  const now = new Date().toISOString();
  const list = polls.data ?? [];
  const open = list.filter((p) => p.closesAt > now);
  const closed = list.filter((p) => p.closesAt <= now);

  return (
    <Screen nav="menu" title={t('tab.play')} onRefresh={refresh} refreshing={polls.isRefetching || ideas.isRefetching}>
      <Section title={t('pl.title')}>
        {polls.isPending ? (
          <LoadingState rows={3} />
        ) : polls.isError && !polls.data ? (
          <ErrorState failure={failureOf(polls.error)} onRetry={refresh} />
        ) : open.length ? (
          <View style={styles.stack}>{open.map((p) => <PollBlock key={p.id} poll={p} testID={`poll-${p.id}`} />)}</View>
        ) : (
          <EmptyState title={t('pl.empty')} body={t('pl.emptyBody')} />
        )}
      </Section>

      {closed.length ? (
        <Section title={t('pl.results')}>
          <View style={styles.stack}>{closed.map((p) => <PollBlock key={p.id} poll={p} testID={`poll-${p.id}`} />)}</View>
        </Section>
      ) : null}

      <Section title={t('pl.ideas')}>
        <Txt variant="small" tone="textMuted">{t('pl.ideasBody')}</Txt>
        {ideas.isPending ? <LoadingState rows={3} /> : ideas.isError && !ideas.data ? <ErrorState failure={failureOf(ideas.error)} onRetry={refresh} /> : ideas.data ? <Ideas list={ideas.data} /> : null}
      </Section>

      <ComingSoonCard icon="game-controller-outline" title={t('pl.games')} body={t('pl.gamesBody')} />
    </Screen>
  );
}

function Ideas({ list }: { list: NonNullable<ReturnType<typeof useIdeas>['data']> }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const up = useUpvoteIdea();
  const toggle = (id: string, on: boolean) => {
    selectFeedback(lite);
    up.mutate({ id, on }, { onError: (err) => { const f = failureOf(err); useToast.getState().show(f.kind === 'offline' || f.kind === 'suspended' ? f.message : t('pl.failed')); } });
  };
  return (
    <View style={styles.card}>
      {list.map((i, n) => (
        <IdeaRow
          key={i.id}
          first={n === 0}
          title={i.title}
          body={i.body}
          status={i.status}
          statusLabel={t(`pl.status.${i.status}` as MessageKey)}
          votes={i.votes}
          mine={i.mine}
          canVote={canUpvote(i.status)}
          voteLabel={t('pl.upvote', { title: i.title })}
          onToggle={() => toggle(i.id, !i.mine)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden' },
});
