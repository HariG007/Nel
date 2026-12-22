import { router, Stack } from 'expo-router';
import { LEGAL_DOCS, type LegalDoc, type MessageKey } from '@nel/shared';
import { useT } from '../../src/lib/i18n';
import { GroupRow, ListGroup, Screen, Section, Txt } from '../../src/ui';
import { DOC_ICON } from '../../src/features/legal/docs';

/**
 * S53 Legal (PRD 20.5; Part 29): every policy as a short plain summary, the Grievance Officer and how fast they
 * answer (IT Rules 2021: acknowledged within 24 hours, resolved within 15 days), and the web page for deleting an
 * account without the app (Google Play). Full texts are published before launch, after legal review.
 */
export default function LegalScreen() {
  const t = useT();
  return (
    <>
      <Stack.Screen options={{ title: t('lg.title') }} />
      <Screen withTabBar={false} underHeader>
        <Txt tone="textMuted">{t('lg.lead')}</Txt>
        <ListGroup>
          {LEGAL_DOCS.map((d) => (
            <GroupRow key={d} icon={DOC_ICON[d]} label={t(`lg.${d}` as MessageKey)} sub={t(`lg.${d}.sub` as MessageKey)} onPress={() => router.push(`/legal/${d}`)} />
          ))}
        </ListGroup>
        <Section title={t('lg.grievance')}>
          <ListGroup>
            <GroupRow icon="mail-outline" label={t('lg.grievanceName')} sub={t('lg.grievanceBody')} />
            <GroupRow icon="delete-outline" label={t('lg.deleteWeb')} sub={t('lg.deleteWebSub')} />
          </ListGroup>
        </Section>
      </Screen>
    </>
  );
}
