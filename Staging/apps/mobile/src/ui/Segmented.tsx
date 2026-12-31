import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, shadow, touchTarget } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { Txt } from './Text';

export interface SegmentedProps<K extends string> {
  options: ReadonlyArray<{ key: K; label: string }>;
  value: K;
  onChange: (k: K) => void;
}

/**
 * Two-to-four way toggle. A white bubble glides under the selected option with a soft spring
 * (native thread); Lite mode moves it instantly.
 */
export function Segmented<K extends string>({ options, value, onChange }: SegmentedProps<K>) {
  const lite = usePrefs((s) => s.lite);
  const [w, setW] = useState(0);
  // A value that is none of the options (the grower's own pick) shows no bubble.
  const found = options.findIndex((o) => o.key === value);
  const index = Math.max(0, found);
  const segW = options.length > 0 && w > 0 ? (w - PAD * 2) / options.length : 0;
  const x = useRef(new Animated.Value(0)).current;
  const first = useRef(true);

  useEffect(() => {
    if (segW <= 0) return;
    const to = index * segW;
    if (lite || first.current) {
      x.setValue(to);
      first.current = false;
    } else {
      Animated.spring(x, { toValue: to, useNativeDriver: true, speed: 18, bounciness: 4 }).start();
    }
  }, [index, segW, lite, x]);

  return (
    <View style={styles.track} accessibilityRole="tablist" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {segW > 0 && found >= 0 ? (
        <Animated.View pointerEvents="none" style={[styles.bubble, { width: segW, transform: [{ translateX: x }] }]} />
      ) : null}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={o.label}
            onPress={() => {
              if (on) return;
              tapFeedback('light', lite);
              onChange(o.key);
            }}
            style={({ pressed }) => [styles.seg, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Txt variant={on ? 'bodyStrong' : 'body'} tone={on ? 'text' : 'textMuted'} numberOfLines={2} align="center">{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const PAD = 4;

const styles = StyleSheet.create({
  track: { flexDirection: 'row', backgroundColor: colors.border, borderRadius: radius.pill, padding: PAD },
  bubble: { position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.raised },
  seg: { flex: 1, minHeight: touchTarget - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
