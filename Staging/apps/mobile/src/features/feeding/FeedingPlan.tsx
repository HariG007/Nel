import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { feedingCard, getPlant, space, type FertiliserChoice, type GrowDetail, type MessageKey } from '@nel/shared';
import { failureOf, useMarkFed, useMarkPotted, useSetFertiliser } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { Button, ChoiceGroup, ChoiceRow, DetailRows, FlowSection, Note, Pill, Row, Txt } from '../../ui';

/**
 * The Feeding plan (PRD 4.4), shown inside the Feeding sheet (S58) beside the recipes and the one sponsored card,
 * so everything about feeding lives in one place. Not needed, in water and set-by-the-expert are a single note;
 * otherwise the grower picks natural, artificial or later, then sees the plan with Mark as fed and Switch.
 */
export function FeedingPlan({ g }: { g: GrowDetail }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const plant = getPlant(g.plantId);
  const state = feedingCard(g.plantId, g.feeding.choice, g.feeding.potted);
  const [switching, setSwitching] = useState(false);
  const setFert = useSetFertiliser();
  const fed = useMarkFed();
  const potted = useMarkPotted();
  const onErr = (e: unknown) => toast(failureOf(e).message, 'problem');

  const choose = (c: FertiliserChoice) => setFert.mutate({ growId: g.id, choice: c }, {
    onSuccess: () => { setSwitching(false); toast(t('hub.feed.saved'), 'done'); },
    onError: onErr,
  });

  if (state === 'not_needed') {
    return <Note icon="leaf-outline">{`${t('fert.none')}. ${t(plant.id === 'moong' ? 'fert.why.sprouts' : 'fert.why.microgreens')}`}</Note>;
  }
  if (state === 'expert') return <Note icon="shield-checkmark">{t('fert.why.expert')}</Note>;
  if (state === 'in_water') {
    return (
      <ChoiceGroup>
        <Note icon="water-outline">{t('fert.why.regrow')}</Note>
        <Button label={t('hub.feed.potted')} variant="secondary" icon="plant-outline" loading={potted.isPending} onPress={() => potted.mutate({ growId: g.id }, { onError: onErr })} />
      </ChoiceGroup>
    );
  }
  if (state === 'choose' || switching) {
    return (
      <FlowSection title={t('fert.title')}>
        <ChoiceGroup>
          {(['natural', 'artificial', 'later'] as const).map((c) => (
            <ChoiceRow key={c} label={t(`fert.${c}` as MessageKey)} sub={t(`fert.${c}Body` as MessageKey)} selected={g.feeding.choice === c} onPress={() => choose(c)} />
          ))}
        </ChoiceGroup>
        <Txt variant="small" tone="textMuted">{t('hub.feed.neverStreak')}</Txt>
        {switching ? <Button label={t('common.cancel')} variant="secondary" onPress={() => setSwitching(false)} /> : null}
      </FlowSection>
    );
  }
  const natural = g.feeding.choice === 'natural';
  return (
    <FlowSection title={t('hub.feed.plan', { option: t(natural ? 'fert.natural' : 'fert.artificial') })} action={<Pill label={t('hub.feed.draft')} tone="warning" />}>
      <DetailRows
        items={[
          { icon: 'compost', label: t('hub.feed.what'), text: t(natural ? 'hub.feed.what.natural' : 'hub.feed.what.artificial') },
          { icon: 'calendar-outline', label: t('hub.feed.when'), text: t('hub.feed.when.body', { plant: plant.name[locale] }) },
          { icon: 'alert-circle-outline', label: t('hub.feed.signs'), text: t('hub.feed.signs.body') },
          { icon: 'shield-checkmark', label: t('hub.feed.safety'), text: t(natural ? 'hub.feed.safety.natural' : 'hub.feed.safety.artificial') },
          { icon: 'checkmark-circle', label: t('hub.feed.last'), text: g.feeding.lastFedOn ? shortDay(g.feeding.lastFedOn, locale) : t('hub.feed.never') },
        ]}
      />
      <Row gap={space.xs} wrap>
        <Button label={t('hub.feed.markFed')} icon="checkmark" loading={fed.isPending} onPress={() => fed.mutate({ growId: g.id }, { onSuccess: () => toast(t('hub.feed.fedToast'), 'done'), onError: onErr })} />
        <Button label={t('hub.feed.switch')} variant="secondary" onPress={() => setSwitching(true)} />
      </Row>
      <Txt variant="small" tone="textMuted">{t('hub.feed.neverStreak')}</Txt>
    </FlowSection>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xs },
});
