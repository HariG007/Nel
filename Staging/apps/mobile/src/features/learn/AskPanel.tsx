import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  canChangeAsk, color as colors, farmerNames, getPlant, radius, space,
  type AskAnswered, type AskBoard, type AskQuestion, type Locale, type PlantId,
} from '@nel/shared';
import { failureOf, useAskBoard, useAskFarmer, useEditAsk, useGarden, useHelpedAsk, useMeTooAsk, useWithdrawAsk } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { relativeTime, shortDay } from '../../lib/dates';
import { selectFeedback, tapFeedback } from '../../lib/haptics';
import {
  AnsweredCard, AskSteps, Avatar, AvatarStack, Button, ChoiceGroup, ChoiceRow, EmptyState, ErrorState, HelpedButton, Icon,
  LoadingState, Note, NoteField, Sheet, Txt, type AnsweredCardLabels,
} from '../../ui';

/**
 * Ask a farmer v1 (founder, 30 Dec 2026; PRD 7.8). One card on top says where you are and what to do:
 * - nothing asked: the farmers' faces and one button (E2);
 * - waiting: your question with Asked › A farmer is looking › Answered by <day>, and Edit / Take back until a
 *   farmer starts (W1);
 * - answered: your question with the farmer's reply under it, like a thread (A2), That helped and Ask another.
 * Below, answered questions for everyone, your plants first, each with Me too (L3 with L2's tag). One open
 * question at a time; the server holds the rules and limits. The old live-session board stays switched off for v2.
 */
export function AskPanel() {
  const board = useAskBoard();
  const b = board.data;
  if (board.isPending) return <LoadingState rows={3} />;
  if (board.isError && !b) return <ErrorState failure={failureOf(board.error)} onRetry={() => board.refetch()} />;
  return b ? <Board b={b} /> : null;
}

function newKey() { return `${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`; }

function Board({ b }: { b: AskBoard }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const garden = useGarden();
  const meToo = useMeTooAsk();
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState<AskQuestion | null>(null);
  const [withdrawing, setWithdrawing] = useState<AskQuestion | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const myPlants = useMemo(() => [...new Set((garden.data ?? []).filter((g) => g.status !== 'harvested' && g.status !== 'failed').map((g) => g.plantId))], [garden.data]);
  const plantName = (id: PlantId | null) => (id ? getPlant(id).name[locale] : null);

  // A card the person was sent to ("See the answer") comes first, lit for a moment.
  const answered = useMemo(() => {
    if (!flash) return b.answered;
    const hit = b.answered.find((a) => a.id === flash);
    return hit ? [hit, ...b.answered.filter((a) => a.id !== flash)] : b.answered;
  }, [b.answered, flash]);

  const cardLabels: AnsweredCardLabels = {
    mine: t('af.yourPlant'),
    meToo: (n) => (n > 0 ? t('af.meToo', { n }) : t('af.meTooZero')),
    meTooA11y: (on, n) => (on ? t('af.meTooOn', { n }) : t('af.meTooOff', { n })),
    more: t('af.more'),
    less: t('af.less'),
  };
  const onMeToo = (a: AskAnswered) => {
    selectFeedback(lite);
    meToo.mutate({ id: a.id, on: !a.myMeToo, meToo: a.meToo }, { onError: (e) => useToast.getState().show(failureOf(e).message, 'problem') });
  };
  const startAsk = () => { selectFeedback(lite); setAsking(true); };

  return (
    <View style={styles.page}>
      {b.mine ? (
        b.mine.state === 'answered'
          ? <AnsweredMine q={b.mine} paused={b.paused} onAnother={startAsk} />
          : <Waiting q={b.mine} onEdit={() => setEditing(b.mine)} onWithdraw={() => setWithdrawing(b.mine)} />
      ) : (
        <Start b={b} paused={b.paused} onAsk={startAsk} />
      )}

      <View style={styles.list}>
        <Txt variant="small" tone="textMuted" accessibilityRole="header">{t('af.answeredList')}</Txt>
        {answered.length ? answered.map((a) => (
          <AnsweredCard
            key={a.id}
            question={a.question}
            plant={plantName(a.plantId)}
            mine={!!a.plantId && myPlants.includes(a.plantId)}
            farmer={a.answer.by.name}
            answer={a.answer.text}
            meToo={a.meToo}
            myMeToo={a.myMeToo}
            labels={cardLabels}
            onMeToo={() => onMeToo(a)}
            flash={flash === a.id}
            testID={`ask-a-${a.id}`}
          />
        )) : <EmptyState compact icon="chat-outline" title={t('af.noneTitle')} body={t('af.noneBody')} />}
      </View>

      <AskSheet
        open={asking}
        b={b}
        myPlants={myPlants}
        onClose={() => setAsking(false)}
        onSee={(id) => { setAsking(false); setFlash(id); setTimeout(() => setFlash((f) => (f === id ? null : f)), 2400); }}
      />
      <EditSheet q={editing} max={b.limits.maxChars} min={b.limits.minChars} onClose={() => setEditing(null)} />
      <WithdrawSheet q={withdrawing} onClose={() => setWithdrawing(null)} />
    </View>
  );
}

/** E2: who answers, one line on what to do, one button. Paused: a note instead of the button. */
function Start({ b, paused, onAsk }: { b: AskBoard; paused: boolean; onAsk: () => void }) {
  const t = useT();
  const names = farmerNames(b.farmers.map((f) => f.name), b.farmersTotal);
  const who = names.first.length >= 2
    ? (names.more ? t('af.farmers', { a: names.first[0]!, b: names.first[1]!, n: names.more }) : t('af.farmersTwo', { a: names.first[0]!, b: names.first[1]! }))
    : names.first.length === 1 ? t('af.farmersOne', { a: names.first[0]! }) : '';
  return (
    <View style={styles.card} testID="ask-start">
      {who ? (
        <View style={styles.row}>
          <AvatarStack names={b.farmers.map((f) => f.name)} />
          <Txt variant="small" tone="textMuted" style={styles.flex}>{who}</Txt>
        </View>
      ) : null}
      <Txt variant="h3" accessibilityRole="header">{t('af.title')}</Txt>
      {paused
        ? <Note icon="lock-closed-outline">{t('af.paused')}</Note>
        : <View testID="ask-open"><Button label={t('af.ask')} icon="chat-outline" full onPress={onAsk} /></View>}
    </View>
  );
}

function context(q: AskQuestion, t: ReturnType<typeof useT>, locale: Locale): string {
  if (!q.plantId) return '';
  const name = getPlant(q.plantId).name[locale];
  return q.day ? t('af.dayN', { plant: name, n: q.day }) : name;
}

/** W1: your question and the three dots; Edit and Take back until a farmer starts on it. */
function Waiting({ q, onEdit, onWithdraw }: { q: AskQuestion; onEdit: () => void; onWithdraw: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const ctx = context(q, t, locale);
  const change = canChangeAsk({ mine: true, state: q.state });
  return (
    <View style={styles.card} testID="ask-waiting">
      <View style={styles.row}>
        <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.flex}>{ctx ? t('af.yourQCtx', { ctx }) : t('af.yourQ')}</Txt>
        {q.withSnap ? <Icon name="image-outline" size={16} tone="textMuted" /> : null}
      </View>
      <Txt selectable>{q.text}</Txt>
      <AskSteps state={q.state} labels={[t('af.step.asked'), t('af.step.looking'), t('af.step.answered')]} by={t('af.by', { date: shortDay(q.answerBy, locale) })} />
      {change ? (
        <View style={styles.actions}>
          <TextAction label={t('af.edit')} onPress={onEdit} testID="ask-edit" />
          <TextAction label={t('af.withdraw')} onPress={onWithdraw} testID="ask-withdraw" />
        </View>
      ) : null}
    </View>
  );
}

/** A2: your question, the farmer's reply under it on a thread line, That helped, Ask another. */
function AnsweredMine({ q, paused, onAnother }: { q: AskQuestion; paused: boolean; onAnother: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const helped = useHelpedAsk();
  const a = q.answer;
  if (!a) return null;
  const ctx = context(q, t, locale);
  return (
    <View style={styles.card} testID="ask-answered">
      <Txt variant="small" tone="textMuted" numberOfLines={1}>{ctx ? t('af.youCtx', { ctx }) : t('af.you')}</Txt>
      <Txt variant="bodyStrong" selectable>{q.text}</Txt>
      <View style={styles.thread}>
        <Avatar name={a.by.name} size={28} />
        <View style={styles.flex}>
          <View style={styles.who}>
            <Txt variant="bodyStrong" numberOfLines={1} style={styles.shrink}>{a.by.name}</Txt>
            {a.by.verified ? <Icon name="verified" size={14} tone="accentText" /> : null}
            <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{`· ${relativeTime(a.at, t)}`}</Txt>
          </View>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{a.by.city ? `${a.by.role} · ${a.by.city}` : a.by.role}</Txt>
          <Txt selectable style={styles.answer}>{a.text}</Txt>
          <View style={styles.actions}>
            <HelpedButton
              on={q.helped}
              label={t('af.helped')}
              a11y={q.helped ? t('af.helpedOn') : t('af.helpedOff')}
              disabled={false}
              onPress={() => helped.mutate({ id: q.id, on: !q.helped }, {
                onSuccess: () => { if (!q.helped) tapFeedback('light', usePrefs.getState().lite); },
                onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
              })}
              testID="ask-helped"
            />
            <View style={styles.flex} />
            {!paused ? <TextAction label={t('af.another')} onPress={onAnother} testID="ask-another" /> : null}
          </View>
        </View>
      </View>
    </View>
  );
}

function TextAction({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]} testID={testID}>
      <Txt variant="smallStrong">{label}</Txt>
    </Pressable>
  );
}

/**
 * Asking: which plant (yours first, or something else), today's snap if there is one, the words, and a line on
 * what happens next. A near-copy of an answered question shows that answer first, with Ask anyway.
 */
function AskSheet({ open, b, myPlants, onClose, onSee }: { open: boolean; b: AskBoard; myPlants: PlantId[]; onClose: () => void; onSee: (id: string) => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const garden = useGarden();
  const ask = useAskFarmer();
  const [plant, setPlant] = useState<PlantId | null | undefined>(undefined);
  const [snap, setSnap] = useState(true);
  const [text, setText] = useState('');
  const [dup, setDup] = useState<AskAnswered | null>(null);
  // One key per draft: a retried tap after a dropped connection never asks twice.
  const draft = useRef(newKey());
  const chosen = plant === undefined ? (myPlants[0] ?? null) : plant;
  // Today's snap can go along only when that plant was snapped today.
  const hasSnap = useMemo(() => !!chosen && (garden.data ?? []).some((x) => x.plantId === chosen && x.status === 'done_today'), [garden.data, chosen]);
  const chars = [...text.trim()].length;
  const ready = chars >= b.limits.minChars && chars <= b.limits.maxChars && !ask.isPending;
  const reset = () => { setText(''); setDup(null); setPlant(undefined); setSnap(true); draft.current = newKey(); };
  const close = () => { setDup(null); onClose(); };
  const send = (force: boolean) => {
    if (!ready) return;
    ask.mutate({ text, plantId: chosen, withSnap: hasSnap && snap, force, key: force ? `${draft.current}:f` : draft.current }, {
      onSuccess: (q) => {
        tapFeedback('light', lite);
        useToast.getState().show(q.masked ? t('af.askedMasked') : t('af.asked'), 'done');
        reset();
        onClose();
      },
      onError: (e) => {
        const f = failureOf(e);
        const id = f.code?.startsWith('ask_duplicate:') ? f.code.slice('ask_duplicate:'.length) : null;
        const hit = id ? b.answered.find((a) => a.id === id) ?? null : null;
        if (hit) { setDup(hit); return; }
        useToast.getState().show(f.message, 'problem');
      },
    });
  };
  return (
    <Sheet visible={open} onClose={close} title={t('af.sheetTitle')}>
      {myPlants.length ? (
        <>
          <Txt variant="smallStrong">{t('af.plantLabel')}</Txt>
          <ChoiceGroup>
            {myPlants.map((p) => <ChoiceRow key={p} label={getPlant(p).name[locale]} selected={chosen === p} onPress={() => { setPlant(p); setDup(null); }} />)}
            <ChoiceRow label={t('af.other')} selected={chosen === null} onPress={() => { setPlant(null); setDup(null); }} />
          </ChoiceGroup>
        </>
      ) : null}
      {hasSnap ? <ChoiceRow role="checkbox" label={t('af.snap')} sub={t('af.snapSub')} selected={snap} onPress={() => setSnap((s) => !s)} /> : null}
      <NoteField value={text} onChangeText={(v) => { setText(v); if (dup) setDup(null); }} placeholder={t('af.placeholder')} max={b.limits.maxChars} testID="ask-text" />
      {dup ? (
        <View style={styles.dup} testID="ask-dup">
          <Txt variant="smallStrong" tone="accentText">{t('af.dupTitle')}</Txt>
          <Txt variant="bodyStrong">{dup.question}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{dup.answer.text}</Txt>
          <View style={styles.dupActions}>
            <View style={styles.flex}><Button label={t('af.dupSee')} full onPress={() => { reset(); onSee(dup.id); }} /></View>
            <View style={styles.flex}><Button label={t('af.dupAnyway')} variant="secondary" full loading={ask.isPending} onPress={() => send(true)} /></View>
          </View>
        </View>
      ) : (
        <>
          <Txt variant="small" tone="textMuted">{t('af.note', { n: b.limits.answerWithinDays })}</Txt>
          <View testID="ask-send"><Button label={t('af.send')} icon="send-outline" size="lg" full disabled={!ready} loading={ask.isPending} onPress={() => send(false)} /></View>
        </>
      )}
    </Sheet>
  );
}

function EditSheet({ q, min, max, onClose }: { q: AskQuestion | null; min: number; max: number; onClose: () => void }) {
  const t = useT();
  const edit = useEditAsk();
  const [text, setText] = useState('');
  const [for_, setFor] = useState<string | null>(null);
  if (q && for_ !== q.id) { setFor(q.id); setText(q.text); }
  const chars = [...text.trim()].length;
  const ready = !!q && chars >= min && chars <= max && text.trim() !== q.text && !edit.isPending;
  return (
    <Sheet visible={!!q} onClose={() => { setFor(null); onClose(); }} title={t('af.editTitle')}>
      <NoteField value={text} onChangeText={setText} placeholder={t('af.placeholder')} max={max} testID="ask-edit-text" />
      <View testID="ask-edit-save">
      <Button
        label={t('af.save')}
        full
        disabled={!ready}
        loading={edit.isPending}
        onPress={() => {
          if (!q || !ready) return;
          edit.mutate({ id: q.id, text }, {
            onSuccess: () => { useToast.getState().show(t('af.saved'), 'done'); setFor(null); onClose(); },
            onError: (e) => { useToast.getState().show(failureOf(e).message, 'problem'); setFor(null); onClose(); },
          });
        }}
      />
      </View>
    </Sheet>
  );
}

function WithdrawSheet({ q, onClose }: { q: AskQuestion | null; onClose: () => void }) {
  const t = useT();
  const withdraw = useWithdrawAsk();
  return (
    <Sheet visible={!!q} onClose={onClose} title={t('af.withdrawTitle')}>
      <Txt tone="textMuted">{t('af.withdrawBody')}</Txt>
      <View style={styles.dupActions}>
        <View style={styles.flex}><Button label={t('af.keep')} variant="secondary" full onPress={onClose} /></View>
        <View style={styles.flex} testID="ask-withdraw-yes">
          <Button
            label={t('af.withdrawYes')}
            variant="danger"
            full
            loading={withdraw.isPending}
            onPress={() => {
              if (!q) return;
              withdraw.mutate({ id: q.id }, {
                onSuccess: () => { useToast.getState().show(t('af.withdrawn'), 'done'); onClose(); },
                onError: (e) => { useToast.getState().show(failureOf(e).message, 'problem'); onClose(); },
              });
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  card: { gap: space.sm, paddingVertical: space.md + 2, paddingHorizontal: space.md + 2, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  list: { gap: space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginTop: 2 },
  textAction: { minHeight: 32, justifyContent: 'center' },
  thread: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginTop: space.xs, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  answer: { marginTop: 4 },
  dup: { gap: 6, padding: space.md, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.accentSoft },
  dupActions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
});
