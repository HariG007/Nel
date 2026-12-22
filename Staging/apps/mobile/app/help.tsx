import { useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { FAQ, HELP_TOPICS, searchFaq, space, type HelpTopic, type MessageKey } from '@nel/shared';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { selectFeedback } from '../src/lib/haptics';
import { FaqCard, FaqItem, GroupRow, ListGroup, Screen, SearchField, Section, Txt } from '../src/ui';

const SUPPORT = 'support@nel.app';

/**
 * S52 Help (PRD 28a; Part 29): the questions people ask most, by topic, in the app's language, searched on the phone
 * as you type (every word must match; questions that match come first). Below them: report a problem (with an
 * optional screenshot), suggest a feature, email us, and the legal pages. Works offline: nothing here needs the server.
 */
export default function HelpScreen() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const entries = useMemo(
    () => FAQ.map((f) => ({ ...f, q: t(`help.q.${f.id}` as MessageKey), a: t(`help.a.${f.id}` as MessageKey) })),
    [t],
  );
  const found = useMemo(() => (query.trim() ? searchFaq(entries, query) : null), [entries, query]);
  const toggle = (id: string) => { selectFeedback(lite); setOpen((o) => (o === id ? null : id)); };
  const email = async () => {
    const url = `mailto:${SUPPORT}?subject=${encodeURIComponent('Nel help')}`;
    try {
      if (Platform.OS !== 'web' && (await Linking.canOpenURL(url))) { await Linking.openURL(url); return; }
    } catch { /* no mail app: say the address instead */ }
    useToast.getState().show(SUPPORT);
  };

  return (
    <>
      <Stack.Screen options={{ title: t('help.title') }} />
      <Screen withTabBar={false} underHeader>
        <SearchField value={query} onChangeText={(v) => { setQuery(v); setOpen(null); }} placeholder={t('help.search')} clearLabel={t('help.clear')} testID="help-search" />

        {found ? (
          found.length ? (
            <FaqCard>
              {found.map((f, i) => <FaqItem key={f.id} q={f.q} a={f.a} first={i === 0} open={open === f.id} onToggle={() => toggle(f.id)} testID={`faq-${f.id}`} />)}
            </FaqCard>
          ) : (
            <Txt tone="textMuted" align="center" style={styles.none} accessibilityLiveRegion="polite">{t('help.none', { q: query.trim() })}</Txt>
          )
        ) : (
          HELP_TOPICS.map((topic: HelpTopic) => {
            const list = entries.filter((f) => f.topic === topic);
            return (
              <Section key={topic} title={t(`help.topic.${topic}`)}>
                <FaqCard>
                  {list.map((f, i) => <FaqItem key={f.id} q={f.q} a={f.a} first={i === 0} open={open === f.id} onToggle={() => toggle(f.id)} testID={`faq-${f.id}`} />)}
                </FaqCard>
              </Section>
            );
          })
        )}

        <Section title={t('help.stuck')}>
          <ListGroup>
            <GroupRow icon="bug-outline" label={t('help.report')} sub={t('help.reportSub')} onPress={() => router.push('/feedback?kind=problem&from=help')} />
            <GroupRow icon="bulb-outline" label={t('help.idea')} onPress={() => router.push('/feedback?kind=idea&from=help')} />
            <GroupRow icon="mail-outline" label={t('help.email')} sub={t('help.emailSub')} onPress={email} />
          </ListGroup>
          <ListGroup>
            <GroupRow icon="document-text-outline" label={t('help.legal')} onPress={() => router.push('/legal')} />
          </ListGroup>
        </Section>
        <View style={styles.end} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  none: { paddingVertical: space.lg, paddingHorizontal: space.md },
  end: { height: space.md },
});
