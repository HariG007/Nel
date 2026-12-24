import { memo, useCallback, useEffect, useRef, useState, type ComponentRef, type ComponentType } from 'react';
import { Animated, BackHandler, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, LOCALES, radius, shadow, space, type Locale, type MessageKey } from '@nel/shared';
import { useT } from '../../src/lib/i18n';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import { plantArt } from '../../src/lib/photos';
import { usePrefs } from '../../src/state/prefs';
import { useSession } from '../../src/state/session';
import { ART_H, ART_W, CheerArt, GrowArt, PlanArt } from '../../src/features/onboarding/WelcomeArt';
import { BlurText, Button, ChoiceRow, FogBackground, Icon, Logo, Sheet, SwipeButton, Txt } from '../../src/ui';
import { useStill } from '../../src/ui/Motion';

/** Language names in their own script, the English name under the other two. */
const NAMES: Record<Locale, { label: string; sub?: string }> = {
  en: { label: 'English' },
  ta: { label: 'தமிழ்', sub: 'Tamil' },
  kn: { label: 'ಕನ್ನಡ', sub: 'Kannada' },
};
const SLIDES = [
  { key: 1, Art: GrowArt },
  { key: 2, Art: PlanArt },
  { key: 3, Art: CheerArt },
] as const;
const LAST = SLIDES.length - 1;

/**
 * Welcome (founder's pick C with B's "your day, planned", 25 Dec 2026): three slides on a living green fog, real Nel
 * cards for art, a bold left-aligned title. The language sits top left from the first second, so Tamil and Kannada
 * people never have to read English first; Skip goes straight to sign-in.
 *
 * Swipe between slides or tap Next; the art and the words move at different speeds as you drag (parallax) and each
 * slide's pieces arrive in a stagger. The last slide starts with a swipe, so it is never started by a stray tap.
 * Android Back steps back through the slides. Lite mode and Reduce Motion keep everything still and in place.
 */
export default function WelcomeScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const setLocale = usePrefs((s) => s.setLocale);
  const chooseLanguage = useSession((s) => s.chooseLanguage);
  const still = useStill();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const x = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);
  const shown = useRef(0);
  const [lang, setLang] = useState(false);
  // The pager's own height (the window less any system bars), so each page fills it exactly.
  const [pageH, setPageH] = useState(height);
  const leaving = useRef(false);

  const go = useCallback((i: number) => {
    const to = Math.max(0, Math.min(LAST, i));
    pager.current?.scrollTo({ x: to * width, animated: !still });
    shown.current = to;
    setIndex(to);
  }, [still, width]);

  const start = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    chooseLanguage();
    router.push('/onboarding/phone');
    // Coming back to this screen (Back from sign-in) lets it start again.
    setTimeout(() => { leaving.current = false; }, 800);
  }, [chooseLanguage]);

  // Android Back: one slide back before leaving the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) { go(index - 1); return true; }
      return false;
    });
    return () => sub.remove();
  }, [index, go]);

  const settleAt = useCallback((offset: number) => {
    const i = Math.max(0, Math.min(LAST, Math.round(offset / Math.max(1, width))));
    if (i === shown.current) return;
    shown.current = i;
    selectFeedback(lite);
    setIndex(i);
  }, [lite, width]);
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => settleAt(e.nativeEvent.contentOffset.x);
  // Some platforms (the web) never report the end of a fling: settle when the pager rests on a page.
  useEffect(() => {
    const id = x.addListener(({ value }) => {
      const page = value / Math.max(1, width);
      if (Math.abs(page - Math.round(page)) < 0.01) settleAt(value);
    });
    return () => x.removeListener(id);
  }, [x, width, settleAt]);

  // The art fits the room left between the top bar and the words, never larger than drawn.
  const top = insets.top + 64;
  // Dots 8, gap 16, button 60, gap 16, log in 32, and 24 of air above the dots.
  const bottomH = 156 + Math.max(insets.bottom, space.md);
  const textH = 196;
  const room = Math.max(160, pageH - top - bottomH - textH);
  const scale = Math.min(1, room / ART_H, (width - space.lg * 2) / ART_W);

  return (
    <View style={styles.page}>
      <FogBackground height={Math.round(height * 0.62)} testID="welcome-fog" />

      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        onMomentumScrollEnd={onEnd}
        onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== pageH) setPageH(h); }}
        testID="welcome-pager"
      >
        {SLIDES.map((item, i) => (
          <Slide
            key={item.key}
            n={item.key}
            Art={item.Art}
            active={index === i}
            x={x}
            i={i}
            width={width}
            height={pageH}
            top={top}
            bottom={bottomH}
            artH={Math.round(ART_H * scale)}
            scale={scale}
            still={still}
          />
        ))}
      </Animated.ScrollView>

      <View style={[styles.bar, { top: insets.top + space.xs }]}>
        <Pressable
          onPress={() => { tapFeedback('light', lite); setLang(true); }}
          accessibilityRole="button"
          accessibilityLabel={t('onb.w.langA11y', { name: NAMES[locale].label })}
          hitSlop={8}
          style={({ pressed }) => [styles.glass, pressed && styles.pressed]}
          testID="welcome-lang"
        >
          <Icon name="language-outline" size={16} tone="text" />
          <Txt variant="smallStrong" fixed>{NAMES[locale].label}</Txt>
          <Icon name="chevron-down" size={16} tone="text" />
        </Pressable>
        {index < LAST ? (
          <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={t('onb.w.skip')} hitSlop={8} style={({ pressed }) => [styles.glass, pressed && styles.pressed]} testID="welcome-skip">
            <Txt variant="smallStrong" fixed>{t('onb.w.skip')}</Txt>
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
        <Dots x={x} width={width} label={t('onb.w.slideA11y', { n: index + 1, total: SLIDES.length })} />
        <View style={styles.cta}>
          {index < LAST ? (
            <Button label={t('onb.w.next')} size="lg" full onPress={() => go(index + 1)} />
          ) : (
            <SwipeButton
              label={t('onb.w.start')}
              hint={t('onb.w.startHint')}
              onComplete={start}
              thumb={<Image source={plantArt('mustard', 'thumb')} style={styles.knob} resizeMode="contain" fadeDuration={0} />}
              testID="welcome-start"
            />
          )}
        </View>
        <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={t('onb.w.login')} hitSlop={6} style={styles.login} testID="welcome-login">
          <Txt variant="small" tone="textMuted" align="center">{t('onb.w.login')}</Txt>
        </Pressable>
      </View>

      <Sheet visible={lang} onClose={() => setLang(false)} title={t('onb.lang.title')}>
        <View accessibilityRole="radiogroup" style={styles.langs}>
          {LOCALES.map((l) => (
            <ChoiceRow key={l} label={NAMES[l].label} sub={NAMES[l].sub} script={l} selected={locale === l} onPress={() => setLocale(l)} />
          ))}
        </View>
        <Button label={t('common.done')} full onPress={() => setLang(false)} />
      </Sheet>
    </View>
  );
}

/** One slide: its art (scaled to fit) and its words, each moving at its own speed as the pager is dragged. */
const Slide = memo(function Slide({ n, Art, active, x, i, width, height, top, bottom, artH, scale, still }: {
  n: number; Art: ComponentType<{ active: boolean }>; active: boolean; x: Animated.Value; i: number; width: number; height: number;
  top: number; bottom: number; artH: number; scale: number; still: boolean;
}) {
  const t = useT();
  const range = [(i - 1) * width, i * width, (i + 1) * width];
  const artShift = still ? 0 : x.interpolate({ inputRange: range, outputRange: [width * 0.28, 0, -width * 0.28], extrapolate: 'clamp' });
  const textShift = still ? 0 : x.interpolate({ inputRange: range, outputRange: [width * 0.1, 0, -width * 0.1], extrapolate: 'clamp' });
  const fade = still ? 1 : x.interpolate({ inputRange: range, outputRange: [0, 1, 0], extrapolate: 'clamp' });
  // The words under the title follow once it has come into focus.
  const bodyIn = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { bodyIn.setValue(1); return; }
    if (!active) { bodyIn.setValue(0); return; }
    const a = Animated.timing(bodyIn, { toValue: 1, duration: 560, delay: 520, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [active, still, bodyIn]);
  return (
    <View style={{ width, height, paddingTop: top, paddingBottom: bottom }}>
      <Animated.View style={[styles.art, { opacity: fade, transform: [{ translateX: artShift }] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ width: ART_W * scale, height: artH }}>
          <View style={{ width: ART_W, height: ART_H, transform: [{ translateX: -(ART_W * (1 - scale)) / 2 }, { translateY: -(ART_H * (1 - scale)) / 2 }, { scale }] }}>
            <Art active={active} />
          </View>
        </View>
      </Animated.View>
      <Animated.View style={[styles.words, { opacity: fade, transform: [{ translateX: textShift }] }]}>
        <View style={styles.mark}><Logo height={26} /></View>
        <BlurText text={t(`onb.w.${n}.title` as MessageKey)} active={active} delay={120} />
        <Animated.View style={{ opacity: bodyIn, transform: [{ translateY: bodyIn.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
          <Txt tone="textMuted">{t(`onb.w.${n}.body` as MessageKey)}</Txt>
        </Animated.View>
      </Animated.View>
    </View>
  );
});

/** Three dots with a black pill gliding over the current one as the pager moves (native driver). */
function Dots({ x, width, label }: { x: Animated.Value; width: number; label: string }) {
  const slot = 22;
  return (
    <View style={styles.dots} accessible accessibilityLabel={label}>
      {SLIDES.map((s) => <View key={s.key} style={styles.dotSlot}><View style={styles.dot} /></View>)}
      <Animated.View
        style={[styles.dotOn, { transform: [{ translateX: x.interpolate({ inputRange: [0, LAST * width], outputRange: [0, LAST * (slot + 4)], extrapolate: 'clamp' }) }] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  bar: { position: 'absolute', left: space.lg - space.xxs, right: space.lg - space.xxs, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glass: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.fogSheen, borderWidth: 1, borderColor: colors.fogLight },
  pressed: { opacity: 0.75 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  words: { paddingHorizontal: space.lg, gap: space.xs, justifyContent: 'flex-end' },
  mark: { alignSelf: 'flex-start', marginBottom: space.xxs },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, gap: space.md },
  cta: { minHeight: 60, justifyContent: 'center' },
  knob: { width: 40, height: 44, marginTop: 6 },
  login: { paddingVertical: space.xxs, minHeight: 32, justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 4, height: 8, alignItems: 'center' },
  dotSlot: { width: 22, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.borderStrong },
  dotOn: { position: 'absolute', left: 0, width: 22, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  langs: { gap: 10, marginBottom: space.md },
});
