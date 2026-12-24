import { Share, StyleSheet, View } from 'react-native';
import {
  color as colors, feedingNote, fertiliserOptions, hubState, istDayKey, MID_CYCLE_STAGES, midCycleDay, radius, seasonNote, typicalDays, whatYouNeed,
  type FertiliserChoice, type MessageKey, type MidCycleStage, type Plant,
} from '@nel/shared';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { Button, ChoiceRow, Chip, DetailRows, FlowSection, GlowOnce, Icon, Note, QuietNote, Segmented, Stepper, Txt, type IconName } from '../../ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';

const NEEDS: SmoothSpec = { radius: radius.md, fill: colors.surface };

const FEED_BODY: Record<FertiliserChoice, MessageKey> = { natural: 'fert.naturalBody', artificial: 'fert.artificialBody', later: 'fert.laterBody' };

/** What the grower chose in the guide. `stage` wins over `daysAgo` when set (PRD 3.2). */
export interface GuideChoice { mode: 'today' | 'already'; daysAgo: number; stage: MidCycleStage | null; feed: FertiliserChoice }

export const DEFAULT_CHOICE: GuideChoice = { mode: 'today', daysAgo: 3, stage: null, feed: 'later' };

/** The plan a choice becomes: the start mode, how long ago, and the feeding choice only where fertiliser helps. */
export function planOf(plant: Plant, c: GuideChoice) {
  const since = c.stage ? { stage: c.stage } : { daysAgo: c.daysAgo };
  return {
    mode: c.mode,
    ...(c.mode === 'already' ? { since } : {}),
    ...(fertiliserOptions(plant).length ? { fertiliser: c.feed } : {}),
  };
}

/**
 * The plant guide (S06), shared by onboarding and Start a plant (S20): setup, water, light, watch-outs and harvest;
 * the feeding choice only where fertiliser helps (PRD 4.4); what you need (shareable); and whether it starts today or
 * is already growing (days ago or how it looks).
 */
export function PlantGuideBody({ plant, value, onChange, city = null, grouped = false }: {
  plant: Plant; value: GuideChoice; onChange: (next: GuideChoice) => void; city?: string | null;
  /** Start a plant (24 Dec 2026): every part under its own heading, and the draft note as one faint line at the end. */
  grouped?: boolean;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const set = (patch: Partial<GuideChoice>) => onChange({ ...value, ...patch });
  const total = typicalDays(plant);
  const options = fertiliserOptions(plant);
  const note = feedingNote(plant);
  const needs = whatYouNeed(plant);
  const name = plant.name[locale];
  const since = value.stage ? { stage: value.stage } : { daysAgo: value.daysAgo };
  const day = value.mode === 'already' ? midCycleDay(plant.cycle.max, since) : 1;
  const steps: Array<{ icon: IconName; label: string; text: string }> = plant.guide
    ? [
        { icon: 'plant-outline', label: t('guide.setup'), text: plant.guide.setup },
        { icon: 'water-outline', label: t('guide.water'), text: plant.guide.water },
        ...(plant.guide.light ? [{ icon: 'sunny-outline' as const, label: t('guide.light'), text: plant.guide.light }] : []),
        { icon: 'alert-circle-outline', label: t('guide.watchOut'), text: plant.guide.watchOut },
        { icon: 'content-cut', label: t('guide.harvest'), text: plant.guide.harvest },
      ]
    : [];

  // Out of season (PRD 16.5): a calm note for a new start, never a block. Month by IST.
  const season = value.mode === 'today' ? seasonNote(plant.id, hubState(city), Number(istDayKey(new Date()).slice(5, 7))) : null;

  const draft = locale === 'en' ? t('guide.draft') : `${t('guide.draft')} ${t('guide.englishOnly')}`;

  const shareList = () => {
    const lines = needs.map((k) => `• ${t(`need.${k}` as MessageKey)}`).join('\n');
    Share.share({ message: `${t('guide.shareTitle', { plant: name })}\n${lines}\n\nNel` }).catch(() => undefined);
  };

  return (
    <>
      {grouped ? null : <Note icon="info-outline">{draft}</Note>}

      {season ? <Note icon={season === 'heat' ? 'sunny-outline' : 'rainy-outline'}>{t(`guide.season.${season}`, { plant: name })}</Note> : null}

      {steps.length ? (
        grouped
          ? <FlowSection title={t('guide.howTo')}><DetailRows items={steps} /></FlowSection>
          : <GlowOnce radius={24}><DetailRows items={steps} /></GlowOnce>
      ) : null}

      <FlowSection title={options.length ? t('fert.title') : note === 'expert' ? t('home.care.feed.title') : t('fert.none')}>
        {options.length ? (
          <View style={styles.list} accessibilityRole="radiogroup">
            {options.map((o) => (
              <ChoiceRow key={o} label={t(`fert.${o}` as MessageKey)} sub={t(FEED_BODY[o])} selected={value.feed === o} onPress={() => set({ feed: o })} />
            ))}
            <Txt variant="small" tone="textMuted">{t('fert.fair')}</Txt>
          </View>
        ) : note ? (
          <Txt tone="textMuted">{t(`fert.why.${note}` as MessageKey)}</Txt>
        ) : null}
      </FlowSection>

      {needs.length ? (
        <FlowSection title={t('guide.need')} action={<Button label={t('guide.share')} variant="ghost" icon="share-outline" onPress={shareList} />}>
          <View style={styles.needs}>
            <SmoothFill {...NEEDS} />
            {needs.map((k) => (
              <View key={k} style={styles.need}>
                <Icon name="checkmark-circle" size={20} tone="accentText" />
                <Txt style={styles.flex}>{t(`need.${k}` as MessageKey)}</Txt>
              </View>
            ))}
          </View>
        </FlowSection>
      ) : null}

      <FlowSection title={t('guide.start')}>
        <Segmented<GuideChoice['mode']>
          value={value.mode}
          onChange={(mode) => set({ mode })}
          options={[{ key: 'today', label: t('guide.startToday') }, { key: 'already', label: t('guide.already') }]}
        />
        {value.mode === 'today' ? (
          <Txt variant="small" tone="textMuted">{t('guide.todayNote')}</Txt>
        ) : (
          <View style={styles.list}>
            <Stepper
              value={value.daysAgo}
              min={0}
              max={Math.max(1, plant.cycle.max - 1)}
              onChange={(v) => set({ daysAgo: v, stage: null })}
              label={value.daysAgo === 0 ? t('guide.today0') : t('guide.daysAgo', { count: value.daysAgo })}
              decLabel={t('guide.fewer')}
              incLabel={t('guide.more')}
            />
            <Txt variant="smallStrong">{t('guide.orStage')}</Txt>
            <View style={styles.chips}>
              {MID_CYCLE_STAGES.map((s) => (
                <Chip key={s} label={t(`guide.stage.${s}` as MessageKey)} selected={value.stage === s} onPress={() => set({ stage: value.stage === s ? null : s })} />
              ))}
            </View>
            <Note icon="seedling-outline">{t('guide.youAreOn', { n: day, total: Math.max(total, day) })}</Note>
            {day >= plant.cycle.min ? <Txt variant="small" tone="textMuted">{t('guide.nearHarvest')}</Txt> : null}
          </View>
        )}
      </FlowSection>
      {grouped ? <QuietNote icon="info-outline" text={draft} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: 10 },
  needs: { ...smoothBox(NEEDS), gap: 10, padding: 16 },
  need: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
