import { View } from 'react-native';
import { useT } from '../../src/lib/i18n';
import { backTo } from '../../src/features/onboarding/flow';
import { Button, FlowScreen, Icon } from '../../src/ui';
import { StyleSheet } from 'react-native';
import { color as colors } from '@nel/shared';

/** Under 18 (PRD 2.4, 15.2): a kind stop. No account is created and nothing is kept. */
export default function TooYoungScreen() {
  const t = useT();
  return (
    <FlowScreen
      watermark={t('onb.wm.soon')}
      onBack={() => backTo('/onboarding/about')}
      backLabel={t('onb.back')}
      top={<View style={styles.mark}><Icon name="seedling-outline" size={36} /></View>}
      title={t('onb.young.title')}
      body={t('onb.young.body')}
      footer={<Button label={t('onb.young.back')} variant="secondary" size="lg" full onPress={() => backTo('/onboarding/about')} />}
    />
  );
}

const styles = StyleSheet.create({
  mark: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
});
