import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { canStartPlant, PLANTS, plantSlots, space, type MessageKey, type Plant, type PlantId } from '@nel/shared';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useSession } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { tapFeedback } from '../../src/lib/haptics';
import { plantPhoto } from '../../src/lib/photos';
import { PLANT_CATEGORY } from '../../src/lib/plantCategory';
import { unlockPath } from '../../src/features/unlock/text';
import { afterPlants, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { Button, Card, FlowScreen, Note, PlantPickTile, Sheet, Txt } from '../../src/ui';

/** A brand-new account: no XP, no harvests, no unlocks (PRD 2.4, 4.3). */
const NEW_ACCOUNT = { xp: 0, harvests: 0, permanent: [] as PlantId[], sub: 'free' as const };
const SLOTS = plantSlots(0, 0);
const GAP = 12;

/**
 * S05: What will you grow first? (PRD 3.1, 4.1, 4.3). The 10 launch plants with their catchy lines; pick 1 or
 * 2 to match the starting slots. Locked plants explain how they unlock. "Just watching" skips planting.
 */
export default function PlantsScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const { width } = useWindowDimensions();
  const tileW = Math.floor((Math.min(width, 560) - space.gutter * 2 - GAP) / 2);
  const [picked, setPicked] = useState<PlantId[]>(draft.picks ?? []);
  const [lockedSheet, setLockedSheet] = useState<Plant | null>(null);
  const camera = !!draft.consents?.camera;

  const launch = PLANTS.filter((p) => p.tier === 0);
  const locked = PLANTS.filter((p) => p.tier > 0);
  const meta = (p: Plant) => `${t('onb.pick.days', { min: p.cycle.min, max: p.cycle.max })} · ${t(PLANT_CATEGORY[p.id])}`;
  const line = (p: Plant) => (p.tier === 0 ? t(`plant.line.${p.id}` as MessageKey) : p.line);

  const toggle = (id: PlantId) => {
    if (picked.includes(id)) {
      setPicked(picked.filter((x) => x !== id));
      return;
    }
    if (picked.length >= SLOTS) {
      tapFeedback('medium', lite);
      useToast.getState().show(t('onb.pick.full', { count: SLOTS }));
      return;
    }
    setPicked([...picked, id]);
  };

  const lockInfo = lockedSheet ? canStartPlant(lockedSheet.id, NEW_ACCOUNT) : null;

  return (
    <FlowScreen
      step={{ n: STEP_NUMBER.plants, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.plants, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/area')}
      backLabel={t('onb.back')}
      title={t('onb.pick.question')}
      body={t('onb.pick.body', { count: SLOTS })}
      footer={
        <>
          <Button
            label={picked.length ? t('onb.pick.continue', { count: picked.length }) : t('onb.continue')}
            size="lg"
            full
            disabled={!picked.length || !camera}
            onPress={() => {
              setDraft({ picks: picked });
              afterPlants(picked);
            }}
          />
          <Button
            label={t('onb.pick.onlyWatch')}
            variant="ghost"
            full
            onPress={() => {
              setDraft({ picks: [] });
              afterPlants([]);
            }}
          />
        </>
      }
    >
      {!camera ? (
        <Card tone="outline">
          <Txt variant="small">{t('onb.pick.cameraOff')}</Txt>
          <Button
            label={t('onb.pick.cameraOn')}
            icon="camera-outline"
            variant="secondary"
            onPress={() => draft.consents && setDraft({ consents: { ...draft.consents, camera: true } })}
          />
        </Card>
      ) : null}

      <View style={styles.grid}>
        {launch.map((p) => (
          <PlantPickTile
            key={p.id}
            width={tileW}
            source={plantPhoto(p.id)}
            name={p.name[locale]}
            line={line(p)}
            meta={meta(p)}
            selected={picked.includes(p.id)}
            disabled={!camera}
            a11yState={picked.includes(p.id) ? t('onb.pick.selected') : undefined}
            onPress={() => camera && toggle(p.id)}
          />
        ))}
      </View>

      <View style={styles.section}>
        <Txt variant="h3" accessibilityRole="header">{t('onb.pick.locked')}</Txt>
        <View style={styles.grid}>
          {locked.map((p) => {
            const c = canStartPlant(p.id, NEW_ACCOUNT);
            return (
              <PlantPickTile
                key={p.id}
                width={tileW}
                source={plantPhoto(p.id)}
                name={p.name[locale]}
                line={line(p)}
                meta={c.allowed || p.tier === 0 ? meta(p) : t('home.next.unlockAt', { path: unlockPath(t, p.tier) })}
                selected={false}
                locked
                onPress={() => setLockedSheet(p)}
              />
            );
          })}
        </View>
        <Note icon="info-outline">{t('onb.pick.more')}</Note>
      </View>

      <Sheet visible={!!lockedSheet} onClose={() => setLockedSheet(null)} title={lockedSheet ? lockedSheet.name[locale] : ''}>
        {lockInfo && !lockInfo.allowed ? (
          <View style={styles.sheet}>
            <Txt>{t('home.next.unlockAt', { path: lockedSheet && lockedSheet.tier > 0 ? unlockPath(t, lockedSheet.tier as 1 | 2 | 3 | 4) : '' })}</Txt>
            <Txt tone="textMuted">{t('onb.pick.credits', { count: lockInfo.creditCost })}</Txt>
            <Txt tone="textMuted">{t('onb.pick.plus')}</Txt>
          </View>
        ) : null}
        <Button label={t('onb.pick.gotIt')} full onPress={() => setLockedSheet(null)} />
      </Sheet>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  section: { gap: space.sm },
  sheet: { gap: 8 },
});
