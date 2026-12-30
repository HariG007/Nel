import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  canAttachSnap, CHAT_MAX_CHARS, color as colors, getPlant, QUICK_QUESTIONS, radius, space, STRUGGLE_TAGS,
  type ChatCandidate, type MessageKey, type PlantId, type QuickQuestion, type StruggleTag,
} from '@nel/shared';
import { failureOf, useChatCandidates, useStartChat } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { Avatar, Button, Chip, LoadingState, NoteField, Sheet, SheetFooter, SheetScrollView, SwitchRow, Txt } from '../../ui';
import { candidateLine } from './chatText';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';

const GROUP: SmoothSpec = { radius: radius.md, fill: colors.surface };

export interface AskGrow { id: string; plantId: PlantId; day: number; lastSnapOn: string | null }

/**
 * Ask a grower (PRD 7.13). Without a grower picked, it first lists up to 5 growers of the same plant near your day
 * (nickname, Day N, city and band only). Then a struggle tag, a quick question or a short line (200 characters), and
 * today's snap if there is one. It goes as a request; the chat opens once they accept.
 */
export function AskGrowerSheet({ grow, visible, onClose, preset, tag: presetTag }: {
  grow: AskGrow; visible: boolean; onClose: () => void; preset?: ChatCandidate | null; tag?: StruggleTag | null;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const cands = useChatCandidates(visible && !preset ? grow.id : undefined);
  const start = useStartChat();
  const [who, setWho] = useState<ChatCandidate | null>(preset ?? null);
  const [tag, setTag] = useState<StruggleTag | null>(presetTag ?? null);
  const [chip, setChip] = useState<QuickQuestion | null>(null);
  const [text, setText] = useState('');
  const [snap, setSnap] = useState(false);
  const attempt = useRef(0);
  const plant = getPlant(grow.plantId).name[locale];
  const snapOk = canAttachSnap(grow.lastSnapOn, new Date());

  useEffect(() => {
    if (!visible) return;
    setWho(preset ?? null); setTag(presetTag ?? null); setChip(null); setText(''); setSnap(false);
  }, [visible, preset, presetTag]);

  const pick = (c: ChatCandidate) => {
    selectFeedback(lite);
    if (c.chatId) { onClose(); router.push({ pathname: '/chat/[id]', params: { id: c.chatId } }); return; }
    setWho(c);
  };
  const send = () => {
    if (!who || (!chip && !text.trim())) return;
    attempt.current += 1;
    start.mutate({ input: { growId: grow.id, growerId: who.id, tag, chip, text: text.trim(), attachSnap: snap && snapOk }, key: `${grow.id}:${who.id}:${attempt.current}` }, {
      onSuccess: (chat) => {
        useToast.getState().show(t('chat.askSent', { name: who.nickname }), 'done');
        onClose();
        router.push({ pathname: '/chat/[id]', params: { id: chat.id } });
      },
      onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
    });
  };

  const list = cands.data?.filter((c) => c.check.ok || c.chatId) ?? [];
  return (
    <Sheet visible={visible} onClose={onClose} title={who ? t('chat.askName', { name: who.nickname }) : t('chat.ask')} scroll={false}>
      {!who ? (
        <View style={styles.body}>
          <Txt variant="small" tone="textMuted">{t('chat.askBody', { plant, n: grow.day })}</Txt>
          {cands.isPending ? (
            <LoadingState rows={2} />
          ) : cands.isError ? (
            <Txt tone="textMuted">{failureOf(cands.error).message}</Txt>
          ) : !list.length ? (
            <Txt tone="textMuted">{t('chat.askNone', { plant })}</Txt>
          ) : (
            <View style={styles.group}>
              <SmoothFill {...GROUP} />
              {list.map((c, i) => <CandidateRow key={c.id} c={c} first={i === 0} onPress={() => pick(c)} />)}
            </View>
          )}
        </View>
      ) : (
        <>
          <SheetScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.block}>
              <Txt variant="smallStrong">{t('chat.askWhat')}</Txt>
              <View style={styles.wrap}>
                {STRUGGLE_TAGS.map((k) => (
                  <Chip key={k} label={t(`chat.tag.${k}` as MessageKey)} selected={tag === k} onPress={() => { selectFeedback(lite); setTag(tag === k ? null : k); }} />
                ))}
              </View>
            </View>
            <View style={styles.block}>
              <Txt variant="smallStrong">{t('chat.askQuestion')}</Txt>
              <View style={styles.wrap}>
                {QUICK_QUESTIONS.map((k) => (
                  <Chip key={k} label={t(`chat.q.${k}` as MessageKey)} selected={chip === k} onPress={() => { selectFeedback(lite); setChip(chip === k ? null : k); }} />
                ))}
              </View>
              <NoteField value={text} onChangeText={setText} placeholder={chip ? t('chat.addMore') : t('chat.placeholder')} max={CHAT_MAX_CHARS} testID="ask-text" />
            </View>
            {snapOk ? <SwitchRow label={t('chat.attach')} value={snap} onChange={setSnap} /> : null}
            <Txt variant="small" tone="textMuted">{t('chat.askPrivacy', { n: grow.day })}</Txt>
          </SheetScrollView>
          <SheetFooter style={styles.footer}>
            <Button label={t('chat.askSend')} icon="send-outline" full disabled={!chip && !text.trim()} loading={start.isPending} onPress={send} />
          </SheetFooter>
        </>
      )}
    </Sheet>
  );
}

export function CandidateRow({ c, first, onPress }: { c: ChatCandidate; first: boolean; onPress: () => void }) {
  const t = useT();
  const line = candidateLine(c, t);
  const label = c.chatId ? t('chat.askOpen') : t('chat.askBtn');
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${c.nickname}. ${line}`} style={({ pressed }) => [styles.row, !first && styles.rule, pressed && styles.pressed]}>
      <Avatar name={c.nickname} size={40} />
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={1}>{c.nickname}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{line}</Txt>
      </View>
      <View style={[styles.cta, c.chatId ? styles.ctaQuiet : styles.ctaOn]}>
        <Txt variant="smallStrong" tone={c.chatId ? 'text' : 'textOnPrimary'} numberOfLines={1}>{label}</Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { gap: space.md },
  block: { gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  scroll: { flexGrow: 0, flexShrink: 1 },
  footer: { paddingTop: space.sm },
  group: { ...smoothBox(GROUP), overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.sm },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceMuted },
  cta: { minHeight: 34, paddingHorizontal: 14, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  ctaOn: { backgroundColor: colors.primary },
  ctaQuiet: { borderWidth: 1, borderColor: colors.border },
});
