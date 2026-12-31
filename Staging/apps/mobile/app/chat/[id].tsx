import { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  canAttachSnap, CHAT_MAX_CHARS, CHAT_MESSAGES_PER_DAY, chatDays, formatIstClock, getPlant, QUICK_QUESTIONS, space,
  type ChatMessage, type ChatThread, type MessageKey, type QuickQuestion,
} from '@nel/shared';
import {
  failureOf, useAnswerChat, useBlock, useChat, useGarden, useMarkReplyHelped, useSendMessage, useSetChatMuted,
} from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { cityLabel } from '../../src/lib/place';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import { ReportSheet } from '../../src/features/profile/ReportSheet';
import { dayPair, dayText, messageWords } from '../../src/features/chat/chatText';
import {
  Button, ChatBubble, ChatComposer, ChatContext, ChatDay, ChatTitle, EmptyState, ErrorState, LoadingState, NavRows, Note, RoundButton, Screen, Sheet, Txt,
} from '../../src/ui';

type Dialog = null | 'menu' | 'block' | 'report';

/** "Mustard · Day 5 · Bengaluru": their plant and day, and their city (never finer). */
function titleLine(th: ChatThread, locale: ReturnType<typeof usePrefs.getState>['locale'], t: ReturnType<typeof useT>): string {
  const c = th.chat;
  const plant = getPlant(c.plantId).name[locale].replace(/ microgreens$/i, '');
  return [plant, c.theirDay === null ? null : t('chat.dayOnly', { n: c.theirDay }), c.peer.city ? cityLabel(c.peer.city) : null].filter(Boolean).join(' · ');
}

/**
 * S60 Chat (PRD 7.13): a full screen, because the keyboard needs the room. The plant and both Day N counters stay
 * pinned at the top; compact bubbles; quick-reply chips above the field (a tap sends the question); today's snap
 * can be attached (the stored check-in photo, no new upload). A request shows Accept and Decline; a request I sent
 * waits; a chat quiet for 7 days closes. Mute, block and report sit in the header menu.
 */
export default function ChatScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const { id } = useLocalSearchParams<{ id: string }>();
  const chat = useChat(id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const th = chat.data;
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/inbox', params: { tab: 'messages' } }));

  return (
    <>
      <Stack.Screen
        options={{
          title: th?.chat.peer.nickname ?? t('chat.title'),
          // Light bubbles (founder, 31 Dec 2026): who, their plant and day, and their city in the bar itself.
          headerTitle: th ? () => <ChatTitle name={th.chat.peer.nickname} sub={titleLine(th, locale, t)} /> : undefined,
          headerRight: th ? () => <RoundButton icon="more" label={t('chat.menu')} onPress={() => setDialog('menu')} testID="chat-menu" /> : undefined,
        }}
      />
      {th ? (
        <Thread th={th} dialog={dialog} setDialog={setDialog} onLeave={back} />
      ) : (
        <Screen withTabBar={false} underHeader>
          {chat.isPending ? (
            <LoadingState rows={3} />
          ) : failureOf(chat.error).kind === 'not_found' ? (
            <EmptyState title={failureOf(chat.error).message} body={t('chat.goneBody')} action={{ label: t('sprouts.back'), onPress: back }} />
          ) : (
            <ErrorState failure={failureOf(chat.error)} onRetry={() => chat.refetch()} />
          )}
        </Screen>
      )}
    </>
  );
}

function Thread({ th, dialog, setDialog, onLeave }: { th: ChatThread; dialog: Dialog; setDialog: (d: Dialog) => void; onLeave: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const garden = useGarden();
  const send = useSendMessage();
  const answer = useAnswerChat();
  const helped = useMarkReplyHelped();
  const mute = useSetChatMuted();
  const block = useBlock();
  const [text, setText] = useState('');
  const [snap, setSnap] = useState(false);
  const attempt = useRef(0);
  const c = th.chat;
  const name = c.peer.nickname;
  const plant = getPlant(c.plantId).name[locale];
  const days = dayPair(c, t);
  const mine = (garden.data ?? []).find((g) => g.plantId === c.plantId && g.status !== 'harvested' && g.status !== 'failed');
  const snapOk = !!mine && canAttachSnap(mine.lastSnapOn, new Date());
  const capped = th.sentToday >= CHAT_MESSAGES_PER_DAY;
  const fail = (e: unknown) => toast(failureOf(e).message, 'problem');

  const post = (body: { text: string; chip: QuickQuestion | null }) => {
    if (send.isPending) return;
    attempt.current += 1;
    tapFeedback('light', lite);
    send.mutate({ chatId: c.id, input: { ...body, attachSnap: snap && snapOk }, key: `${c.id}:${th.messages.length}:${attempt.current}` }, {
      onSuccess: () => { setText(''); setSnap(false); },
      onError: fail,
    });
  };
  const respond = (accept: boolean) => answer.mutate({ chatId: c.id, accept }, {
    onSuccess: () => toast(accept ? t('chat.accepted') : t('chat.declinedToast', { name }), 'done'),
    onError: fail,
  });
  const markHelped = (m: ChatMessage) => helped.mutate({ chatId: c.id, messageId: m.id }, {
    onSuccess: () => { selectFeedback(lite); toast(t('chat.helpedToast', { name })); },
    onError: fail,
  });
  const setMuted = (on: boolean) => mute.mutate({ chatId: c.id, muted: on }, {
    onSuccess: () => { setDialog(null); toast(on ? t('chat.mutedToast') : t('chat.unmutedToast'), 'done'); },
    onError: fail,
  });
  const doBlock = () => block.mutate({ id: c.peer.id, on: true }, {
    onSuccess: () => { setDialog(null); toast(t('grower.blockedToast', { name })); onLeave(); },
    onError: fail,
  });

  const runs = useMemo(() => chatDays(th.messages), [th.messages]);
  const canHelp = c.status === 'open' || c.status === 'closed';
  const messages = (
    <View style={styles.thread}>
      <ChatContext mine={days.mine} theirs={days.theirs} tag={c.tag ? t(`chat.tag.${c.tag}` as MessageKey) : undefined} />
      <Txt variant="caption" tone="textFaint" align="center" style={styles.safety}>{t('chat.safety')}</Txt>
      {runs.map((r) => (
        <View key={r.day} style={styles.run}>
          <ChatDay label={dayText(r.day, locale, t)} />
          {r.messages.map((m) => {
            const w = messageWords(m, t);
            return (
              <ChatBubble
                key={m.id}
                mine={m.mine}
                text={w.text}
                chip={w.chip}
                snap={m.snap ? { source: m.snap.url ? { uri: m.snap.url } : plantPhoto(c.plantId), label: t('chat.dayOnly', { n: m.snap.day }) } : null}
                time={formatIstClock(new Date(m.at))}
                masked={m.masked ? t('chat.masked') : undefined}
                helped={!m.mine && canHelp ? { done: m.helped, label: t('chat.helped'), doneLabel: t('chat.helpedDone'), onPress: () => markHelped(m) } : null}
                testID={`msg-${m.id}`}
              />
            );
          })}
        </View>
      ))}
    </View>
  );

  const note = c.status === 'request_in' ? (
    <View style={styles.request}>
      <Txt variant="small" tone="textMuted">{t('chat.requestIn', { name, plant })}</Txt>
      <View style={styles.pair}>
        <View style={styles.flex}><Button label={t('chat.decline')} variant="secondary" full disabled={answer.isPending} onPress={() => respond(false)} /></View>
        <View style={styles.flex}><Button label={t('chat.accept')} full loading={answer.isPending && answer.variables?.accept === true} onPress={() => respond(true)} /></View>
      </View>
    </View>
  ) : c.status === 'request_out' ? (
    <Note icon="time-outline">{t('chat.waiting', { name })}</Note>
  ) : c.status === 'closed' ? (
    <Note icon="lock-closed-outline">{t('chat.closedNote')}</Note>
  ) : c.status === 'declined' ? (
    <Note icon="lock-closed-outline">{t('chat.declinedNote')}</Note>
  ) : capped ? (
    <Note icon="time-outline">{t('chat.capNote')}</Note>
  ) : undefined;

  const screen = (
    <Screen
      withTabBar={false}
      underHeader
      stickToEnd
      footerSolid
      after={messages}
      footer={
        <ChatComposer
          value={text}
          onChange={setText}
          placeholder={t('chat.placeholder')}
          max={CHAT_MAX_CHARS}
          chips={text ? undefined : QUICK_QUESTIONS.map((k) => ({ key: k, label: t(`chat.q.${k}` as MessageKey) }))}
          onChip={(k) => post({ text: '', chip: k as QuickQuestion })}
          attach={snapOk ? { on: snap, label: t('chat.attach'), onToggle: () => { selectFeedback(lite); setSnap(!snap); } } : null}
          send={{ label: t('chat.send'), onPress: () => post({ text: text.trim(), chip: null }), busy: send.isPending }}
          note={note}
        />
      }
    >
      {null}
    </Screen>
  );

  return (
    <>
      {Platform.OS === 'ios' ? <KeyboardAvoidingView style={styles.flex} behavior="padding">{screen}</KeyboardAvoidingView> : screen}

      <Sheet visible={dialog === 'menu'} onClose={() => setDialog(null)} title={name}>
        <NavRows
          items={[
            { icon: 'person-outline', label: t('chat.viewProfile'), onPress: () => { setDialog(null); router.push({ pathname: '/grower/[id]', params: { id: c.peer.id } }); } },
            { icon: c.muted ? 'bell-outline' : 'notifications-off', label: c.muted ? t('chat.unmute') : t('chat.mute'), sub: c.muted ? t('chat.unmuteSub') : t('chat.muteSub'), onPress: () => setMuted(!c.muted) },
            { icon: 'shield-outline', label: t('grower.block'), sub: t('grower.blockSub'), onPress: () => setDialog('block'), tone: 'danger' },
            { icon: 'alert-circle-outline', label: t('grower.report'), sub: t('grower.reportSub'), onPress: () => setDialog('report'), tone: 'danger' },
          ]}
        />
      </Sheet>
      <Sheet visible={dialog === 'block'} onClose={() => setDialog(null)} title={t('grower.blockTitle', { name })}>
        <View style={styles.sheet}>
          <Txt tone="textMuted">{t('grower.blockBody')}</Txt>
          <Button label={t('grower.block')} variant="danger" full loading={block.isPending} onPress={doBlock} />
          <Button label={t('grower.keep')} variant="ghost" full onPress={() => setDialog(null)} />
        </View>
      </Sheet>
      <ReportSheet visible={dialog === 'report'} target={{ id: c.peer.id, name }} onClose={() => setDialog(null)} onBlock={doBlock} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  thread: { gap: space.xs },
  run: { gap: 6 },
  safety: { paddingHorizontal: space.lg, paddingBottom: space.xs },
  request: { gap: space.sm },
  pair: { flexDirection: 'row', gap: space.xs },
  sheet: { gap: space.md },
});
