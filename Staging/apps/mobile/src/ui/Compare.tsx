import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Image, StyleSheet, View, type GestureResponderEvent, type ImageSourcePropType } from 'react-native';
import { color as colors, COMPARE_START, radius, sliderAt, space, stepSlider } from '@nel/shared';
import { Txt } from './Text';
import { Icon } from './Icon';

export interface CompareSide { day: number; label: string; source: ImageSourcePropType | null }

/**
 * Day compare slider (PRD 6.5, S17): the earlier day underneath, the later day on top from the divider to the
 * right edge. Drag or tap anywhere on the photo to move the divider; screen readers and keyboards step it 10% at a
 * time. The divider moves on transforms only (no re-render or layout per frame). A side without a picture (Lite
 * mode, photos not loaded) shows a leaf in the page colour instead.
 */
export function CompareSlider({ before, after, label, valueText, onSettle }: {
  before: CompareSide;
  after: CompareSide;
  /** "Compare Day 1 with Day 7". */
  label: string;
  /** Spoken value, from the share of the later day showing (0 to 100). */
  valueText: (pct: number) => string;
  /** Called when a drag ends or a step lands, with the share of the later day showing (0 to 1). */
  onSettle?: (value: number) => void;
}) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const [w, setW] = useState(0);
  const left = useRef(0);
  const value = useRef(COMPARE_START);
  const pos = useRef(new Animated.Value(COMPARE_START)).current;
  const [spoken, setSpoken] = useState(Math.round(COMPARE_START * 100));

  // A new pair starts from the middle again.
  useEffect(() => {
    value.current = COMPARE_START;
    pos.setValue(COMPARE_START);
    setSpoken(Math.round(COMPARE_START * 100));
  }, [before.day, after.day, pos]);

  const move = (pageX: number) => {
    const v = sliderAt(pageX - left.current, w);
    value.current = v;
    pos.setValue(v);
  };
  const settle = () => {
    setSpoken(Math.round(value.current * 100));
    onSettle?.(value.current);
  };
  const grant = (e: GestureResponderEvent) => {
    const pageX = e.nativeEvent.pageX;
    // Measure where the frame starts on screen at the start of each drag (scrolling may have moved it).
    box.current?.measureInWindow((x) => {
      left.current = x;
      move(pageX);
    });
  };
  const step = (dir: 1 | -1) => {
    const v = stepSlider(value.current, dir);
    value.current = v;
    pos.setValue(v);
    settle();
  };

  const x = Animated.multiply(pos, w);
  const negX = Animated.multiply(x, -1);
  return (
    <View
      ref={box}
      onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      style={styles.frame}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={spoken}
      aria-valuetext={valueText(spoken)}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={grant}
      onResponderMove={(e) => move(e.nativeEvent.pageX)}
      onResponderRelease={settle}
      onResponderTerminate={settle}
    >
      <Side side={before} />
      {w > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.top, { transform: [{ translateX: x }] }]}>
          <Animated.View style={[styles.topInner, { width: w, transform: [{ translateX: negX }] }]}>
            <Side side={after} />
          </Animated.View>
        </Animated.View>
      ) : null}
      {w > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.divider, { transform: [{ translateX: x }] }]}>
          <View style={styles.line} />
          <View style={styles.knob}>
            <Icon name="chevron-back" size={16} tone="text" />
            <Icon name="chevron-forward" size={16} tone="text" />
          </View>
        </Animated.View>
      ) : null}
      <View pointerEvents="none" style={[styles.tag, styles.tagLeft]}><Txt variant="smallStrong" tone="onCamera" fixed>{before.label}</Txt></View>
      <View pointerEvents="none" style={[styles.tag, styles.tagRight]}><Txt variant="smallStrong" tone="onCamera" fixed>{after.label}</Txt></View>
    </View>
  );
}

function Side({ side }: { side: CompareSide }) {
  return side.source ? (
    <Image source={side.source} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
  ) : (
    <View style={[StyleSheet.absoluteFill, styles.empty]}><Icon name="leaf" size={40} tone="accentText" /></View>
  );
}

const KNOB = 36;

const styles = StyleSheet.create({
  frame: { aspectRatio: 4 / 5, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  top: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden' },
  topInner: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  divider: { position: 'absolute', top: 0, bottom: 0, left: -KNOB / 2, width: KNOB, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.onCamera },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  tag: { position: 'absolute', bottom: space.sm, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 4 },
  tagLeft: { left: space.sm },
  tagRight: { right: space.sm },
});
