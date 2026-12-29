import { StyleSheet, View } from 'react-native';
import { space } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { Divider, PromoCarousel } from '../../ui';
import { useSponsorBanner } from './useSponsorBanner';

/** The one sponsor card in the Watch feed (founder, 29 Dec 2026): the banner look, marked, after a hairline. */
export function SponsorFeedCard() {
  const t = useT();
  const { slide, sheet } = useSponsorBanner('watch');
  if (!slide) return null;
  return (
    <>
      <Divider />
      <View style={styles.inFeed}>
        <PromoCarousel slides={[slide]} label={t('sponsor.label')} testID="watch-sponsor" />
      </View>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  inFeed: { paddingVertical: space.md },
});
