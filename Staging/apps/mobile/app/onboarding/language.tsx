import { router } from 'expo-router';
import { LOCALES, type Locale } from '@nel/shared';
import { usePrefs } from '../../src/state/prefs';
import { useSession } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { BrandMark, Button, ChoiceRow, FlowScreen } from '../../src/ui';
import { View } from 'react-native';

/** Language names are always shown in their own script, with the English name under the other two. */
const NAMES: Record<Locale, { label: string; sub?: string }> = {
  en: { label: 'English' },
  ta: { label: 'தமிழ்', sub: 'Tamil' },
  kn: { label: 'ಕನ್ನಡ', sub: 'Kannada' },
};

/** S01: choose English, Tamil or Kannada. The screen switches language as soon as one is picked. */
export default function LanguageScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const setLocale = usePrefs((s) => s.setLocale);
  const chooseLanguage = useSession((s) => s.chooseLanguage);
  return (
    <FlowScreen
      step={{ n: STEP_NUMBER.language, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.language, total: TOTAL_STEPS }) }}
      top={<BrandMark tagline={t('onb.tagline')} greeting={t('onb.hello')} />}
      title={t('onb.lang.title')}
      body={t('onb.lang.body')}
      footer={
        <Button
          label={t('onb.continue')}
          size="lg"
          full
          onPress={() => {
            chooseLanguage();
            router.push('/onboarding/phone');
          }}
        />
      }
    >
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {LOCALES.map((l) => (
          <ChoiceRow key={l} label={NAMES[l].label} sub={NAMES[l].sub} script={l} selected={locale === l} onPress={() => setLocale(l)} />
        ))}
      </View>
    </FlowScreen>
  );
}
