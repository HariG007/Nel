import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  getPlant, isTalkKey, REPORT_REASONS, space, WRITE_KINDS,
  type MessageKey, type PostKind, type ReportReason, type TalkBadge, type TalkPage, type TalkPost, type TalkSort, type Verdict,
} from '@nel/shared';
import { failureOf, useHelpTalk, useMe, usePostTalk, useReportTalk, useSolveTalk, useTalkRoom } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { relativeTime, shortDay, shortMonth } from '../../src/lib/dates';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import {
  Button, Chip, ChoiceGroup, ChoiceRow, EmptyState, ErrorState, LoadingState, Note, NoteField, QuietTabs, Screen, Sheet, SplitPicture, TalkSummary,
  TalkThread, Txt, type TalkPostLabels,
} from '../../src/ui';

/**
 * A Grow Talk room (founder's picks 1 and 4): the question, the reference picture, the checked summary, then
 * posts with their replies on a thread line and the expert's verdict notes. Sorted by most helpful (default),
 * newest, or my city. Posts load 20 at a time. Writing opens a short sheet; a question can carry symptom chips.
 * Reading is open to all; posting needs a counted snap or a week on Nel, and never while the account is paused.
 */
export default function TalkRoomScreen() {
  const t = useT();
  const { roomId: raw } = useLocalSearchParams<{ roomId: string }>();
  const roomId = typeof raw === 'string' && isTalkKey(raw) ? raw : undefined;
  const [sort, setSort] = useState<TalkSort>('helpful');
  const room = useTalkRoom(roomId, sort);
  const first = room.data?.pages[0];
  return (
    <>
      <Stack.Screen options={{ title: t('gt.title') }} />
      {!roomId ? (
        <Screen withTabBar={false} underHeader>
          <EmptyState title={t('gt.emptyRooms')} body={t('gt.emptyRoomsBody')} />
        </Screen>
      ) : room.isPending ? (
        <Screen withTabBar={false} underHeader><LoadingState rows={5} /></Screen>
      ) : room.isError && !first ? (
        <Screen withTabBar={false} underHeader><ErrorState failure={failureOf(room.error)} onRetry={() => room.refetch()} /></Screen>
      ) : first && room.data ? (
        <Room
          pages={room.data.pages}
          sort={sort}
          onSort={setSort}
          refreshing={room.isRefetching}
          onRefresh={() => room.refetch()}
          hasMore={!!room.hasNextPage}
          loadingMore={room.isFetchingNextPage}
          onMore={() => { if (!room.isFetchingNextPage) room.fetchNextPage().catch(() => undefined); }}
        />
      ) : null}
    </>
  );
}

function Room({ pages, sort, onSort, refreshing, onRefresh, hasMore, loadingMore, onMore }: {
  pages: TalkPage[]; sort: TalkSort; onSort: (s: TalkSort) => void; refreshing: boolean; onRefresh: () => void;
  hasMore: boolean; loadingMore: boolean; onMore: () => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const me = useMe();
  const help = useHelpTalk();
  const solve = useSolveTalk();
  const page = pages[0]!;
  const r = page.room;
  // Pages can overlap when posts arrive between loads: show each post once.
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return pages.flatMap((p) => p.posts).filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  }, [pages]);
  const [writing, setWriting] = useState<{ parent: TalkPost | null } | null>(null);
  const [reporting, setReporting] = useState<TalkPost | null>(null);
  const city = me.data?.city ?? null;
  const date = (d: string) => (d ? shortDay(d, locale) : '');

  const labels: TalkPostLabels = {
    kind: (k: PostKind) => t(`gt.kind.${k}` as MessageKey),
    badge: (b: TalkBadge) => t(`gt.badge.${b}` as MessageKey),
    where: (p) => (p.author.city ? t('gt.where', { city: p.author.city, month: shortMonth(p.month, locale) }) : t('gt.whereNoCity', { month: shortMonth(p.month, locale) })),
    when: (p) => relativeTime(p.createdAt, t),
    replies: (n) => (n === 1 ? t('gt.replyOne') : t('gt.replies', { n })),
    helped: (p) => (p.helped > 0 ? String(p.helped) : t('gt.helped')),
    helpedA11y: (p) => (p.myHelped ? t('gt.helpedOnA11y', { n: p.helped }) : t('gt.helpedA11y', { n: p.helped })),
    reply: t('gt.reply'),
    more: (n) => t('gt.more', { n }),
    report: t('gt.report'),
    solved: t('gt.solved'),
    markSolved: t('gt.markSolved'),
    noteTitle: t('gt.noteTitle'),
    verdict: (v: Verdict) => t(`gt.verdict.${v}` as MessageKey),
    noteBy: (p) => (p.note ? t('gt.noteBy', { name: p.note.by.name, org: p.note.by.org, date: date(p.note.checkedOn) }) : ''),
  };
  const onHelp = (p: TalkPost) => {
    if (p.mine) return;
    help.mutate({ id: p.id, on: !p.myHelped, helped: p.helped }, { onError: (e) => useToast.getState().show(failureOf(e).message, 'problem') });
  };
  const onSolve = (p: TalkPost) => {
    solve.mutate({ id: p.id }, {
      onSuccess: () => { tapFeedback('light', lite); useToast.getState().show(t('gt.solvedDone'), 'done'); },
      onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
    });
  };
  const sorts: TalkSort[] = city ? ['helpful', 'newest', 'city'] : ['helpful', 'newest'];
  const left = Math.max(0, page.limits.postsPerDay - page.postedToday);
  const plantName = getPlant(r.plantId).name[locale];

  const footer = page.gate === 'ok'
    ? <Button label={t('gt.write')} icon="chat-outline" size="lg" full onPress={() => { selectFeedback(lite); setWriting({ parent: null }); }} />
    : <Note icon="lock-closed-outline">{page.gate === 'paused' ? t('gt.gatePaused') : t('gt.gateFirst')}</Note>;

  return (
    <Screen withTabBar={false} underHeader onRefresh={onRefresh} refreshing={refreshing} footer={footer}>
      <View style={styles.head}>
        <Txt variant="small" tone="textMuted">{`${plantName} · ${t('gt.number', { n: r.number, total: 10 })}`}</Txt>
        <Txt variant="h2" accessibilityRole="header">{r.question}</Txt>
      </View>
      <View style={styles.answer}>
        <TalkSummary
          title={t('gt.short')}
          text={r.summary ? r.summary.text : null}
          by={r.summary ? t('gt.checkedShort', { name: r.summary.by.name, date: date(r.summary.checkedOn) }) : t('gt.noSummary')}
          a11yBy={r.summary ? t('gt.checkedBy', { name: r.summary.by.name, org: r.summary.by.org, date: date(r.summary.checkedOn) }) : undefined}
        />
        {r.picture ? <SplitPicture normal={r.picture.normal} problem={r.picture.problem} normalTag={t('gt.normal')} problemTag={t('gt.problem')} /> : null}
        {r.category.key === 'pests' ? <Note icon="alert-circle-outline">{t('gt.chem')}</Note> : null}
      </View>

      <QuietTabs
        label={t('gt.sortLabel')}
        value={sort}
        onChange={(s) => { selectFeedback(lite); onSort(s); }}
        options={sorts.map((s) => ({ key: s, label: t(`gt.sort.${s}` as MessageKey), testID: `talk-sort-${s}` }))}
      />

      {posts.length ? (
        <View style={styles.list}>
          {posts.map((p) => (
            <TalkThread
              key={p.id}
              post={p}
              labels={labels}
              onHelp={onHelp}
              onReply={(x) => { if (page.gate === 'ok') setWriting({ parent: x }); else useToast.getState().show(page.gate === 'paused' ? t('gt.gatePaused') : t('gt.gateFirst'), 'note'); }}
              onReport={(x) => setReporting(x)}
              onSolve={onSolve}
            />
          ))}
          {hasMore ? <Button label={t('gt.loadMore')} variant="secondary" loading={loadingMore} full onPress={onMore} /> : null}
        </View>
      ) : (
        <EmptyState compact icon="chat-outline" title={t('gt.emptyTitle')} body={t('gt.emptyBody')} />
      )}

      {page.gate === 'ok' ? <Txt variant="small" tone="textMuted" align="center">{t('gt.left', { n: left })}</Txt> : null}

      <Composer
        open={!!writing}
        parent={writing?.parent ?? null}
        page={page}
        onClose={() => setWriting(null)}
      />
      <ReportSheet post={reporting} onClose={() => setReporting(null)} />
    </Screen>
  );
}

/** Writing a post or a reply: what kind it is, symptom chips for a question, the text, Post. */
function Composer({ open, parent, page, onClose }: { open: boolean; parent: TalkPost | null; page: TalkPage; onClose: () => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const post = usePostTalk();
  const kinds = WRITE_KINDS.filter((k) => !parent || (k !== 'paati' && k !== 'question'));
  const [kind, setKind] = useState<PostKind>(parent ? 'worked' : 'question');
  const [text, setText] = useState('');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  // One key per draft: a retried tap after a dropped connection never posts twice.
  const draft = useRef(`${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`);
  const asking = kind === 'question' && !parent;
  const chars = [...text.trim()].length;
  const ready = chars >= page.limits.minChars && chars <= page.limits.maxChars && !post.isPending;
  const reset = () => { setText(''); setSymptoms([]); setKind(parent ? 'worked' : 'question'); draft.current = `${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`; };
  const send = () => {
    if (!ready) return;
    post.mutate({ input: { roomId: page.room.id, parentId: parent?.id ?? null, kind: kinds.includes(kind) ? kind : kinds[0]!, text, symptoms: asking ? symptoms : [] }, key: draft.current }, {
      onSuccess: (p) => {
        tapFeedback('light', lite);
        useToast.getState().show(p.text.includes('•••') ? t('gt.postedMasked') : t('gt.posted'), 'done');
        reset();
        onClose();
      },
      onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
    });
  };
  const toggle = (k: string) => setSymptoms((s) => (s.includes(k) ? s.filter((x) => x !== k) : s.length >= page.limits.maxSymptoms ? s : [...s, k]));
  return (
    <Sheet visible={open} onClose={onClose} title={parent ? t('gt.replyTo', { name: parent.author.nickname }) : t('gt.write')}>
      <Txt variant="smallStrong">{t('gt.kindLabel')}</Txt>
      <View style={styles.wrap} accessibilityRole="radiogroup">
        {kinds.map((k) => <Chip key={k} label={t(`gt.kind.${k}` as MessageKey)} selected={k === kind} onPress={() => { selectFeedback(lite); setKind(k); }} />)}
      </View>
      {asking && page.room.symptoms.length ? (
        <>
          <Txt variant="smallStrong">{t('gt.symptoms')}</Txt>
          <View style={styles.wrap}>
            {page.room.symptoms.map((s) => <Chip key={s.key} label={s.label} selected={symptoms.includes(s.key)} onPress={() => { selectFeedback(lite); toggle(s.key); }} />)}
          </View>
        </>
      ) : null}
      <NoteField value={text} onChangeText={setText} placeholder={asking ? t('gt.placeholderQ') : t('gt.placeholder')} max={page.limits.maxChars} testID="talk-text" />
      <Note icon="shield-checkmark">{t('gt.privacy')}</Note>
      <Button label={t('gt.post')} icon="send-outline" size="lg" full disabled={!ready} loading={post.isPending} onPress={send} />
    </Sheet>
  );
}

function ReportSheet({ post, onClose }: { post: TalkPost | null; onClose: () => void }) {
  const t = useT();
  const report = useReportTalk();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const close = () => { setReason(null); onClose(); };
  return (
    <Sheet visible={!!post} onClose={close} title={t('gt.reportTitle')}>
      <Txt variant="small" tone="textMuted">{t('gt.reportBody')}</Txt>
      <ChoiceGroup>
        {REPORT_REASONS.map((r) => <ChoiceRow key={r} label={t(`report.reason.${r}` as MessageKey)} selected={reason === r} onPress={() => setReason(r)} />)}
      </ChoiceGroup>
      <Button
        label={t('gt.report')}
        variant="danger"
        full
        disabled={!reason || !post}
        loading={report.isPending}
        onPress={() => {
          if (!post || !reason) return;
          report.mutate({ id: post.id, reason }, {
            onSuccess: () => { useToast.getState().show(t('gt.reported'), 'done'); close(); },
            onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
          });
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs },
  answer: { gap: space.sm },
  list: { gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
