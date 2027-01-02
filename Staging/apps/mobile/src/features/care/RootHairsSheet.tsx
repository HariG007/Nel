/**
 * "Is this normal?" (founder's picks 4 and 12, 2 Jan 2027): the plant card's line on Days 2 to 4 opens this answer.
 * Root hairs are the usual reason for white fuzz; the link sends anything that does not match (a grey web, a musty
 * smell) to Plant Doctor's fuzz check, so the sheet reassures without ever diagnosing.
 */
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { color as colors, space } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { Button, Icon, Sheet, Txt } from '../../ui';

export function RootHairsSheet({ growId, onClose }: { growId: string | null; onClose: () => void }) {
  const t = useT();
  const check = () => {
    const id = growId;
    onClose();
    if (id) router.push({ pathname: '/doctor/[id]', params: { id, symptom: 'fuzz' } });
  };
  return (
    <Sheet
      visible={!!growId}
      onClose={onClose}
      title={t('normal.title')}
      closeButton
      eyebrow={<View style={styles.tile}><Icon name="checkmark" size={26} tone="accentText" /></View>}
    >
      <View style={styles.body} testID="root-hairs-sheet">
        <Txt variant="body" tone="textMuted">{t('normal.body')}</Txt>
        <View style={styles.actions}>
          <Button label={t('normal.back')} size="lg" full onPress={onClose} />
          <Button label={t('normal.mould')} variant="ghost" full onPress={check} />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md, marginTop: -space.sm },
  tile: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: space.xs, marginTop: space.xs },
});
