import { useMemo, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { space, sponsorPageUrl, type MessageKey, type SponsorKind, type SponsorPlacement, type SponsorSlot } from '@nel/shared';
import { failureOf, useHideSponsor, useSponsor } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { Button, GroupRow, ListGroup, Note, Pill, Sheet, Txt, type IconName, type PromoSlide } from '../../ui';

const KIND_ICON: Record<SponsorKind, IconName> = { fertiliser: 'leaf-outline', seeds: 'seedling-outline', soil: 'compost' };

/**
 * A sponsor banner for one place in the app (founder, 29 Dec 2026): the slide to show (always marked "Sponsored"
 * with the brand's name) and the sheet it opens, with the brand's checked paperwork and a way to hide the brand.
 * Nothing shows while loading, on an error, offline without a saved pick, or when no brand fits this person.
 */
export function useSponsorBanner(slot: SponsorSlot): { slide: PromoSlide | null; sheet: ReactNode } {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const q = useSponsor(slot);
  const [open, setOpen] = useState<SponsorPlacement | null>(null);
  const p = q.data ?? null;
  const slide = useMemo<PromoSlide | null>(() => {
    if (!p) return null;
    const b = p.banner;
    return {
      key: `sponsor-${b.id}`,
      tone: 'green',
      label: t('sponsor.kicker', { brand: p.sponsor.brand }),
      title: b.title[locale] || b.title.en,
      body: b.body[locale] || b.body.en,
      cta: b.cta[locale] || b.cta.en,
      icon: KIND_ICON[p.sponsor.kind],
      onPress: () => setOpen(p),
    };
  }, [p, locale, t]);
  return { slide, sheet: <SponsorSheet placement={open} onClose={() => setOpen(null)} /> };
}

function SponsorSheet({ placement, onClose }: { placement: SponsorPlacement | null; onClose: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const hide = useHideSponsor();
  const s = placement?.sponsor;
  const url = s ? sponsorPageUrl(s) : null;
  const toast = useToast.getState().show;
  const openPage = async () => {
    if (!url) return;
    try { await Linking.openURL(url); } catch { toast(t('sponsor.openFailed')); }
  };
  const hideBrand = () => {
    if (!s || hide.isPending) return;
    hide.mutate(s.id, {
      onSuccess: () => { toast(t('sponsor.hidden', { brand: s.brand })); onClose(); },
      onError: (e) => toast(failureOf(e).message),
    });
  };
  return (
    <Sheet visible={!!placement} onClose={onClose} title={s?.brand ?? ''}>
      {s && s.certificate && s.checkedOn ? (
        <View style={styles.body} testID="sponsor-sheet">
          <View style={styles.tag}><Pill label={t('sponsor.label')} /></View>
          <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header">{t('sponsor.verified')}</Txt>
          <ListGroup label={t('sponsor.verified')}>
            <GroupRow icon="verified-outline" label={t(`sponsor.cert.${s.certificate.kind}` as MessageKey)} sub={s.certificate.number} />
            <GroupRow icon="shield-checkmark" label={t('sponsor.safe')} sub={t('sponsor.safeSub')} />
            <GroupRow icon="checkmark" label={t('sponsor.checked')} sub={shortDay(s.checkedOn, locale)} />
          </ListGroup>
          {url ? <Button label={t('sponsor.open')} icon="open-outside" full onPress={openPage} /> : <Note icon="info-outline">{t('sponsor.soon')}</Note>}
          <Txt variant="small" tone="textMuted">{t('sponsor.why')}</Txt>
          <Button label={t('sponsor.hide')} variant="ghost" full loading={hide.isPending} onPress={hideBrand} />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  tag: { flexDirection: 'row' },
});
