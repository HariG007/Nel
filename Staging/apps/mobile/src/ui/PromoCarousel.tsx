import { memo, useCallback, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  Animated, AppState, Image, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions,
  type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { color as colors, radius, space, type SemanticColor } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { useSystemFlag } from '../lib/a11y';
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
  /**
   * An illustration peeking in from the bottom right (width / height as `ratio`), drawn `height` points tall and
   * nudged by `right` and `bottom` past the card's edge; or a large soft icon.
   */
  art?: { source: ImageSourcePropType; ratio: number; height?: number; right?: number; bottom?: number };
  /** A vector drawing in the same corner (BannerArt), nudged by `right` and `bottom` past the card's edge. */
  drawing?: { node: ReactNode; right: number; bottom: number };
  icon?: IconName;
  onPress: () => void;
}

const NATIVE = Platform.OS !== 'web';
const EVERY = 5200;        // ms on each banner
const RESUME = 7000;       // after a touch, wait this long before moving on again
const HEIGHT = 196;
const GAP = space.xs;
// Dots are tiny pills: two round caps and a bar between, moved apart when lit, so the ends stay perfectly round.
const DOT_H = 4;
const DOT_OFF = 6;
const DOT_ON = 16;
const DOT_GAP = 4;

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
  const count = slides.length;
  // An endless row (founder, 24 Dec 2026): a copy of the last banner before the first and of the first after the
  // last. Landing on a copy jumps, unseen, to the real banner, so the row only ever moves forward.
  const loop = count > 1;
  const home = loop ? 1 : 0;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const x = useRef(new Animated.Value(home * step)).current;
  const offset = useRef(home * step);
  const index = useRef(home);   // the place in the row, copies included
  const held = useRef(0);       // the time of the last touch
  const placed = useRef(false);
  // The shared flag: on the web, react-native-web always answers "on", so it reads that as off.
  const reader = useSystemFlag('screenReader');

  /** From a copy, jump to the banner it copies, without animating. */
  const wrap = useCallback(() => {
    if (!loop) return;
    const at = Math.round(offset.current / step);
    const to = at <= 0 ? count : at >= count + 1 ? 1 : at;
    index.current = to;
    if (to !== at) {
      offset.current = to * step;
      scroller.current?.scrollTo({ x: to * step, animated: false });
    }
  }, [loop, count, step]);

  // Moves on by itself only while this page is in front and the app is open.
  useFocusEffect(
    useCallback(() => {
      if (still || reader || !loop) return undefined;
      let active = AppState.currentState === 'active';
      let settle: ReturnType<typeof setTimeout> | undefined;
      const sub = AppState.addEventListener('change', (st) => { active = st === 'active'; });
      const id = setInterval(() => {
        if (!active || Date.now() - held.current < RESUME) return;
        const next = index.current + 1;
        index.current = next;
        scroller.current?.scrollTo({ x: next * step, animated: true });
        // A programmatic scroll sends no end event on every platform: wrap once it has surely landed.
        clearTimeout(settle);
        settle = setTimeout(() => { offset.current = next * step; wrap(); }, 650);
      }, EVERY);
      return () => { clearInterval(id); clearTimeout(settle); sub.remove(); };
    }, [still, reader, loop, step, wrap]),
  );

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
    useNativeDriver: NATIVE,
    listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.x; },
  });
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = e.nativeEvent.contentOffset.x; wrap(); };
  const touch = () => { held.current = Date.now(); };
  // Start on the first real banner (contentOffset is not honoured everywhere, so place it once laid out too).
  const place = () => {
    if (placed.current || !loop) return;
    placed.current = true;
    scroller.current?.scrollTo({ x: home * step, animated: false });
  };

  if (!count) return null;
  const row = loop ? [{ s: slides[count - 1]!, copy: true }, ...slides.map((s) => ({ s, copy: false })), { s: slides[0]!, copy: true }] : slides.map((s) => ({ s, copy: false }));
  // Each dot is lit at its banner and at the copy of it.
  const stops = row.map((_, v) => v * step);
  const realOf = (v: number) => (loop ? (v - 1 + count) % count : v);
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
        contentOffset={{ x: home * step, y: 0 }}
        onLayout={place}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={touch}
        onTouchStart={touch}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
        accessibilityLabel={label}
      >
        {row.map(({ s, copy }, v) => <Slide key={copy ? `copy-${v}` : s.key} slide={s} width={cardW} copy={copy} />)}
      </Animated.ScrollView>
      {loop ? (
        <View style={[styles.dots, { width: (count - 1) * (DOT_OFF + DOT_GAP) + DOT_ON }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {slides.map((s, i) => {
            const lit = (on: number, off: number) => stops.map((_, v) => (realOf(v) === i ? on : off));
            // Where this dot sits when banner `a` is lit: the lit pill pushes the dots after it along, so the gaps stay even.
            const left = stops.map((_, v) => {
              const a = realOf(v);
              return i * (DOT_OFF + DOT_GAP) + (i > a ? DOT_ON - DOT_OFF : 0) + (i === a ? 0 : (DOT_OFF - DOT_ON) / 2);
            });
            const reach = (DOT_ON - DOT_H) / 2;        // how far each cap moves out when lit
            const rest = (DOT_OFF - DOT_H) / 2;
            return (
              <Animated.View
                key={s.key}
                needsOffscreenAlphaCompositing
                style={[styles.dot, { transform: [{ translateX: x.interpolate({ inputRange: stops, outputRange: left, extrapolate: 'clamp' }) }], opacity: x.interpolate({ inputRange: stops, outputRange: lit(0.62, 0.22), extrapolate: 'clamp' }) }]}
              >
                <Animated.View style={[styles.dotBar, { transform: [{ scaleX: x.interpolate({ inputRange: stops, outputRange: lit(1, (DOT_OFF - DOT_H) / (DOT_ON - DOT_H)), extrapolate: 'clamp' }) }] }]} />
                <Animated.View style={[styles.dotCap, { transform: [{ translateX: x.interpolate({ inputRange: stops, outputRange: lit(-reach, -rest), extrapolate: 'clamp' }) }] }]} />
                <Animated.View style={[styles.dotCap, { transform: [{ translateX: x.interpolate({ inputRange: stops, outputRange: lit(reach, rest), extrapolate: 'clamp' }) }] }]} />
              </Animated.View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
});

const Slide = memo(function Slide({ slide: s, width, copy }: { slide: PromoSlide; width: number; copy: boolean }) {
  const tone = TONE[s.tone];
  return (
    <Pressable
      onPress={s.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${s.label}. ${s.title} ${s.body} ${s.cta}`}
      style={({ pressed }) => [styles.slide, smoothBox(tone.spec), { width }, pressed && styles.pressed]}
      testID={copy ? undefined : `promo-${s.key}`}
      // A copy at either end of the endless row is not read out twice.
      accessibilityElementsHidden={copy}
      importantForAccessibility={copy ? 'no-hide-descendants' : 'auto'}
      focusable={!copy}
    >
      <SmoothFill {...tone.spec} />
      {s.art ? (
        <Image
          source={s.art.source}
          style={[styles.art, { height: s.art.height ?? 156, width: (s.art.height ?? 156) * s.art.ratio, right: s.art.right ?? -14, bottom: s.art.bottom ?? -30 }]}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      ) : s.drawing ? (
        <View style={[styles.art, { right: s.drawing.right, bottom: s.drawing.bottom }]} pointerEvents="none">{s.drawing.node}</View>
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
  body: { maxWidth: '60%' },
  art: { position: 'absolute' },
  mark: { position: 'absolute', right: -18, bottom: -22 },
  cta: {
    position: 'absolute', left: space.md + 2, bottom: space.md, flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  dots: { alignSelf: 'center', height: 8 },
  dot: { position: 'absolute', left: 0, top: (8 - DOT_H) / 2, width: DOT_ON, height: DOT_H, alignItems: 'center', justifyContent: 'center' },
  dotBar: { position: 'absolute', width: DOT_ON - DOT_H, height: DOT_H, backgroundColor: colors.textMuted },
  dotCap: { position: 'absolute', width: DOT_H, height: DOT_H, borderRadius: DOT_H / 2, backgroundColor: colors.textMuted },
});
