import { memo } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, COLLAGE_MAX, radius, space } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { Button, Icon, Sheet, Txt } from '../../ui';

export interface PickRow { id: string; source: ImageSourcePropType; title: string; sub: string; on: boolean; a11y: string }

/**
 * Choose the post's days (founder, 31 Dec 2026, variant 2 with checkboxes): one row a day, newest first, a checkbox
 * each. The post always shows them oldest first, so there is nothing to drag. At seven the unticked rows rest
 * (say so at the top); the last ticked photo cannot be unticked (a post has one at least). Changes show at once in the
 * fan behind; Done closes.
 */
export const PickSheet = memo(function PickSheet({ visible, rows, count, warn, onToggle, onClose }: {
  visible: boolean; rows: readonly PickRow[]; count: number; warn: 'max' | 'min' | null; onToggle: (id: string) => void; onClose: () => void;
}) {
  const t = useT();
  const full = count >= COLLAGE_MAX;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('sh.pickTitle')}>
      <View style={styles.body}>
        <Txt variant="small" tone={warn ? 'warningText' : 'textMuted'} accessibilityLiveRegion="polite">
          {warn === 'min' ? t('sh.pickMin') : full || warn === 'max' ? t('sh.pickFull', { n: COLLAGE_MAX }) : t('sh.pickHint', { n: COLLAGE_MAX, picked: count })}
        </Txt>
        <View>
          {rows.map((r, i) => {
            const resting = full && !r.on;
            return (
              <Pressable
                key={r.id}
                onPress={() => onToggle(r.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: r.on, disabled: resting }}
                aria-checked={r.on}
                aria-disabled={resting}
                accessibilityLabel={r.a11y}
                testID={`share-pick-${r.id}`}
                style={({ pressed }) => [styles.row, i > 0 && styles.rule, resting && styles.resting, pressed && styles.pressed]}
              >
                <Image source={r.source} style={styles.thumb} accessibilityIgnoresInvertColors />
                <View style={styles.flex}>
                  <Txt variant="bodyStrong" numberOfLines={1}>{r.title}</Txt>
                  <Txt variant="small" tone="textMuted" numberOfLines={1}>{r.sub}</Txt>
                </View>
                <View style={[styles.box, r.on && styles.boxOn]}>
                  {r.on ? <Icon name="checkmark" size={16} tone="textOnPrimary" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Button label={t('sh.pickDone')} full onPress={onClose} />
      </View>
    </Sheet>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { gap: space.sm, paddingBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.xs },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  resting: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  thumb: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
