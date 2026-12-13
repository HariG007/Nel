import { Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, shadow, touchTarget } from '@nel/shared';
import { Txt } from './Text';

export interface SegmentedProps<K extends string> {
  options: ReadonlyArray<{ key: K; label: string }>;
  value: K;
  onChange: (k: K) => void;
}

/** Overview / Notes style switch. The selected option sits on a white bubble. */
export function Segmented<K extends string>({ options, value, onChange }: SegmentedProps<K>) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.key)}
            style={[styles.seg, on ? styles.on : null]}
          >
            <Txt variant={on ? 'bodyStrong' : 'small'} tone={on ? 'text' : 'textMuted'} numberOfLines={2} align="center">{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: colors.border, borderRadius: radius.pill, padding: 4 },
  seg: { flex: 1, minHeight: touchTarget - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  on: { backgroundColor: colors.surface, ...shadow.card },
});
