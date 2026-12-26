import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { color as colors, getPlant, radius, space, tierPlants, typicalDays, type CatalogEntry, type MessageKey } from '@nel/shared';
import { failureOf, useUnlockWithCredits } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { plantArt, plantArtLocked, plantArtRatio } from '../../lib/photos';
import { Button, Icon, LockedStage, ProgressBar, Sheet, SheetScrollView, SmoothFill, Txt, smoothBox, type SmoothSpec } from '../../ui';
import { tierNames, unlockPath, unlockProgress } from './text';

/**
 * A locked plant (PRD 4.3, 22.8.2; made calmer 24 Dec 2026). It opens on the plant, softly blurred with its lock
 * (LockedStage), then two panels: the free path with the grower's progress, and an early unlock with credits (it
 * opens the whole tier for good, after a confirm step, PRD 10.2); then a quiet "Unlock with Sprout+". The confirm step
 * shows what the credits buy (the two plants) and the balance before and after, in one line each.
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
    <Sheet visible={visible} onClose={close} title={confirm && u ? t('unlock.confirmTitle', { count: u.credits }) : name} scroll={false}>
      {entry && u ? (
        confirm ? (
          // What the credits buy, at a glance: the two plants that open, and the balance before and after.
          <View style={styles.body}>
            <View style={styles.pair}>
              {tierPlants(u.tier).map((id) => (
                <View key={id} style={styles.pick}>
                  <View style={styles.pickTile}>
                    <SmoothFill {...TILE} />
                    <Image source={plantArt(id, 'thumb')} style={{ height: 78, width: Math.min(78 * plantArtRatio(id), 84) }} resizeMode="contain" accessibilityIgnoresInvertColors />
                  </View>
                  <Txt variant="smallStrong" align="center" numberOfLines={2}>{getPlant(id).name[locale]}</Txt>
                </View>
              ))}
            </View>
            <View style={styles.balance} accessible accessibilityLabel={t('unlock.confirmBody', { ...names, from: credits, to: credits - u.credits })} testID="unlock-balance">
              <SmoothFill {...PANEL} />
              <Icon name="wallet-outline" size={18} tone="textMuted" />
              <Txt variant="h3" fixed>{credits.toLocaleString('en-IN')}</Txt>
              <Icon name="arrow-forward" size={16} tone="textFaint" />
              <Txt variant="h3" tone="accentText" fixed>{(credits - u.credits).toLocaleString('en-IN')}</Txt>
              <Txt variant="small" tone="textMuted">{t('unlock.creditsUnit')}</Txt>
            </View>
            <Txt variant="small" tone="textMuted" align="center">{t('unlock.confirmNote')}</Txt>
            {error ? <Txt variant="small" tone="danger" align="center" accessibilityLiveRegion="polite">{error}</Txt> : null}
            <View style={styles.actions}>
              <Button label={t('unlock.confirmYes')} full loading={unlock.isPending} onPress={spend} />
              <Button label={t('unlock.confirmNo')} variant="ghost" full disabled={unlock.isPending} onPress={() => { setConfirm(false); setError(null); }} />
            </View>
          </View>
        ) : (
          <SheetScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <LockedStage art={plantArtLocked(entry.plant.id)} artRatio={plantArtRatio(entry.plant.id)} label={t('start.locked', { plant: name })} testID="locked-stage" />
            <Txt variant="small" tone="textMuted" align="center">{`${t(`plant.line.${entry.plant.id}` as MessageKey)} · ${t('home.next.days', { count: typicalDays(entry.plant) })}`}</Txt>

            {/* Two ways in, each one panel: free by growing (with how far along), or early with credits. */}
            <View style={styles.option} testID="unlock-free">
              <SmoothFill {...PANEL} />
              <View style={styles.optHead}>
                <View style={styles.disc}><Icon name="seedling-outline" size={16} tone="accentText" /></View>
                <View style={styles.flex}>
                  <Txt variant="smallStrong" tone="textMuted">{t('unlock.free')}</Txt>
                  <Txt variant="bodyStrong">{t('home.next.unlockAt', { path: unlockPath(t, u.tier) })}</Txt>
                </View>
              </View>
              <ProgressBar value={u.ratio} label={unlockProgress(t, u)} />
              <Txt variant="caption" tone="textMuted">{unlockProgress(t, u)}</Txt>
            </View>

            <View style={styles.option} testID="unlock-early">
              <SmoothFill {...PANEL} />
              <View style={styles.optHead}>
                <View style={styles.disc}><Icon name="wallet-outline" size={16} tone="accentText" /></View>
                <View style={styles.flex}>
                  <Txt variant="smallStrong" tone="textMuted">{t('unlock.early')}</Txt>
                  <Txt variant="bodyStrong">{t('unlock.opensBoth', names)}</Txt>
                </View>
              </View>
              <Button
                label={t('unlock.creditsBtn', { count: u.credits })}
                variant={short > 0 ? 'secondary' : 'primary'}
                icon="lock-open-outline"
                full
                disabled={short > 0}
                onPress={() => setConfirm(true)}
              />
              <Txt variant="caption" tone="textMuted" align="center">
                {short > 0 ? t('unlock.creditsShort', { have: credits, count: short }) : t('unlock.creditsHaveShort', { count: credits })}
              </Txt>
            </View>

            <Button label={t('plus.unlock')} variant="ghost" icon="sparkles-outline" full onPress={onPlus} />
          </SheetScrollView>
        )
      ) : null}
    </Sheet>
  );
}

const PANEL: SmoothSpec = { radius: radius.md, fill: colors.surfaceMuted };
const TILE: SmoothSpec = { radius: radius.md, fill: colors.accentSoft };

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  option: { ...smoothBox(PANEL), padding: space.md, gap: space.sm },
  optHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  disc: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  pair: { flexDirection: 'row', justifyContent: 'center', gap: space.lg, paddingTop: space.xs },
  pick: { width: 112, alignItems: 'center', gap: space.xs },
  pickTile: { ...smoothBox(TILE), width: 96, height: 96, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  balance: { ...smoothBox(PANEL), flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingVertical: space.sm, paddingHorizontal: space.md },
  actions: { gap: space.xs },
});
