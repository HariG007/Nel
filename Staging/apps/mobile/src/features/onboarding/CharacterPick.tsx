import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { color as colors, MASCOTS, space, type MascotId, type MessageKey } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { selectFeedback } from '../../lib/haptics';
import { usePrefs } from '../../state/prefs';
import { Icon, MascotFace, Txt } from '../../ui';
import { Pop } from '../../ui/Motion';

const FACE = 60;

/**
 * About you's character (founder, 25 Dec 2026): all nine in one row that scrolls sideways, the chosen one ringed in
 * green with a tick. One tap, nothing to type; it is what others see instead of a photo.
 */
export const CharacterPick = memo(function CharacterPick({ value, onChange }: { value: MascotId; onChange: (m: MascotId) => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Txt variant="smallStrong">{t('onb.char.label')}</Txt>
        <Txt variant="small" tone="textMuted">{t('onb.char.body')}</Txt>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.bleed} accessibilityRole="radiogroup" accessibilityLabel={t('onb.char.label')}>
        {MASCOTS.map((m) => {
          const on = m === value;
          return (
            <Pressable
              key={m}
              onPress={() => { if (!on) { selectFeedback(lite); onChange(m); } }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, selected: on }}
              aria-checked={on}
              accessibilityLabel={t(`mascot.${m}` as MessageKey)}
              testID={`onb-mascot-${m}`}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.face, on && styles.faceOn]}><MascotFace id={m} size={FACE} /></View>
              {on ? <Pop style={styles.tick}><Icon name="checkmark" size={12} tone="textOnPrimary" /></Pop> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  head: { gap: 2 },
  bleed: { marginHorizontal: -space.gutter },
  row: { paddingHorizontal: space.gutter, gap: space.sm, paddingVertical: space.xxs },
  tile: { width: FACE + 8, height: FACE + 8 },
  face: { width: FACE + 8, height: FACE + 8, borderRadius: (FACE + 8) / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.surface },
  faceOn: { borderColor: colors.accent },
  pressed: { opacity: 0.8 },
  tick: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
});
