import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatIstClock, istDayKey, space, type GrowDetail, type MessageKey, type PlantId } from '@nel/shared';
import { failureOf, useCatalog, useChangePlant } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { Button, ChoiceGroup, ChoiceRow, ErrorState, LoadingState, Sheet, SheetFooter, SheetScrollView, Txt } from '../../ui';

/**
 * Started the wrong plant (PRD 16.5): within 48 hours of starting, swap it once for another open plant. The day
 * count restarts at Day 1; the streak, XP and snaps already sent stay. Only open plants not already growing show.
 */
export function SwapPlantSheet({ g, visible, onClose }: { g: GrowDetail; visible: boolean; onClose: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const catalog = useCatalog();
  const change = useChangePlant();
  const [pick, setPick] = useState<PlantId | null>(null);
  const attempt = useRef(0);
  const options = (catalog.data?.entries ?? []).filter((e) => e.state === 'open' && e.plant.id !== g.plantId);
  const until = g.changeableUntil ? new Date(g.changeableUntil) : null;
  const untilText = !until ? ''
    : istDayKey(until) === istDayKey(new Date()) ? t('swap.untilToday', { time: formatIstClock(until) })
    : t('swap.untilDay', { date: shortDay(istDayKey(until), locale), time: formatIstClock(until) });

  const close = () => { setPick(null); onClose(); };
  const confirm = () => {
    if (!pick) return;
    attempt.current += 1;
    change.mutate({ growId: g.id, plantId: pick, key: `${g.id}:swap:${pick}:${attempt.current}` }, {
      onSuccess: (next) => {
        useToast.getState().show(t('swap.done', { plant: options.find((o) => o.plant.id === next.plantId)?.plant.name[locale] ?? '' }), 'done');
        close();
      },
      onError: (e) => {
        const f = failureOf(e);
        useToast.getState().show(f.code === 'swap_late' ? t('swap.late') : f.kind === 'offline' || f.kind === 'suspended' ? f.message : t('swap.failed'), 'problem');
      },
    });
  };

  return (
    <Sheet visible={visible} onClose={close} title={t('swap.title')} scroll={false}>
      <View style={styles.body}>
        <Txt variant="small" tone="textMuted">{`${t('swap.body')} ${untilText}`}</Txt>
        {catalog.isPending ? (
          <LoadingState rows={3} />
        ) : catalog.isError ? (
          <ErrorState failure={failureOf(catalog.error)} onRetry={() => catalog.refetch()} />
        ) : options.length === 0 ? (
          <Txt tone="textMuted">{t('swap.none')}</Txt>
        ) : (
          <SheetScrollView style={styles.list} contentContainerStyle={styles.listInner}>
            <ChoiceGroup>
              {options.map((o) => (
                <ChoiceRow key={o.plant.id} label={o.plant.name[locale]} sub={t(`plant.line.${o.plant.id}` as MessageKey)} selected={pick === o.plant.id} onPress={() => setPick(o.plant.id)} />
              ))}
            </ChoiceGroup>
          </SheetScrollView>
        )}
        <SheetFooter style={styles.footer}>
          <Txt variant="caption" tone="textFaint">{t('swap.keeps')}</Txt>
          <Button label={t('swap.confirm')} full disabled={!pick} loading={change.isPending} onPress={confirm} />
        </SheetFooter>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm, flexShrink: 1 },
  footer: { gap: space.sm },
  // Grows with the sheet: at its start height the list scrolls; pulled up, the sheet goes full height.
  list: { flexGrow: 0, flexShrink: 1 },
  listInner: { gap: space.xs },
});
