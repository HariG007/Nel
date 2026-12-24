import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { color as colors, MASCOTS, radius, space, type MascotId, type MessageKey } from '@nel/shared';
import { failureOf, useSetMascot } from '../../services';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { usePrefs, useToast } from '../../state/prefs';
import { Button, Icon, Mascot, MascotFace, Sheet, Txt } from '../../ui';

type T = ReturnType<typeof useT>;

export const mascotName = (t: T, id: MascotId) => t(`mascot.${id}` as MessageKey);

const PREVIEW = 112, FACE = 64;

/**
 * Change your mascot (S46): the three characters side by side, the one you have ringed. A tap switches at once
 * (everyone sees it on your next post, list or profile) and the large one at the top lets you try it.
 */
export const MascotSheet = memo(function MascotSheet({ visible, current, onClose }: { visible: boolean; current: MascotId; onClose: () => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const set = useSetMascot();
  const pick = (id: MascotId) => {
    if (id === current) return;
    selectFeedback(lite);
    set.mutate(id, { onError: (e) => toast(failureOf(e).message) });
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('mascot.title')}>
      <View style={styles.preview}>
        <View style={styles.previewFrame}>
          <Mascot key={current} id={current} size={PREVIEW} interactive label={t('profile.mascotA11y', { name: mascotName(t, current) })} hint={t('profile.mascotHint')} testID="mascot-preview" />
        </View>
        <Txt variant="small" tone="textMuted" align="center">{t('mascot.body')}</Txt>
      </View>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('mascot.title')}>
        {MASCOTS.map((id) => {
          const on = id === current;
          return (
            <Pressable
              key={id}
              onPress={() => pick(id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              aria-checked={on}
              accessibilityLabel={mascotName(t, id)}
              testID={`mascot-${id}`}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.face, on && styles.faceOn]}>
                <MascotFace id={id} size={FACE} />
              </View>
              {on ? <View style={styles.tick}><Icon name="checkmark" size={12} tone="textOnPrimary" /></View> : null}
              <Txt variant={on ? 'smallStrong' : 'small'} tone={on ? 'text' : 'textMuted'} align="center" numberOfLines={1}>{mascotName(t, id)}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Button label={t('mascot.done')} full onPress={onClose} />
    </Sheet>
  );
});

const styles = StyleSheet.create({
  preview: { alignItems: 'center', gap: space.sm, marginBottom: space.md },
  previewFrame: { width: PREVIEW, height: PREVIEW, borderRadius: PREVIEW / 2, overflow: 'hidden', backgroundColor: colors.bg },
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.md, marginBottom: space.lg },
  tile: { width: 92, alignItems: 'center', gap: space.xs, paddingVertical: space.xxs, borderRadius: radius.md },
  face: { width: FACE + 8, height: FACE + 8, borderRadius: (FACE + 8) / 2, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: colors.bg },
  faceOn: { borderColor: colors.accent },
  tick: {
    position: 'absolute', top: space.xxs + FACE - 10, right: 12, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface,
  },
  pressed: { opacity: 0.8 },
});
