import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import {
  feedingNote, fertiliserOptions, hubState, istDayKey, MID_CYCLE_STAGES, midCycleDay, seasonNote, space, typicalDays, whatYouNeed,
  type FertiliserChoice, type MessageKey, type Plant,
} from '@nel/shared';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import {
  Button, ChoiceRow, Chip, GroupRow, Journey, ListGroup, Note, QuietNote, Section, Segmented, Sheet, Stepper, Txt, type JourneyStep,
} from '../../ui';
import type { GuideChoice } from './PlantGuideBody';

const FEED_BODY: Record<FertiliserChoice, MessageKey> = { natural: 'fert.naturalBody', artificial: 'fert.artificialBody', later: 'fert.laterBody' };

type Open = 'start' | 'feed' | 'need' | null;

/**
 * Start a plant, the founder's pick V4 (24 Dec 2026): the guide as the plant's journey from Day 1 to harvest, then
 * three short rows (Started, Feeding, What you need), each opening its own small sheet. An already-growing plant is
 * marked on the journey ("You are here · Day 6"). Plants whose guide is still with the expert show one quiet line
 * instead of the journey. The same data and rules as the onboarding guide (PlantGuideBody).
 */
export function StartJourney({ plant, value, onChange, city = null }: { plant: Plant; value: GuideChoice; onChange: (next: GuideChoice) => void; city?: string | null }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const [open, setOpen] = useState<Open>(null);
  const [have, setHave] = useState<Record<string, boolean>>({});
  const set = (patch: Partial<GuideChoice>) => onChange({ ...value, ...patch });
  const total = typicalDays(plant);
  const options = fertiliserOptions(plant);
  const note = feedingNote(plant);
  const needs = whatYouNeed(plant);
  const name = plant.name[locale];
  const since = value.stage ? { stage: value.stage } : { daysAgo: value.daysAgo };
  const day = value.mode === 'already' ? midCycleDay(plant.cycle.max, since) : 1;
  const near = value.mode === 'already' && day >= plant.cycle.min;
  const here = value.mode === 'already' ? t('jr.here', { n: day }) : undefined;
  const season = value.mode === 'today' ? seasonNote(plant.id, hubState(city), Number(istDayKey(new Date()).slice(5, 7))) : null;
  const draft = locale === 'en' ? t('guide.draft') : `${t('guide.draft')} ${t('guide.englishOnly')}`;

  // A different plant starts with nothing ticked.
  useEffect(() => { setHave({}); }, [plant.id]);

  const g = plant.guide;
  const steps: JourneyStep[] = g
    ? [
        { key: 'setup', tone: 'start', kicker: t('jr.day1'), title: t('guide.setup'), body: g.setup },
        { key: 'daily', tone: 'daily', kicker: t('jr.everyDay'), title: g.light ? t('jr.waterLight') : t('guide.water'), body: g.light ? `${g.water} · ${g.light}` : g.water, ...(here && !near ? { here } : {}) },
        { key: 'watch', tone: 'watch', kicker: t('jr.watchFor'), title: g.watchOut },
        {
          key: 'harvest', tone: 'end',
          kicker: plant.cycle.min === plant.cycle.max ? t('jr.dayN', { n: plant.cycle.max }) : t('jr.days', { min: plant.cycle.min, max: plant.cycle.max }),
          title: t('guide.harvest'), body: g.harvest, ...(here && near ? { here } : {}),
        },
      ]
    : [];

  const startedValue = value.mode === 'today'
    ? t('jr.today')
    : `${value.stage ? t(`guide.stage.${value.stage}` as MessageKey) : t('jr.daysAgo', { count: value.daysAgo })} · ${t('jr.dayN', { n: day })}`;
  const feedValue = options.length ? t(`fert.${value.feed}` as MessageKey) : note === 'expert' ? t('jr.feedExpert') : t('jr.feedNone');
  const ready = needs.filter((k) => have[k]).length;
  const shareList = () => {
    const lines = needs.map((k) => `• ${t(`need.${k}` as MessageKey)}`).join('\n');
    Share.share({ message: `${t('guide.shareTitle', { plant: name })}\n${lines}\n\nNel` }).catch(() => undefined);
  };
  const close = () => setOpen(null);

  return (
    <>
      {season ? <Note icon={season === 'heat' ? 'sunny-outline' : 'rainy-outline'}>{t(`guide.season.${season}`, { plant: name })}</Note> : null}

      {steps.length ? (
        <Section title={t('jr.title')}>
          <Journey steps={steps} label={t('jr.title')} />
        </Section>
      ) : (
        <QuietNote icon="leaf-outline" text={t('jr.noGuide')} />
      )}

      <ListGroup>
        <GroupRow label={t('jr.started')} value={startedValue} onPress={() => setOpen('start')} testID="start-row-started" accessibilityLabel={`${t('jr.started')}: ${startedValue}`} />
        <GroupRow label={t('home.care.feed.title')} value={feedValue} onPress={() => setOpen('feed')} testID="start-row-feed" accessibilityLabel={`${t('home.care.feed.title')}: ${feedValue}`} />
        {needs.length ? (
          <GroupRow label={t('guide.need')} value={t('jr.things', { count: needs.length })} onPress={() => setOpen('need')} testID="start-row-need" accessibilityLabel={`${t('guide.need')}: ${t('jr.things', { count: needs.length })}`} />
        ) : null}
      </ListGroup>

      <QuietNote icon="info-outline" text={draft} />

      <Sheet visible={open !== null} onClose={close} title={open === 'start' ? t('guide.start') : open === 'feed' ? t(options.length ? 'fert.title' : 'home.care.feed.title') : t('guide.need')}>
        {open === 'start' ? (
          <View style={styles.body}>
            <Segmented<GuideChoice['mode']>
              value={value.mode}
              onChange={(mode) => set({ mode })}
              options={[{ key: 'today', label: t('guide.startToday') }, { key: 'already', label: t('guide.already') }]}
            />
            {value.mode === 'today' ? (
              <Txt variant="small" tone="textMuted">{t('guide.todayNote')}</Txt>
            ) : (
              <>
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
                {near ? <Txt variant="small" tone="textMuted">{t('guide.nearHarvest')}</Txt> : null}
              </>
            )}
            <Button label={t('mascot.done')} full onPress={close} />
          </View>
        ) : open === 'feed' ? (
          <View style={styles.body}>
            {options.length ? (
              <View style={styles.list} accessibilityRole="radiogroup">
                {options.map((o) => (
                  <ChoiceRow key={o} label={t(`fert.${o}` as MessageKey)} sub={t(FEED_BODY[o])} selected={value.feed === o} onPress={() => set({ feed: o })} />
                ))}
                <Txt variant="caption" tone="textMuted" align="center">{t('fert.fair')}</Txt>
              </View>
            ) : note ? (
              <Txt tone="textMuted">{t(`fert.why.${note}` as MessageKey)}</Txt>
            ) : null}
            <Button label={t('mascot.done')} full onPress={close} />
          </View>
        ) : open === 'need' ? (
          <View style={styles.body}>
            <View style={styles.list}>
              {needs.map((k) => (
                <ChoiceRow
                  key={k}
                  role="checkbox"
                  label={t(`need.${k}` as MessageKey)}
                  selected={!!have[k]}
                  onPress={() => { selectFeedback(lite); setHave((h) => ({ ...h, [k]: !h[k] })); }}
                />
              ))}
            </View>
            <Txt variant="small" tone="textMuted" align="center">{t('jr.ready', { n: ready, total: needs.length })}</Txt>
            <View style={styles.row}>
              <View style={styles.flex}><Button label={t('guide.share')} variant="secondary" icon="share-outline" full onPress={shareList} /></View>
              <View style={styles.flex}><Button label={t('mascot.done')} full onPress={close} /></View>
            </View>
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  list: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
