import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { color as colors, radius, shadow, space, stepOpen, typicalDays, type CatalogEntry } from '@nel/shared';
import { failureOf, useUnlockWithCredits } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useCelebrate } from '../../state/celebrate';
import { useT } from '../../lib/i18n';
import { Button, Sheet, Txt } from '../../ui';
import { unlockPath } from './text';
import { plantArt, plantTile } from '../../lib/photos';
import { PLANT_CATEGORY } from '../../lib/plantCategory';
import { useStepSheet, useSteps } from '../steps/StepGate';

/**
 * Unlock early with credits (PRD 10.2; founder's pick C6 "ticket", 30 Dec 2026). The locked card already says how far
 * the free way in has come, so this is only the confirm: a ticket with the one plant that opens (founder, 31 Dec 2026:
 * only the plant you tapped, as a small white-bordered print tilted on the ticket), a perforation, then the cost and
 * the balance after. One line under it keeps the free way
 * in for anyone who arrives from a link or search. Short of credits: the ticket shows what is missing and the button
 * just closes. A retried tap after a dropped connection never spends twice (one key per opening).
 */
export function LockedPlantSheet({ entry, credits, onClose }: {
  entry: CatalogEntry | null; credits: number; onClose: () => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const unlock = useUnlockWithCredits();
  const steps = useSteps();
  const showCelebration = useCelebrate((s) => s.show);
  const [error, setError] = useState<string | null>(null);
  const key = useRef('');
  const plantId = entry?.plant.id;
  useEffect(() => {
    setError(null);
    key.current = `${plantId ?? ''}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`;
  }, [plantId]);

  const u = entry?.unlock;
  const visible = !!entry && !!u;
  const plant = entry?.plant;
  const name = plant ? plant.name[locale] : '';
  const category = plant ? PLANT_CATEGORY[plant.id] : undefined;
  const detail = plant ? [t('home.next.days', { count: typicalDays(plant) }), category ? t(category) : ''].filter(Boolean).join(' · ') : '';
  const cost = u?.credits ?? 0;
  const have = Number.isFinite(credits) ? Math.max(0, credits) : 0;
  const short = Math.max(0, cost - have);
  const after = have - cost;
  const close = () => { if (!unlock.isPending) onClose(); };

  const spend = () => {
    if (!entry || short > 0 || unlock.isPending) return;
    // Spending waits for the third snap (steps.ts): this sheet slides away first, then the step sheet says why, so
    // two sheets never present at once.
    if (!stepOpen('spend', steps)) { onClose(); setTimeout(() => useStepSheet.getState().open('spend'), SHEET_OUT_MS); return; }
    setError(null);
    unlock.mutate({ plantId: entry.plant.id, key: key.current }, {
      // The celebration says it (pick 17); the toast is only the fallback if the plant is unknown here.
      onSuccess: () => {
        onClose();
        // After the sheet has slid away, so two modals never present at once (iOS drops the second).
        const id = entry?.plant.id;
        if (id) setTimeout(() => showCelebration(id), SHEET_OUT_MS);
        else toast(t('unlock.doneOne', { name }), 'done');
      },
      onError: (e) => {
        const f = failureOf(e);
        if (f.code === 'step_locked:spend') { onClose(); setTimeout(() => useStepSheet.getState().open('spend'), SHEET_OUT_MS); return; }
        setError(f.code === 'not_enough_credits' ? t('unlock.errCredits') : f.code === 'already_open' ? t('unlock.errOpen') : f.message);
      },
    });
  };

  return (
    <Sheet visible={visible} onClose={close} title={t('unlock.early')} scroll={false}>
      {u ? (
        <View style={styles.body}>
          <View style={styles.ticket} accessible accessibilityLabel={short > 0
            ? `${t('unlock.opensOne', { name })}. ${t('unlock.creditsShort', { have, count: short })}`
            : t('unlock.confirmOne', { name, from: have, to: after })} testID="unlock-ticket">
            <View style={styles.top}>
              {plant ? (
                <View style={styles.print} testID="unlock-print">
                  <View style={[styles.printTile, { backgroundColor: plantTile(plant.id) }]}>
                    <Image source={plantArt(plant.id)} style={styles.printArt} resizeMode="contain" accessibilityIgnoresInvertColors />
                  </View>
                </View>
              ) : null}
              <View style={styles.topText}>
                <Txt variant="h3" numberOfLines={2}>{name}</Txt>
                {detail ? <Txt variant="small" tone="textMuted" numberOfLines={2}>{detail}</Txt> : null}
              </View>
            </View>
            <View style={styles.perf} importantForAccessibility="no-hide-descendants">
              <View style={[styles.notch, styles.notchL]} />
              <View style={styles.dashes}>{DASHES.map((i) => <View key={i} style={styles.dash} />)}</View>
              <View style={[styles.notch, styles.notchR]} />
            </View>
            <View style={styles.rows}>
              <View style={styles.row}>
                <Txt tone="textMuted">{t('unlock.cost')}</Txt>
                <Txt variant="bodyStrong" fixed>{t('unlock.short.credits', { count: cost.toLocaleString('en-IN') })}</Txt>
              </View>
              {short > 0 ? (
                <View style={styles.row}>
                  <Txt tone="textMuted">{t('unlock.youHave')}</Txt>
                  <Txt variant="bodyStrong" fixed>{have.toLocaleString('en-IN')}</Txt>
                </View>
              ) : (
                <View style={styles.row}>
                  <Txt tone="textMuted">{t('unlock.after')}</Txt>
                  <Txt variant="bodyStrong" tone="accentText" fixed>{after.toLocaleString('en-IN')}</Txt>
                </View>
              )}
            </View>
          </View>
          <Txt variant="small" tone="textMuted" align="center">
            {short > 0 ? t('unlock.creditsShort', { have, count: short }) : t('unlock.orFree', { path: unlockPath(t, u.tier) })}
          </Txt>
          {error ? <Txt variant="small" tone="danger" align="center" accessibilityLiveRegion="polite">{error}</Txt> : null}
          <View style={styles.actions}>
            {short > 0 ? (
              <Button label={t('unlock.close')} full onPress={close} />
            ) : (
              <>
                <View testID="unlock-yes"><Button label={t('unlock.confirmYes')} full loading={unlock.isPending} onPress={spend} /></View>
                <Button label={t('unlock.confirmNo')} variant="ghost" full disabled={unlock.isPending} onPress={close} />
              </>
            )}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const DASHES = Array.from({ length: 18 }, (_, i) => i);
const NOTCH = 20;
/** How long the sheet takes to slide away before the celebration opens. */
const SHEET_OUT_MS = 320;
const PRINT = 68;

const styles = StyleSheet.create({
  body: { gap: space.md },
  ticket: { borderRadius: radius.md + 8, borderCurve: 'continuous', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.md },
  topText: { flex: 1, minWidth: 0, gap: 2 },
  // A small print of the plant: a white border, lightly tilted, lying on the ticket (shadow.polaroid, never clipped).
  print: { width: PRINT, height: PRINT, padding: 4, borderRadius: 10, borderCurve: 'continuous', backgroundColor: colors.surface, transform: [{ rotate: '-5deg' }], ...shadow.polaroid },
  printTile: { flex: 1, borderRadius: 7, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  printArt: { width: '88%', height: '88%' },
  perf: { height: NOTCH, justifyContent: 'center' },
  dashes: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: NOTCH },
  dash: { width: 8, height: 2, borderRadius: 1, backgroundColor: colors.borderStrong },
  notch: { position: 'absolute', width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  notchL: { left: -NOTCH / 2 },
  notchR: { right: -NOTCH / 2 },
  rows: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  actions: { gap: space.xs },
});
