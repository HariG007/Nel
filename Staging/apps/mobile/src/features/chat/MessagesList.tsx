import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { color as colors, getPlant, space, type ChatSummary, type MessageKey } from '@nel/shared';
import { failureOf, useChats } from '../../services';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { ChatRow, EmptyState, ErrorState, LoadingState, Txt } from '../../ui';
import { dayPair, previewOf, whenText } from './chatText';

/**
 * Messages, the Inbox's second tab (S49, PRD 7.13): requests first, then chats by the newest line. A row shows the
 * grower, the plant with both Day N counters, the last line and unread count. Chats quiet for 30 days are gone.
 */
export function MessagesList() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const chats = useChats();
  if (chats.isPending) return <LoadingState rows={3} />;
  if (chats.isError && !chats.data) return <ErrorState failure={failureOf(chats.error)} onRetry={() => chats.refetch()} />;
  const list = chats.data ?? [];
  if (!list.length) return <EmptyState title={t('chat.empty.title')} body={t('chat.empty.body')} />;
  const status = (c: ChatSummary) => (c.status === 'open' ? undefined : t(`chat.status.${c.status}` as MessageKey));
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        {list.map((c, i) => {
          const d = dayPair(c, t);
          return (
            <View key={c.id}>
              {i > 0 ? <View style={styles.rule} /> : null}
              <ChatRow
                name={c.peer.nickname}
                sub={`${getPlant(c.plantId).name[locale]} · ${d.mine} · ${d.theirs}`}
                preview={previewOf(c, t)}
                time={whenText(c.lastAt, locale)}
                unread={c.unread}
                status={status(c)}
                muted={c.muted}
                mutedLabel={t('chat.muted')}
                onPress={() => { selectFeedback(lite); router.push({ pathname: '/chat/[id]', params: { id: c.id } }); }}
                testID={`chat-${c.id}`}
              />
            </View>
          );
        })}
      </View>
      <Txt variant="small" tone="textMuted" align="center">{t('chat.listNote')}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 70 },
});
