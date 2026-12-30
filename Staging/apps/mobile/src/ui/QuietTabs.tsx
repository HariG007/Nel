import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { color as colors, space } from '@nel/shared';
import { Txt } from './Text';
import { useStill } from './Motion';

/**
 * Quiet tabs (founder, 30 Dec 2026): words on one line, the chosen one dark with a short underline that slides to
 * it; the rest muted. No pill, no box. The underline moves on the native driver (position and width as a scale of
 * a fixed bar), and jumps straight there in Lite mode or with Reduce Motion. Each tab is at least 44 tall.
 */
export function QuietTabs<K extends string>({ options, value, onChange, label, fill = false }: {
  options: Array<{ key: K; label: string; testID?: string }>;
  value: K;
  onChange: (k: K) => void;
  label: string;
  /** Equal tabs across the full width (a page's sections); off, tabs sit at their own width from the left (a sort). */
  fill?: boolean;
}) {
  const still = useStill();
  const [spots, setSpots] = useState<Record<string, { x: number; w: number }>>({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const spot = spots[value];
  useEffect(() => {
    if (!spot) return;
    if (still || !placed.current) {
      x.setValue(spot.x); w.setValue(spot.w); placed.current = true;
      return;
    }
    const cfg = { damping: 22, stiffness: 280, mass: 0.8, useNativeDriver: true } as const;
    const a = Animated.parallel([Animated.spring(x, { toValue: spot.x, ...cfg }), Animated.spring(w, { toValue: spot.w, ...cfg })]);
    a.start();
    return () => a.stop();
  }, [spot?.x, spot?.w, still, x, w]);
  const measure = (k: K) => (e: LayoutChangeEvent) => {
    const { x: lx, width } = e.nativeEvent.layout;
    setSpots((s) => (s[k]?.x === lx && s[k]?.w === width ? s : { ...s, [k]: { x: lx, w: width } }));
  };
  return (
    <View style={[styles.bar, fill && styles.barFill]} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onLayout={measure(o.key)}
            onPress={() => { if (!on) onChange(o.key); }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={o.label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.tab, fill && styles.tabFill, pressed && !on && styles.pressed]}
            testID={o.testID}
          >
            <Txt variant={on ? 'bodyStrong' : 'body'} tone={on ? 'text' : 'textMuted'} numberOfLines={1} adjustsFontSizeToFit={fill} minimumFontScale={0.8} align={fill ? 'center' : undefined}>{o.label}</Txt>
          </Pressable>
        );
      })}
      {spot ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.line, { transform: [{ translateX: Animated.add(Animated.add(x, Animated.multiply(w, 0.5)), -50) }, { scaleX: Animated.divide(w, 100) }] }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  barFill: { gap: 0 },
  tab: { minHeight: 44, justifyContent: 'center' },
  tabFill: { flex: 1, alignItems: 'center', paddingHorizontal: space.xs },
  pressed: { opacity: 0.6 },
  // A 100-wide bar, centred on the tab and scaled to its width (scale works on the native driver; width does not).
  line: { position: 'absolute', left: 0, bottom: -1, width: 100, height: 2, borderRadius: 1, backgroundColor: colors.text },
});
