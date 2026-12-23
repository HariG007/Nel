import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { space, typicalDays, type CatalogEntry, type MessageKey } from '@nel/shared';
import { failureOf, useUnlockWithCredits } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { ART_ASPECT, plantArt } from '../../lib/photos';
import { Button, FlowSection, LockedStage, ProgressBar, Sheet, Txt } from '../../ui';
import { tierNames, unlockPath, unlockProgress } from './text';

/**
 * A locked plant (PRD 4.3, 22.8.2). It opens on the plant behind its locked wooden gate (LockedStage). The free path and the grower's progress come first; then an early unlock with
 * credits (it opens the whole tier for good, after a confirm step, PRD 10.2); then a secondary "Unlock with Sprout+".
 */
export function LockedPlantSheet({ entry, credits, onClose, onPlus }: {
  entry: CatalogEntry | null; credits: number; onClose: () => void; onPlus: () => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const unlock = useUnlockWithCredits();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per sheet opening: a retry after a dropped connection never spends twice.
  const key = useRef('');
  const plantId = entry?.plant.id;
  useEffect(() => {
    setConfirm(false);
    setError(null);
    key.current = `${plantId ?? ''}:${Date.now().toString(36)}`;
  }, [plantId]);

  const u = entry?.unlock;
  const visible = !!entry && !!u;
  const name = entry ? entry.plant.name[locale] : '';
  const names = u ? tierNames(u.tier, locale) : { a: '', b: '' };
  const short = u ? Math.max(0, u.credits - credits) : 0;
  const close = () => { if (!unlock.isPending) onClose(); };

  const spend = () => {
    if (!entry) return;
    setError(null);
    unlock.mutate({ plantId: entry.plant.id, key: key.current }, {
      onSuccess: () => { toast(t('unlock.done', names)); onClose(); },
      onError: (e) => {
        const f = failureOf(e);
        setError(f.code === 'not_enough_credits' ? t('unlock.errCredits') : f.code === 'already_open' ? t('unlock.errOpen') : f.message);
      },
    });
  };

  return (
    <Sheet visible={visible} onClose={close} title={confirm && u ? t('unlock.confirmTitle', { count: u.credits }) : name}>
      {entry && u ? (
        confirm ? (
          <View style={styles.body}>
            <Txt tone="textMuted">{t('unlock.confirmBody', { ...names, from: credits, to: credits - u.credits })}</Txt>
            {error ? <Txt variant="small" tone="danger" accessibilityLiveRegion="polite">{error}</Txt> : null}
            <Button label={t('unlock.confirmYes')} full loading={unlock.isPending} onPress={spend} />
            <Button label={t('unlock.confirmNo')} variant="ghost" full disabled={unlock.isPending} onPress={() => { setConfirm(false); setError(null); }} />
          </View>
        ) : (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <LockedStage art={plantArt(entry.plant.id)} artRatio={ART_ASPECT} label={t('start.locked', { plant: name })} testID="locked-stage" />
            <Txt tone="textMuted">{`${t(`plant.line.${entry.plant.id}` as MessageKey)} · ${t('home.next.days', { count: typicalDays(entry.plant) })}`}</Txt>

            <FlowSection title={t('unlock.free')}>
              <Txt variant="bodyStrong">{t('home.next.unlockAt', { path: unlockPath(t, u.tier) })}</Txt>
              <ProgressBar value={u.ratio} label={unlockProgress(t, u)} />
              <Txt variant="small" tone="textMuted">{unlockProgress(t, u)}</Txt>
              <Txt variant="small" tone="textMuted">{t('unlock.freeBody')}</Txt>
            </FlowSection>

            <FlowSection title={t('unlock.early')}>
              <Button
                label={t('unlock.creditsBtn', { count: u.credits })}
                variant="secondary"
                icon="lock-open-outline"
                full
                disabled={short > 0}
                onPress={() => setConfirm(true)}
              />
              <Txt variant="small" tone="textMuted">
                {short > 0 ? t('unlock.creditsShort', { have: credits, count: short }) : t('unlock.creditsHave', { count: credits, ...names })}
              </Txt>
            </FlowSection>

            <Button label={t('plus.unlock')} variant="ghost" icon="sparkles-outline" full onPress={onPlus} />
            <Txt variant="caption" tone="textMuted" align="center">{t('unlock.plusNote')}</Txt>
          </ScrollView>
        )
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  body: { gap: space.md },
});
