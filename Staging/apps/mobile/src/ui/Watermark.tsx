import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useStill } from './Motion';
import { Txt } from './Text';

const SIZE = 64;
/** How fast the stack climbs, in points a second: slow enough to read as texture, never as movement to follow. */
const SPEED = 22;

/**
 * Onboarding's watermark (founder's pick W3, 26 Dec 2026): the step's word, big and repeated in rows, climbing
 * slowly behind the page like end credits. Ink at 6%, so it is felt more than read; every step has its own word.
 *
 * One block of rows, drawn twice and moved up by exactly its own height in a loop, so it never jumps. It is a
 * single transform on the native thread: no measuring, no re-render, nothing per frame on JavaScript. Lite mode
 * and Reduce Motion hold it still. `height` limits it to the top of a page, where it fades into the page colour;
 * without it, it fills the screen. Hidden from screen readers: it is decoration.
 */
export const Watermark = memo(function Watermark({ word, height, testID }: { word: string; height?: number; testID?: string }) {
  const { width, height: screenH } = useWindowDimensions();
  const locale = usePrefs((s) => s.locale);
  const still = useStill();
  const h = height ?? screenH;
  // Tamil and Kannada need taller lines so their marks are never clipped.
  const lineH = locale === 'en' ? 70 : 88;
  const rows = Math.ceil(h / lineH) + 1;
  const block = rows * lineH;
  // Each row starts well beyond the left edge and runs well beyond the right, so the word fills both sides evenly
  // (founder, 26 Dec 2026: no gap on the right). Enough copies to cover that span, whatever the script.
  const rowW = Math.round(width * 2.4);
  const line = useMemo(() => {
    const clean = word.trim().slice(0, 24) || ' ';
    const perWord = clean.length * SIZE * 0.5 + 24;
    const n = Math.max(3, Math.ceil(rowW / perWord) + 2);
    return Array.from({ length: n }, () => clean).join('   ');
  }, [word, rowW]);
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    y.setValue(0);
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(y, { toValue: -block, duration: Math.round((block / SPEED) * 1000), easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [still, block, y]);

  const rowsEl = (key: string) => (
    <View key={key}>
      {Array.from({ length: rows }, (_, r) => (
        // The row's own box is as wide as the row: a one-line text is never wider than its parent (on web that cap
        // put "…" at the screen's edge), so the cut falls far beyond the right edge, where nobody sees it.
        <View key={r} style={{ width: rowW, height: lineH, overflow: 'hidden', marginLeft: -Math.round(width * 0.7) - (r % 2 ? SIZE * 1.1 : 0) }}>
          <Txt variant="h1" fixed numberOfLines={1} ellipsizeMode="clip" style={[styles.row, { lineHeight: lineH, height: lineH, width: rowW }]}>
            {line}
          </Txt>
        </View>
      ))}
    </View>
  );

  return (
    <View pointerEvents="none" style={[styles.box, { height: h }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <Animated.View style={{ transform: [{ translateY: y }] }}>
        {rowsEl('a')}
        {rowsEl('b')}
      </Animated.View>
      {height ? <LinearGradient colors={[colors.pageClear, colors.bg]} style={[styles.foot, { height: Math.round(h * 0.45) }]} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  row: { fontSize: SIZE, letterSpacing: -2.5, color: colors.watermark },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
