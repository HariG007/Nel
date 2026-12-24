import { router } from 'expo-router';
import { type Certificate, type CertRank, type MessageKey, type Role, type SemanticColor } from '@nel/shared';
import { useCertificates } from '../../services';
import { useT } from '../../lib/i18n';
import { monthLabel } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { GroupRow, ListGroup, Pill, Section } from '../../ui';

export const MEDAL_TONE: Record<CertRank, SemanticColor> = { 1: 'gold', 2: 'silver', 3: 'bronze' };

/** Whether any certificate of yours has not been saved yet (the Hall of Fame button's dot). */
export function useUnsavedCertificates(): Certificate[] {
  const certs = useCertificates();
  const seen = usePrefs((s) => s.certs);
  return (certs.data ?? []).filter((c) => seen[c.id] !== 'saved');
}

/**
 * Your certificates on the Hall of Fame (S47b), for the board on show: one row per top-3 month with its medal
 * colour, New until it is saved. Nothing shows when you have none (or while they load).
 */
export function CertificateList({ who }: { who: Role }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const seen = usePrefs((s) => s.certs);
  const certs = useCertificates();
  const mine = (certs.data ?? []).filter((c) => c.who === who);
  if (!mine.length) return null;
  return (
    <Section title={t('cert.yours')}>
      <ListGroup label={t('cert.yours')}>
        {mine.map((c) => {
          const place = t(`cert.place.${c.rank}` as MessageKey);
          const month = monthLabel(c.month, locale);
          const fresh = seen[c.id] !== 'saved';
          return (
            <GroupRow
              key={c.id}
              icon="medal"
              iconTone={MEDAL_TONE[c.rank]}
              label={t('cert.row', { month, place })}
              sub={t('cert.title')}
              extra={fresh ? <Pill label={t('cert.new')} tone="accent" /> : undefined}
              accessibilityLabel={t('cert.rowA11y', { place, group: t(`cert.group.${c.who}` as MessageKey), month, state: fresh ? t('cert.stateNew') : t('cert.stateSaved') })}
              onPress={() => router.push({ pathname: '/certificate/[id]', params: { id: c.id } })}
              testID={`cert-row-${c.rank}`}
            />
          );
        })}
      </ListGroup>
    </Section>
  );
}
