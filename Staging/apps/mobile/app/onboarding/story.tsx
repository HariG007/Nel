import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type MessageKey } from '@nel/shared';
import { useSession, STORY_WHO, STORY_WHY, type StoryPick } from '../../src/state/session';
import { usePrefs } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { selectFeedback } from '../../src/lib/haptics';
import { afterStory, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { storyText } from '../../src/features/onboarding/story';
import { Button, Chip, FlowScreen, IntroList, Txt, type IconName } from '../../src/ui';
import { Pop } from '../../src/ui/Motion';

const ICON: Record<'who' | 'why' | 'what', IconName> = { who: 'person', why: 'heart', what: 'seedling' };

/**
 * Say hello (founder, 25 Dec 2026): the intro story people see when they open your profile (PRD 7.9), in two taps
 * and no typing. Pick who you are and why you grow; what you are growing comes from your plants. The card below shows
 * it exactly as others will. Tap a chip again to clear it; Skip for now leaves the story empty (it can be written
 * later on Profile). Growers only: someone just watching has no plants to talk about yet.
 */
export default function StoryScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const [pick, setPick] = useState<StoryPick>(draft.story ?? { who: null, why: null });
  const text = storyText(t, locale, pick, draft.area?.city ?? null, draft.picks);
  const items = (['who', 'why', 'what'] as const).flatMap((k) => (text[k] ? [{ key: k, icon: ICON[k], title: t(`grower.intro.${k}` as MessageKey), text: text[k]! }] : []));
  const toggle = <K extends keyof StoryPick>(k: K, v: StoryPick[K]) => {
    selectFeedback(lite);
    setPick((p) => ({ ...p, [k]: p[k] === v ? null : v }));
  };
  const done = (p: StoryPick) => {
    setDraft({ story: p });
    afterStory();
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.story, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.story, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/plants')}
      backLabel={t('onb.back')}
      title={t('onb.story.title')}
      body={t('onb.story.body')}
      footer={
        <>
          <Button label={t('onb.continue')} size="lg" full onPress={() => done(pick)} />
          <Button label={t('onb.story.skip')} variant="ghost" full onPress={() => done({ who: null, why: null })} />
        </>
      }
    >
      <View style={styles.group}>
        <Txt variant="smallStrong">{t('onb.story.who')}</Txt>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('onb.story.who')}>
          {STORY_WHO.map((k) => <Chip key={k} label={t(`onb.story.who.${k}` as MessageKey)} selected={pick.who === k} onPress={() => toggle('who', k)} />)}
        </View>
      </View>
      <View style={styles.group}>
        <Txt variant="smallStrong">{t('onb.story.why')}</Txt>
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t('onb.story.why')}>
          {STORY_WHY.map((k) => <Chip key={k} label={t(`onb.story.why.${k}` as MessageKey)} selected={pick.why === k} onPress={() => toggle('why', k)} />)}
        </View>
      </View>
      <View style={styles.preview} accessibilityLabel={t('onb.story.preview')}>
        <Txt variant="caption" tone="textMuted">{t('onb.story.preview')}</Txt>
        <Pop from={0.96} key={`${pick.who ?? '-'}|${pick.why ?? '-'}`}>
          <IntroList items={items} />
        </Pop>
        {!pick.who && !pick.why ? <Txt variant="small" tone="textMuted">{t('onb.story.empty')}</Txt> : null}
      </View>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  preview: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
});
