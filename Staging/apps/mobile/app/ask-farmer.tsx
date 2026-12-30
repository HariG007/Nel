import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  color as colors, formatIstClock, getPlant, istDayKey, QNA_MAX_CHARS, QNA_PER_MONTH, QNA_VOTES_PER_DAY, radius, space,
  type QnaBoard, type QnaQuestion,
} from '@nel/shared';
import { failureOf, useAskQuestion, useQnaBoard, useVoteQuestion } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { shortDay, relativeTime } from '../src/lib/dates';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import { Avatar, Button, ErrorState, Icon, LoadingState, Note, NoteField, Pill, QuestionRow, Screen, Section, Txt } from '../src/ui';

/**
 * Ask a farmer (PRD 7.8): this month's session with a local farmer or horticulture student. People ask short
 * questions (3 a month) and upvote others (10 a day); the admin picks the top ones for the session, and answers are
 * published in the Learning Hub. A near-copy of an open question points to it for an upvote instead. A live session
 * links to YouTube Live (chat off, reactions only).
 */
export default function AskFarmerScreen() {
  const t = useT();
  const board = useQnaBoard();
  const b = board.data;
  return (
    <>
      <Stack.Screen options={{ title: t('qna.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => board.refetch()} refreshing={board.isRefetching}>
        {board.isPending ? (
          <LoadingState rows={4} />
        ) : board.isError && !b ? (
          <ErrorState failure={failureOf(board.error)} onRetry={() => board.refetch()} />
        ) : b ? (
          <Board b={b} />
        ) : null}
      </Screen>
    </>
  );
}

function Board({ b }: { b: QnaBoard }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const ask = useAskQuestion();
  const vote = useVoteQuestion();
  const [text, setText] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const attempt = useRef(0);
  const s = b.session;
  const at = new Date(s.startsAt);
  const day = (d: Date) => (istDayKey(d) === istDayKey(new Date()) ? t('in.today') : shortDay(istDayKey(d), locale));
  const when = `${day(at)}, ${formatIstClock(at)}`;
  const left = Math.max(0, QNA_PER_MONTH - b.askedThisMonth);
  const votesLeft = Math.max(0, QNA_VOTES_PER_DAY - b.votedToday);

  const send = () => {
    if (ask.isPending || !text.trim()) return;
    attempt.current += 1;
    ask.mutate({ text, plantId: null, key: `qna:${attempt.current}:${text.length}` }, {
      onSuccess: (q) => { tapFeedback('light', lite); setText(''); setFlash(q.id); useToast.getState().show(q.masked ? t('qna.askedMasked') : t('qna.asked'), 'done'); },
      onError: (e) => {
        const f = failureOf(e);
        // A near-copy: point at the question already there, so one tap upvotes it.
        const dup = f.code?.startsWith('qna_duplicate:') ? f.code.slice('qna_duplicate:'.length) : null;
        if (dup) setFlash(dup);
        useToast.getState().show(f.message, 'problem');
      },
    });
  };
  const toggleVote = (q: QnaQuestion) => {
    selectFeedback(lite);
    vote.mutate({ id: q.id, on: !q.myVote, votes: q.votes }, { onError: (e) => useToast.getState().show(failureOf(e).message, 'problem') });
  };
  const meta = (q: QnaQuestion) => [q.mine ? t('qna.you') : q.askedBy, q.plantId ? getPlant(q.plantId).name[locale] : '', relativeTime(q.askedAt, t)].filter(Boolean).join(' · ');
  const badge = (q: QnaQuestion) => (q.status === 'answered'
    ? <View style={styles.badge}><Pill label={t('qna.answered')} tone="accent" icon="checkmark" /></View>
    : q.status === 'picked' ? <View style={styles.badge}><Pill label={t('qna.picked')} tone="warning" icon="star" /></View> : undefined);

  return (
    <View style={styles.page}>
      {/* One header (founder's pick G1, 30 Dec 2026): who, what and when together; no separate expert card. */}
      <View style={styles.header} accessible accessibilityLabel={[s.status === 'live' ? t('qna.liveNow') : s.status === 'done' ? t('qna.done') : t('qna.kicker'), s.title, s.expert.name, s.expert.verified ? t('lh.verified') : '', s.expert.role, when].filter(Boolean).join('. ')}>
        <Avatar name={s.expert.name} size={44} />
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={2}>{s.title}</Txt>
          <View style={styles.by}>
            <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{s.expert.name}</Txt>
            {s.expert.verified ? <Icon name="verified" size={14} tone="accentText" /> : null}
            <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{` · ${when}`}</Txt>
          </View>
        </View>
        {s.status === 'live' ? <Pill label={t('qna.liveNow')} tone="accent" icon="live" /> : null}
      </View>
      {s.status === 'live' && s.liveUrl ? (
        <Button label={t('qna.watchLive')} icon="live" full onPress={() => { Linking.openURL(s.liveUrl ?? '').catch(() => useToast.getState().show(t('lh.cannotOpen'), 'problem')); }} />
      ) : s.status === 'done' ? <Txt variant="small" tone="textMuted">{t('qna.doneBody')}</Txt> : null}

      {b.closed ? (
        <Note icon="lock-closed-outline">{t('qna.closed')}</Note>
      ) : (
        <View style={styles.ask}>
          <NoteField value={text} onChangeText={setText} placeholder={t('qna.placeholder')} max={QNA_MAX_CHARS} testID="qna-text" />
          <View style={styles.askRow}>
            <Txt variant="small" tone="textMuted" style={styles.flex}>
              {!left ? t('qna.noneLeft') : left <= 1 ? t('qna.left', { n: left, close: day(new Date(s.questionsCloseAt)) }) : ''}
            </Txt>
            <Button label={t('qna.ask')} disabled={!left || text.trim().length < 10} loading={ask.isPending} onPress={send} />
          </View>
        </View>
      )}

      <Section title={t('qna.board')} action={votesLeft <= 3 ? <Txt variant="small" tone="textMuted">{t('qna.votesLeft', { n: votesLeft })}</Txt> : undefined}>
        <View>
          {b.questions.map((q) => (
            <QuestionRow
              key={q.id}
              text={q.text}
              meta={meta(q)}
              votes={q.votes}
              voted={q.myVote}
              voteLabel={q.myVote ? t('qna.unvote') : t('qna.vote')}
              canVote={!q.mine && q.status === 'open' && !b.closed && (q.myVote || votesLeft > 0)}
              onVote={() => toggleVote(q)}
              badge={badge(q)}
              flash={flash === q.id}
              onPress={q.answerId ? () => router.push({ pathname: '/learn/[id]', params: { id: q.answerId ?? '' } }) : undefined}
              testID={`q-${q.id}`}
            />
          ))}
        </View>
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  flex: { flex: 1 },
  ask: { gap: space.xs },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  by: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { paddingTop: 4 },
});
