import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { color as colors, getPlant, radius, typicalDays } from '@nel/shared';
import { usePrefs } from '../../src/state/prefs';
import { useSession, type PlantPlan } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { PLANT_CATEGORY } from '../../src/lib/plantCategory';
import { afterGuide, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { DEFAULT_CHOICE, PlantGuideBody, planOf, type GuideChoice } from '../../src/features/guide/PlantGuideBody';
import { Button, FlowScreen, Icon, Txt } from '../../src/ui';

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

  const [choice, setChoice] = useState<GuideChoice>({
    ...DEFAULT_CHOICE,
    mode: saved?.mode ?? 'today',
    daysAgo: saved?.since && 'daysAgo' in saved.since ? saved.since.daysAgo : DEFAULT_CHOICE.daysAgo,
    stage: saved?.since && 'stage' in saved.since ? saved.since.stage : null,
    feed: saved?.fertiliser ?? 'later',
  });

  if (!plantId) return <Redirect href="/onboarding/plants" />;
  const plant = getPlant(plantId);
  const total = typicalDays(plant);
  const name = plant.name[locale];

  const next = () => {
    const plan: PlantPlan = planOf(plant, choice);
    setDraft({ plans: { ...(draft.plans ?? {}), [plantId]: plan } });
    afterGuide(index, picks.length);
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.guide, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.guide, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/story')}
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
      <PlantGuideBody plant={plant} value={choice} onChange={setChoice} city={draft.area?.city ?? null} />
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { height: 180, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, marginTop: 4 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  count: { position: 'absolute', left: 12, top: 12, height: 28, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
});
