import { useState } from 'react';
import { Image, Share, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import {
  color as colors, feedingNote, fertiliserOptions, getPlant, MID_CYCLE_STAGES, midCycleDay, radius, typicalDays, whatYouNeed,
  type FertiliserChoice, type MessageKey, type MidCycleStage,
} from '@nel/shared';
import { usePrefs } from '../../src/state/prefs';
import { useSession, type PlantPlan } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { PLANT_CATEGORY } from '../../src/lib/plantCategory';
import { afterGuide, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import {
  Button, ChoiceRow, Chip, DetailRows, FlowScreen, FlowSection, Icon, Note, Segmented, Stepper, Txt, type IconName,
} from '../../src/ui';

const FEED_BODY: Record<FertiliserChoice, MessageKey> = { natural: 'fert.naturalBody', artificial: 'fert.artificialBody', later: 'fert.laterBody' };

/**
 * S06: the plant guide, one per picked plant (PRD 3.2, 4.2, 4.4). Setup, water, light, watch-outs and
 * harvest; feeding choice only where fertiliser helps; what you need (shareable); and whether it starts
 * today or is already growing (days ago or how it looks). Partner suggestions stay off until the feature flag
 * is turned on after the pilot (PRD 22.7).
 */
export default function GuideScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const params = useLocalSearchParams<{ i?: string }>();
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const picks = draft.picks ?? [];
  const index = Number.parseInt(params.i ?? '0', 10);
  const plantId = Number.isInteger(index) ? picks[index] : undefined;
  const saved = plantId ? draft.plans?.[plantId] : undefined;

  const [mode, setMode] = useState<PlantPlan['mode']>(saved?.mode ?? 'today');
  const [daysAgo, setDaysAgo] = useState(saved?.since && 'daysAgo' in saved.since ? saved.since.daysAgo : 3);
  const [stage, setStage] = useState<MidCycleStage | null>(saved?.since && 'stage' in saved.since ? saved.since.stage : null);
  const [feed, setFeed] = useState<FertiliserChoice>(saved?.fertiliser ?? 'later');

  if (!plantId) return <Redirect href="/onboarding/plants" />;
  const plant = getPlant(plantId);
  const total = typicalDays(plant);
  const options = fertiliserOptions(plant);
  const note = feedingNote(plant);
  const needs = whatYouNeed(plant);
  const name = plant.name[locale];
  const since = stage ? { stage } : { daysAgo };
  const day = mode === 'already' ? midCycleDay(plant.cycle.max, since) : 1;
  const steps: Array<{ icon: IconName; label: string; text: string }> = plant.guide
    ? [
        { icon: 'plant-outline', label: t('guide.setup'), text: plant.guide.setup },
        { icon: 'water-outline', label: t('guide.water'), text: plant.guide.water },
        ...(plant.guide.light ? [{ icon: 'sunny-outline' as const, label: t('guide.light'), text: plant.guide.light }] : []),
        { icon: 'alert-circle-outline', label: t('guide.watchOut'), text: plant.guide.watchOut },
        { icon: 'content-cut', label: t('guide.harvest'), text: plant.guide.harvest },
      ]
    : [];

  const shareList = () => {
    const lines = needs.map((k) => `• ${t(`need.${k}` as MessageKey)}`).join('\n');
    Share.share({ message: `${t('guide.shareTitle', { plant: name })}\n${lines}\n\nNel` }).catch(() => undefined);
  };

  const next = () => {
    const plan: PlantPlan = { mode, ...(mode === 'already' ? { since } : {}), ...(options.length ? { fertiliser: feed } : {}) };
    setDraft({ plans: { ...(draft.plans ?? {}), [plantId]: plan } });
    afterGuide(index, picks.length);
  };

  return (
    <FlowScreen
      step={{ n: STEP_NUMBER.guide, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.guide, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/plants')}
      backLabel={t('onb.back')}
      top={
        <View style={styles.hero}>
          {lite ? <View style={[styles.fill, styles.center]}><Icon name="leaf" size={40} tone="accentText" /></View> : <Image source={plantPhoto(plantId)} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />}
          {picks.length > 1 ? (
            <View style={styles.count}><Txt variant="smallStrong">{t('guide.of', { n: index + 1, total: picks.length })}</Txt></View>
          ) : null}
        </View>
      }
      title={name}
      body={`${t('guide.about', { count: total })} · ${t(PLANT_CATEGORY[plantId])}`}
      footer={<Button label={index + 1 < picks.length ? t('guide.next') : t('onb.continue')} size="lg" full onPress={next} />}
    >
      <Note icon="info-outline">{locale === 'en' ? t('guide.draft') : `${t('guide.draft')} ${t('guide.englishOnly')}`}</Note>

      {steps.length ? <DetailRows items={steps} /> : null}

      <FlowSection title={options.length ? t('fert.title') : t('fert.none')}>
        {options.length ? (
          <View style={styles.list} accessibilityRole="radiogroup">
            {options.map((o) => (
              <ChoiceRow key={o} label={t(`fert.${o}` as MessageKey)} sub={t(FEED_BODY[o])} selected={feed === o} onPress={() => setFeed(o)} />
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
        <Segmented<PlantPlan['mode']>
          value={mode}
          onChange={setMode}
          options={[{ key: 'today', label: t('guide.startToday') }, { key: 'already', label: t('guide.already') }]}
        />
        {mode === 'today' ? (
          <Txt variant="small" tone="textMuted">{t('guide.todayNote')}</Txt>
        ) : (
          <View style={styles.list}>
            <Stepper
              value={daysAgo}
              min={0}
              max={Math.max(1, plant.cycle.max - 1)}
              onChange={(v) => { setDaysAgo(v); setStage(null); }}
              label={daysAgo === 0 ? t('guide.today0') : t('guide.daysAgo', { count: daysAgo })}
              decLabel={t('guide.fewer')}
              incLabel={t('guide.more')}
            />
            <Txt variant="smallStrong">{t('guide.orStage')}</Txt>
            <View style={styles.chips}>
              {MID_CYCLE_STAGES.map((s) => (
                <Chip key={s} label={t(`guide.stage.${s}` as MessageKey)} selected={stage === s} onPress={() => setStage(stage === s ? null : s)} />
              ))}
            </View>
            <Note icon="seedling-outline">{t('guide.youAreOn', { n: day, total: Math.max(total, day) })}</Note>
            {day >= plant.cycle.min ? <Txt variant="small" tone="textMuted">{t('guide.nearHarvest')}</Txt> : null}
          </View>
        )}
      </FlowSection>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { height: 180, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, marginTop: 4 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  count: { position: 'absolute', left: 12, top: 12, height: 28, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  list: { gap: 10 },
  needs: { gap: 10, backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', padding: 16 },
  need: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
