import { StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { color as colors, LEGAL_DOCS, space, type LegalDoc, type MessageKey } from '@nel/shared';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { EmptyState, Icon, Note, Screen, Txt } from '../../src/ui';
import { DOC_ICON } from '../../src/features/legal/docs';

/** When these summaries were last changed. */
const UPDATED = '2026-12-17';

/** Open-source software Nel ships with, and its licences (names are not translated). */
const NOTICES: ReadonlyArray<{ name: string; licence: string }> = [
  { name: 'Expo, React Native and React', licence: 'MIT' },
  { name: 'Expo Router, TanStack Query and Zustand', licence: 'MIT' },
  { name: 'Material Symbols Rounded (icons)', licence: 'Apache 2.0' },
  { name: 'Noto Emoji (three feedback emoji)', licence: 'SIL Open Font License 1.1' },
  { name: 'Plus Jakarta Sans, Noto Sans Tamil and Noto Sans Kannada (fonts)', licence: 'SIL Open Font License 1.1' },
  { name: 'Patterns from gluestack-ui, React Native Reusables and Untitled UI React', licence: 'MIT' },
];

/** One legal page: what it is, a dated draft summary in plain points (four; Terms has a fifth, the Amazon Associates statement), and that the full text follows. */
export default function LegalDocScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const d = (LEGAL_DOCS as readonly string[]).includes(doc ?? '') ? (doc as LegalDoc) : null;
  if (!d) {
    return (
      <>
        <Stack.Screen options={{ title: t('lg.title') }} />
        <Screen withTabBar={false} underHeader><EmptyState title={t('state.error.title')} body={t('lg.lead')} /></Screen>
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: t('lg.title') }} />
      <Screen withTabBar={false} underHeader>
        <View style={styles.head}>
          <View style={styles.icon}><Icon name={DOC_ICON[d]} size={22} tone="accentText" /></View>
          <View style={styles.flex}>
            <Txt variant="h3" accessibilityRole="header">{t(`lg.${d}` as MessageKey)}</Txt>
            <Txt variant="small" tone="textMuted">{t('lg.draft', { date: shortDay(UPDATED, locale) })}</Txt>
          </View>
        </View>
        <View style={styles.card}>
          {d === 'notices' ? (
            <>
              <Txt tone="textMuted" style={styles.lead}>{t('lg.notices.lead')}</Txt>
              {NOTICES.map((n, i) => (
                <View key={n.name} style={[styles.point, i > 0 && styles.rule]}>
                  <Txt style={styles.flex}>{n.name}</Txt>
                  <Txt variant="smallStrong" tone="textMuted">{n.licence}</Txt>
                </View>
              ))}
            </>
          ) : (
            (d === 'terms' ? [1, 2, 3, 4, 5] as const : [1, 2, 3, 4] as const).map((n, i) => (
              <View key={n} style={[styles.point, i > 0 && styles.rule]}>
                <View style={styles.dot} />
                <Txt style={styles.flex}>{t(`lg.${d}.${n}` as MessageKey)}</Txt>
              </View>
            ))
          )}
        </View>
        <Note icon="info-outline">{t('lg.lead')}</Note>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', paddingHorizontal: 14, paddingVertical: 4 },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  lead: { paddingTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9, backgroundColor: colors.accent },
});
