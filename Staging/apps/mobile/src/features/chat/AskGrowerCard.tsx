import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { color as colors, getPlant, radius, type ChatCandidate } from '@nel/shared';
import { useChatCandidates } from '../../services';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { FlowSection, Txt } from '../../ui';
import { AskGrowerSheet, CandidateRow, type AskGrow } from './AskGrowerSheet';

/**
 * "Ask a grower" on the plant hub (PRD 7.13): up to 5 growers of the same plant, nearest your day first, each with
 * nickname, Day N, city and band. Ask opens the request sheet; an existing chat opens straight away. Nothing shows
 * when no one can be asked (a watcher, nobody growing it nearby, or everyone already asked today).
 */
export function AskGrowerCard({ grow }: { grow: AskGrow }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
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
  return (
    <FlowSection title={t('chat.ask')}>
      <Txt variant="small" tone="textMuted">{t('chat.cardBody', { plant: getPlant(grow.plantId).name[locale] })}</Txt>
      <View style={styles.group}>
        {list.map((c, i) => <CandidateRow key={c.id} c={c} first={i === 0} onPress={() => open(c)} />)}
      </View>
      <AskGrowerSheet grow={grow} visible={!!who} preset={who} onClose={() => setWho(null)} />
    </FlowSection>
  );
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden' },
});
