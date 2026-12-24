import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { isCertificateNumber, space, type Certificate, type Locale, type MessageKey } from '@nel/shared';
import { failureOf, useCertificate } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { monthLabel } from '../../src/lib/dates';
import { selectFeedback } from '../../src/lib/haptics';
import { buildCertificate, certificateCopy, certificateFonts, scriptOf } from '../../src/lib/certificate';
import { canPrint, canShareFiles } from '../../src/lib/certFiles';
import { usePrefs } from '../../src/state/prefs';
import { useCertificateFile } from '../../src/features/certificate/useCertificateFile';
import { MEDAL_TONE } from '../../src/features/certificate/CertificateList';
import { Button, CertificateView, EmptyState, ErrorState, GroupRow, ListGroup, LoadingState, Note, Screen, Segmented } from '../../src/ui';

/**
 * S47b Certificate (PRD 10.3, 10.4; founder's pick C9 with the logo above the issue date, 24 Dec 2026): your Hall of
 * Fame certificate exactly as it prints, in English or your app language, with Save as PDF, Share and Print.
 * Only your own, only for a top-3 place; the number is checked before anything loads.
 */
export default function CertificateScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const valid = isCertificateNumber(id);
  const cert = useCertificate(valid ? id : undefined);
  const missing = !valid || (cert.isError && !cert.data && failureOf(cert.error).kind === 'not_found');
  return (
    <>
      <Stack.Screen options={{ title: t('cert.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={valid ? () => cert.refetch() : undefined} refreshing={cert.isRefetching}>
        {missing ? (
          <EmptyState title={t('cert.notFound')} body={t('cert.notFoundBody')} action={{ label: t('lb.hall'), onPress: () => router.replace('/hall-of-fame') }} />
        ) : cert.data ? (
          <Body c={cert.data} />
        ) : cert.isError ? (
          <ErrorState failure={failureOf(cert.error)} onRetry={() => cert.refetch()} />
        ) : (
          <LoadingState rows={3} />
        )}
      </Screen>
    </>
  );
}

function Body({ c }: { c: Certificate }) {
  const t = useT();
  const appLocale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const [lang, setLang] = useState<Locale>(appLocale);
  const script = scriptOf(lang);
  const fonts = useQuery({ queryKey: ['certFonts', script], queryFn: () => certificateFonts(script), staleTime: Infinity, gcTime: Infinity, retry: 0 });
  const ready = !fonts.isPending;
  const html = useMemo(() => (ready ? buildCertificate(c, lang, fonts.data ?? '') : null), [c, lang, ready, fonts.data]);
  const summary = useMemo(() => certificateCopy(c, lang).summary, [c, lang]);
  const file = useCertificateFile(c, lang, html, !!fonts.data);
  const other = (k: 'save' | 'share' | 'print') => file.busy !== null && file.busy !== k;
  const place = t(`cert.place.${c.rank}` as MessageKey);

  return (
    <View style={styles.stack}>
      <CertificateView html={html} label={summary} failedLabel={t('cert.previewFailed')} testID="certificate-preview" />
      {appLocale !== 'en' ? (
        <Segmented
          options={[{ key: 'en' as Locale, label: t('lh.lang.en') }, { key: appLocale, label: t(`lh.lang.${appLocale}` as MessageKey) }]}
          value={lang}
          onChange={(k) => { selectFeedback(lite); setLang(k); }}
        />
      ) : null}
      <Button full size="lg" label={t('cert.save')} icon="download-outline" loading={file.busy === 'save'} disabled={!html || other('save')} onPress={file.save} />
      {canShareFiles || canPrint ? (
        <View style={styles.row}>
          {canShareFiles ? (
            <View style={styles.flex}>
              <Button full variant="secondary" label={t('cert.share')} icon="share-outline" loading={file.busy === 'share'} disabled={!html || other('share')} onPress={file.share} />
            </View>
          ) : null}
          {canPrint ? (
            <View style={styles.flex}>
              <Button full variant="secondary" label={t('cert.print')} icon="document-text-outline" loading={file.busy === 'print'} disabled={!html || other('print')} onPress={file.print} />
            </View>
          ) : null}
        </View>
      ) : (
        <Note icon="document-text-outline">{t('cert.webHint')}</Note>
      )}
      <ListGroup>
        <GroupRow
          icon="medal"
          iconTone={MEDAL_TONE[c.rank]}
          label={t('cert.row', { month: monthLabel(c.month, appLocale), place })}
          sub={t(`cert.group.${c.who}` as MessageKey)}
        />
        <GroupRow icon="verified-outline" label={t('cert.no', { n: c.id })} sub={t('cert.keep')} testID="certificate-number" />
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
});
