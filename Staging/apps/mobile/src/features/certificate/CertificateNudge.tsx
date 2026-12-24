import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { space, type Certificate, type MessageKey } from '@nel/shared';
import { useCertificates } from '../../services';
import { useT } from '../../lib/i18n';
import { monthLabel } from '../../lib/dates';
import { successFeedback } from '../../lib/haptics';
import { usePrefs } from '../../state/prefs';
import { Button, MedalSeal, Sheet, Txt } from '../../ui';

/** A breath after the screen settles, so the sheet never lands on top of a moving screen. */
const DELAY_MS = 700;

/**
 * "You made the top 3!" (S47b): the first time you see a new certificate on Leaderboards or the Hall of Fame, a
 * sheet invites you to keep it. Once per certificate, wherever it is seen first, one sheet for all new ones; the
 * screen must be in front (not under the rank reveal or another screen). Get my certificate opens it.
 */
export function CertificateNudge({ enabled }: { enabled: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const seen = usePrefs((s) => s.certs);
  const markCert = usePrefs((s) => s.markCert);
  const certs = useCertificates();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState<Certificate | null>(null);
  const [open, setOpen] = useState(false);
  const done = useRef(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));

  const fresh = (certs.data ?? []).filter((c) => !seen[c.id]);
  // A stable key, so a re-render of the screen does not restart the wait.
  const freshKey = fresh.map((c) => c.id).join(',');
  const latest = useRef(fresh);
  latest.current = fresh;
  useEffect(() => {
    if (!enabled || !focused || done.current || !freshKey) return;
    const id = setTimeout(() => {
      const list = latest.current;
      const first = list[0];
      if (!first) return;
      done.current = true;
      // One sheet for all new ones (it names the newest); each is nudged once.
      for (const c of list) markCert(c.id, 'nudged');
      setShown(first);
      setOpen(true);
      successFeedback(lite);
    }, DELAY_MS);
    return () => clearTimeout(id);
  }, [enabled, focused, freshKey, markCert, lite]);

  if (!shown) return null;
  const place = t(`cert.place.${shown.rank}` as MessageKey);
  const go = () => {
    setOpen(false);
    router.push({ pathname: '/certificate/[id]', params: { id: shown.id } });
  };
  return (
    <Sheet visible={open} onClose={() => setOpen(false)} title={t('cert.nudge.title')}>
      <View style={styles.body}>
        <View style={styles.medal}>
          <MedalSeal rank={shown.rank} size={104} ordinal={t(`cert.ord.${shown.rank}` as MessageKey)} label={t('cert.medalA11y', { metal: t(`cert.metal.${shown.rank}` as MessageKey), place })} />
        </View>
        <Txt align="center" tone="textMuted">
          {t(`cert.nudge.${shown.who}` as MessageKey, { place: t(`cert.placeIn.${shown.rank}` as MessageKey), month: monthLabel(shown.month, locale) })}
        </Txt>
        <Button full size="lg" label={t('cert.nudge.go')} icon="download-outline" onPress={go} />
        <Button full variant="ghost" label={t('cert.nudge.later')} onPress={() => setOpen(false)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  medal: { alignItems: 'center', paddingTop: space.xs },
});
