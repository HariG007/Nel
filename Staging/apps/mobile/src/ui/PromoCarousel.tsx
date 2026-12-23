import { memo, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo, Animated, AppState, Image, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions,
  type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { color as colors, radius, space, type SemanticColor } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

/**
 * A row of banners at the top of a page (founder, 24 Dec 2026): deep, story-like cards (the fact look "F3") that
 * swipe sideways and move on by themselves every few seconds, with dots that follow. One may nudge Sprout+; the rest
 * show what the app can do.
 *
 * - The swipe is a native paging scroll; the dots read the scroll position on the native thread.
 * - It moves on its own only while the page is in front, the app is open, nobody is touching it, Reduce Motion and
 *   Lite mode are off and no screen reader is on. A touch pauses it; it resumes a while after.
 * - Each banner is one button: its words are its label.
 */

export type PromoTone = 'green' | 'ink' | 'clay';
export interface PromoSlide {
  key: string;
  tone: PromoTone;
  label: string;
  title: string;
  body: string;
  cta: string;
  /** An illustration peeking in from the bottom right, or a large soft icon. */
  art?: { source: ImageSourcePropType; ratio: number };
  icon?: IconName;
  onPress: () => void;
}

const NATIVE = Platform.OS !== 'web';
const EVERY = 5200;        // ms on each banner
const RESUME = 7000;       // after a touch, wait this long before moving on again
const HEIGHT = 196;
const GAP = space.xs;
const DOT = 6;
const DOT_ON = 18;

const TONE: Record<PromoTone, { spec: SmoothSpec; soft: SemanticColor; mark: SemanticColor }> = {
  green: { spec: { radius: radius.lg, fill: colors.promoGreen }, soft: 'promoGreenSoft', mark: 'promoGreenMark' },
  ink: { spec: { radius: radius.lg, fill: colors.promoInk }, soft: 'promoInkSoft', mark: 'promoInkMark' },
  clay: { spec: { radius: radius.lg, fill: colors.promoClay }, soft: 'promoClaySoft', mark: 'promoClayMark' },
};

export const PromoCarousel = memo(function PromoCarousel({ slides, label, testID }: { slides: readonly PromoSlide[]; label: string; testID?: string }) {
  const { width } = useWindowDimensions();
  const still = useStill();
  const cardW = width - space.gutter * 2;
  const step = cardW + GAP;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const x = useRef(new Animated.Value(0)).current;
  const index = useRef(0);
  const held = useRef(0);   // the time of the last touch
  const [reader, setReader] = useState(false);
  const count = slides.length;

  useEffect(() => {
    let on = true;
    AccessibilityInfo.isScreenReaderEnabled().then((v) => { if (on) setReader(v); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setReader);
    return () => { on = false; sub.remove(); };
  }, []);

  // Moves on by itself only while this page is in front and the app is open.
  useFocusEffect(
    useCallback(() => {
      if (still || reader || count < 2) return undefined;
      let active = AppState.currentState === 'active';
      const sub = AppState.addEventListener('change', (s) => { active = s === 'active'; });
      const id = setInterval(() => {
        if (!active || Date.now() - held.current < RESUME) return;
        const next = (index.current + 1) % count;
        index.current = next;
        scroller.current?.scrollTo({ x: next * step, animated: true });
      }, EVERY);
      return () => { clearInterval(id); sub.remove(); };
    }, [still, reader, count, step]),
  );

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: NATIVE });
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    index.current = Math.max(0, Math.min(count - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
  };
  const touch = () => { held.current = Date.now(); };

  if (!count) return null;
  return (
    <View style={styles.wrap} testID={testID}>
      <Animated.ScrollView
        ref={scroller}
        horizontal
        decelerationRate="fast"
        snapToInterval={step}
        snapToAlignment="start"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={touch}
        onTouchStart={touch}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
        accessibilityLabel={label}
      >
        {slides.map((s) => <Slide key={s.key} slide={s} width={cardW} />)}
      </Animated.ScrollView>
      {count > 1 ? (
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {slides.map((s, i) => {
            const at = [(i - 1) * step, i * step, (i + 1) * step];
            return (
              <View key={s.key} style={styles.dotBox}>
                <Animated.View
                  style={[
                    styles.dot,
                    {
                      opacity: x.interpolate({ inputRange: at, outputRange: [0.28, 1, 0.28], extrapolate: 'clamp' }),
                      transform: [{ scaleX: x.interpolate({ inputRange: at, outputRange: [DOT / DOT_ON, 1, DOT / DOT_ON], extrapolate: 'clamp' }) }],
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
});

const Slide = memo(function Slide({ slide: s, width }: { slide: PromoSlide; width: number }) {
  const tone = TONE[s.tone];
  return (
    <Pressable
      onPress={s.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${s.label}. ${s.title} ${s.body} ${s.cta}`}
      style={({ pressed }) => [styles.slide, smoothBox(tone.spec), { width }, pressed && styles.pressed]}
      testID={`promo-${s.key}`}
    >
      <SmoothFill {...tone.spec} />
      {s.art ? (
        <Image source={s.art.source} style={[styles.art, { height: 156, width: 156 * s.art.ratio }]} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : s.icon ? (
        <View style={styles.mark} pointerEvents="none"><Icon name={s.icon} size={128} tone={tone.mark} /></View>
      ) : null}
      <Txt variant="smallStrong" tone={tone.soft} numberOfLines={1}>{s.label}</Txt>
      <Txt variant="h2" tone="textOnPrimary" numberOfLines={2} style={styles.title}>{s.title}</Txt>
      <Txt variant="small" tone={tone.soft} numberOfLines={2} style={styles.body}>{s.body}</Txt>
      <View style={styles.cta}>
        <Txt variant="smallStrong" numberOfLines={1}>{s.cta}</Txt>
        <Icon name="arrow-forward" size={15} tone="text" />
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { paddingHorizontal: space.gutter, gap: GAP },
  slide: { ...smoothBox(TONE.green.spec), height: HEIGHT, padding: space.md + 2, gap: 4, overflow: 'hidden' },
  pressed: { transform: [{ scale: 0.985 }] },
  title: { marginTop: 2, maxWidth: '78%' },
  body: { maxWidth: '64%' },
  art: { position: 'absolute', right: -14, bottom: -30 },
  mark: { position: 'absolute', right: -18, bottom: -22 },
  cta: {
    position: 'absolute', left: space.md + 2, bottom: space.md, flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  dots: { flexDirection: 'row', justifyContent: 'center' },
  dotBox: { width: DOT_ON, height: DOT, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT_ON, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.text },
});
