import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { space, type ChatCandidate } from '@nel/shared';
import { useChatCandidates } from '../../services';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { Accordion } from '../../ui';
import { AskGrowerSheet, CandidateRow, type AskGrow } from './AskGrowerSheet';

/**
 * "Ask a grower" on the plant hub (PRD 7.13), as a section that folds away: closed, it names who can be asked in one
 * short line ("Farhan + 2 more grow this too"); open, up to 5 growers of the same plant, nearest your day first, each
 * with nickname, Day N, city and band. Ask opens the request sheet; an existing chat opens straight away. Nothing
 * shows when no one can be asked (a watcher, nobody growing it nearby, or everyone already asked today).
 */
export function AskGrowerCard({ grow }: { grow: AskGrow }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const cands = useChatCandidates(grow.id);
  const [who, setWho] = useState<ChatCandidate | null>(null);
  const list = (cands.data ?? []).filter((c) => c.check.ok || c.chatId);
  if (!list.length) return null;
  const open = (c: ChatCandidate) => {
    selectFeedback(lite);
    if (c.chatId) router.push({ pathname: '/chat/[id]', params: { id: c.chatId } });
    else setWho(c);
  };
  const lead = list[0]!.nickname;
  const summary = list.length === 1 ? t('chat.acc.one', { name: lead }) : t('chat.acc.many', { name: lead, n: list.length - 1 });
  return (
    <>
    <Accordion id="ask" icon="chat" title={t('chat.ask')} summary={summary} testID="acc-ask">
      <View style={styles.group}>
        {list.map((c, i) => <CandidateRow key={c.id} c={c} first={i === 0} onPress={() => open(c)} />)}
      </View>
    </Accordion>
    <AskGrowerSheet grow={grow} visible={!!who} preset={who} onClose={() => setWho(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  // The rows run to the card's edges, so a pressed row lights up the full width.
  group: { marginHorizontal: space.sm - space.md, marginVertical: -space.xs },
});
