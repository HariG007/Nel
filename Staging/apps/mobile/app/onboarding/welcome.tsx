import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ComponentType } from 'react';
import { Animated, BackHandler, Easing, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, LOCALES, radius, shadow, space, type Locale, type MessageKey } from '@nel/shared';
import { useT } from '../../src/lib/i18n';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import { usePrefs } from '../../src/state/prefs';
import { useSession } from '../../src/state/session';
import { CameraScreen, GardenScreen, HallScreen, SignInPreview, WatchScreen } from '../../src/features/onboarding/welcome/PhoneScreens';
import { Floats, type PhoneBox } from '../../src/features/onboarding/welcome/Floats';
import { BlurText, Button, ChoiceRow, Icon, Logo, PHONE_RATIO, PhoneFrame, SCREEN_W, Sheet, SwipeButton, Txt, Watermark } from '../../src/ui';
import { useStill } from '../../src/ui/Motion';

/** Language names in their own script, the English name under the other two. */
const NAMES: Record<Locale, { label: string; sub?: string }> = {
  en: { label: 'English' },
  ta: { label: 'தமிழ்', sub: 'Tamil' },
  kn: { label: 'ಕನ್ನಡ', sub: 'Kannada' },
};
const PAGES: ReadonlyArray<{ n: number; word: MessageKey; Screen: ComponentType<{ beat: Animated.Value }>; ms: number }> = [
  { n: 1, word: 'onb.wm.grow', Screen: GardenScreen, ms: 1700 },
  { n: 2, word: 'onb.wm.snap', Screen: CameraScreen, ms: 2300 },
  { n: 3, word: 'onb.wm.cheer', Screen: WatchScreen, ms: 2700 },
  { n: 4, word: 'onb.wm.fame', Screen: HallScreen, ms: 1900 },
];
const LAST = PAGES.length - 1;
/** The card sits 8 in from the screen's edges; its corners follow the screen's curve less that inset. */
const INSET = 8;
const CARD_R = 36;
const TILT = 10;
/** The share of the phone tucked behind the card. */
const HIDE = 0.18;
const EO = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Welcome (founder's picks, 26 Dec 2026: the reference's layout, W3 watermark, Glass & Ink swipe). It opens inside
 * the app and zooms out to the phone; the swipe zooms back in, onto sign-in drawn where the real one will be. The app's own
 * beige page; behind it, the page's word rising slowly (Grow, Snap, Cheer, Fame); a real-looking phone showing the
 * real app, hiding exactly 15% of itself behind a white card; small chips floating in front. The card holds the
 * dots, a two-line title, one line, and Continue; the last page ends in a swipe.
 *
 * One scene, never a slideshow: the phone stays and its screen changes. Dragging moves each layer at its own depth
 * (the word slowest, the chips fastest) and turns the phone a little toward where you are going; each page then
 * acts out its promise (`beat`). The swipe sends the card away and grows the phone until it is the app, then
 * sign-in opens with a fade. Everything moves on the native thread (opacity and transforms); nothing re-renders while
 * it plays. Lite mode and Reduce Motion keep the cross-fades and drop the movement. Screen readers get the card:
 * title, line, and a plain Continue or Start button; the phone and chips are decoration.
 */
export default function WelcomeScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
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
  const [cardH, setCardH] = useState(0);
  const [glint, setGlint] = useState(0);
  const leaving = useRef(false);

  const beats = useRef(PAGES.map(() => new Animated.Value(0))).current;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const fin = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;

  // The phone: 74% of the width (founder, 26 Dec 2026: a little bigger), smaller if the card leaves less room, and
  // always the same share of it behind the card.
  const box = useMemo<PhoneBox | null>(() => {
    if (!cardH) return null;
    const cardTop = H - INSET - cardH;
    // HIDE of it sits behind the card (founder, 26 Dec 2026: a little lower, more air under the top bar), and at least
    // 68pt below the status bar on a short screen.
    const room = cardTop - (insets.top + 68);
    const w = Math.max(120, Math.min(W * 0.74, room / (1 - HIDE) / PHONE_RATIO));
    const h = Math.round(w * PHONE_RATIO);
    return { left: Math.round((W - w) / 2), top: Math.round(cardTop + h * HIDE - h), w: Math.round(w), h };
  }, [cardH, H, W, insets.top]);

  // ── Leaving: the card sinks, the phone grows until it is the app, then sign-in fades in ──────────────────────────
  const start = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    chooseLanguage();
    const go = () => router.push('/onboarding/phone');
    if (still) { go(); return; }
    Animated.timing(fin, { toValue: 1, duration: 1050, easing: Easing.bezier(0.6, 0, 0.2, 1), useNativeDriver: true }).start(({ finished }) => { if (finished) go(); });
  }, [chooseLanguage, fin, still]);

  // Back from sign-in: the scene is whole again and can be left again.
  useFocusEffect(useCallback(() => {
    fin.setValue(0);
    leaving.current = false;
  }, [fin]));

  const go = useCallback((i: number) => {
    const to = Math.max(0, Math.min(LAST, i));
    pager.current?.scrollTo({ x: to * W, animated: !still });
    if (to !== shown.current) { shown.current = to; setIndex(to); }
  }, [still, W]);

  // Android Back: one page back before leaving the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) { go(index - 1); return true; }
      return false;
    });
    return () => sub.remove();
  }, [index, go]);

  const settleAt = useCallback((offset: number) => {
    const i = Math.max(0, Math.min(LAST, Math.round(offset / Math.max(1, W))));
    if (i === shown.current) return;
    shown.current = i;
    selectFeedback(lite);
    setIndex(i);
  }, [lite, W]);
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => settleAt(e.nativeEvent.contentOffset.x);
  // Some platforms (the web) never report the end of a fling: settle when the pager rests on a page.
  useEffect(() => {
    const id = x.addListener(({ value }) => {
      const p = value / Math.max(1, W);
      if (Math.abs(p - Math.round(p)) < 0.01) settleAt(value);
    });
    return () => x.removeListener(id);
  }, [x, W, settleAt]);

  // ── Arriving (founder, 26 Dec 2026): it opens inside the app, My Garden filling the screen, then zooms out until it
  // is a phone in your hand, its frame and buttons fading in as it settles; the glass catches the light, and the card
  // slides up under it. The finale is the same move backwards. Only on the way in, before the first page.
  const ready = !!box;
  // The words come into focus once the card has slid up, not while it is still below the screen.
  const [shownCard, setShownCard] = useState(false);
  useEffect(() => {
    if (!ready) return;
    if (still) { setShownCard(true); return; }
    const id = setTimeout(() => setShownCard(true), 1250);
    return () => clearTimeout(id);
  }, [ready, still]);
  useEffect(() => {
    if (!ready) return;
    if (still) { enter.setValue(1); return; }
    enter.setValue(0);
    const a = Animated.timing(enter, { toValue: 1, duration: 1600, delay: 150, easing: Easing.bezier(0.65, 0, 0.2, 1), useNativeDriver: true });
    a.start(({ finished }) => { if (finished) setGlint((g) => g + 1); });
    return () => a.stop();
  }, [ready, still, enter]);

  // The phone's slow float, so it never looks frozen.
  useEffect(() => {
    if (still) { float.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 3600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 3600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, float]);

  // ── Each page acts out its promise once it settles; the others go back to their start ───────────────────────────
  const firstBeat = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (still) { beats.forEach((b) => b.setValue(1)); return; }
    beats.forEach((b, i) => { if (i !== index) { b.stopAnimation(); b.setValue(0); } });
    const b = beats[index]!;
    b.setValue(0);
    // The first page waits for the phone to arrive; later pages start as they settle, with a glint on the glass.
    const delay = firstBeat.current ? 1700 : 260;
    if (!firstBeat.current) setGlint((g) => g + 1);
    firstBeat.current = false;
    const a = Animated.timing(b, { toValue: 1, duration: PAGES[index]!.ms, delay, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [index, ready, still, beats]);

  // The phone turns a little toward where you are going while you drag, and is straight again on each page.
  const tilt = useMemo(() => {
    const input: number[] = [];
    const output: string[] = [];
    PAGES.forEach((_, i) => {
      input.push(i * W);
      output.push('0deg');
      if (i < LAST) { input.push((i + 0.5) * W); output.push(`${-TILT}deg`); }
    });
    return x.interpolate({ inputRange: input, outputRange: output, extrapolate: 'clamp' });
  }, [x, W]);

  // The card is as tall as its tallest page, so it never jumps while you swipe. Each page reports its own height,
  // so a new language or text size (shorter as well as longer) is picked up at once.
  const heights = useRef<number[]>(PAGES.map(() => 0));
  const [textH, setTextH] = useState(0);
  const onText = useCallback((i: number, e: LayoutChangeEvent) => {
    heights.current[i] = Math.ceil(e.nativeEvent.layout.height);
    const max = Math.max(...heights.current);
    setTextH((h) => (h === max ? h : max));
  }, []);
  const cardTop = box ? H - INSET - cardH : H;
  const cover = box ? Math.max(W / box.w, H / box.h) * 1.04 : 1;
  const toCentre = box ? H / 2 - (box.top + box.h / 2) : 0;
  // From a point on the real screen to the phone's design points once the finale has grown it (`cover`, centred).
  const inset = box ? 8.2 * (box.w / 216) : 0;
  const designS = box ? (box.w - 2 * inset) / SCREEN_W : 1;
  const designK = 1 / (designS * cover);
  const toDesign = useCallback((rx: number, ry: number) => (box
    ? { x: ((rx - W / 2) / cover + box.w / 2 - inset) / designS, y: ((ry - H / 2) / cover + box.h / 2 - inset) / designS }
    : { x: 0, y: 0 }), [box, W, H, cover, inset, designS]);
  const cx = W / 2;
  const cy = box ? box.top + box.h * 0.42 : H * 0.36;
  const ringR = box ? box.w * 0.48 : 100;

  return (
    <View style={styles.page}>
      {/* The words, one per page, cross-fading and drifting slower than anything else as you drag. */}
      {PAGES.map((p, i) => {
        const r = [(i - 1) * W, i * W, (i + 1) * W];
        return (
          <Animated.View key={p.n} pointerEvents="none" style={[StyleSheet.absoluteFill, {
            opacity: Animated.multiply(x.interpolate({ inputRange: r, outputRange: [0, 1, 0], extrapolate: 'clamp' }), fin.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' })),
            transform: [{ translateX: x.interpolate({ inputRange: r, outputRange: [W * 0.18, 0, -W * 0.18], extrapolate: 'clamp' }) }],
          }]}>
            <Watermark word={t(p.word)} testID={`welcome-watermark-${i}`} />
          </Animated.View>
        );
      })}

      {/* Soft light and thin rings behind the phone. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(enter.interpolate({ inputRange: [0.55, 1], outputRange: [0, 1], extrapolate: 'clamp' }), fin.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' })) }]}>
        <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="lift" cx={cx} cy={cy} r={ringR * 2.1} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colors.surface} stopOpacity={0.85} />
              <Stop offset="1" stopColor={colors.surface} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={cx} cy={cy} r={ringR * 2.1} fill="url(#lift)" />
          {[1, 1.45, 1.9, 2.35, 2.8].map((k, i) => (
            <Circle key={k} cx={cx} cy={cy} r={ringR * k} fill="none" stroke={colors.ring} strokeOpacity={0.9 - i * 0.15} strokeWidth={1} />
          ))}
        </Svg>
      </Animated.View>

      {box ? (
        <Animated.View
          pointerEvents="none"
          accessible
          accessibilityLabel={t('onb.w.phoneA11y')}
          testID="welcome-phone"
          style={[styles.abs, { left: box.left, top: box.top, width: box.w, height: box.h }, {
            opacity: enter.interpolate({ inputRange: [0, 0.08], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              { translateY: Animated.add(enter.interpolate({ inputRange: [0, 1], outputRange: [toCentre, 0] }), fin.interpolate({ inputRange: [0, 1], outputRange: [0, toCentre] })) },
              { scale: Animated.multiply(enter.interpolate({ inputRange: [0, 0.85, 1], outputRange: [cover, 0.985, 1] }), fin.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1.06, cover] })) },
            ],
          }]}
        >
          <Animated.View style={{ transform: [{ perspective: 1100 }, { rotateY: still ? '0deg' : tilt }] }}>
            <Animated.View style={{ transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
              { perspective: 1100 },
              { rotateY: float.interpolate({ inputRange: [0, 1], outputRange: ['-2.5deg', '2.5deg'] }) },
            ] }}>
              <PhoneFrame width={box.w} glint={glint} frame={Animated.multiply(enter.interpolate({ inputRange: [0.45, 0.85], outputRange: [0, 1], extrapolate: 'clamp' }), fin.interpolate({ inputRange: [0, 0.4, 0.8], outputRange: [1, 1, 0], extrapolate: 'clamp' }))}>
                {PAGES.map((p, i) => {
                  const r = [(i - 1) * W, i * W, (i + 1) * W];
                  return (
                    <Animated.View key={p.n} style={[StyleSheet.absoluteFill, {
                      opacity: x.interpolate({ inputRange: r, outputRange: [0, 1, 0], extrapolate: 'clamp' }),
                      transform: [{ translateX: x.interpolate({ inputRange: r, outputRange: [22, 0, -22], extrapolate: 'clamp' }) }],
                    }]}>
                      <p.Screen beat={beats[i]!} />
                    </Animated.View>
                  );
                })}
                {/* The finale: sign-in appears on the phone's own screen, drawn where the real one will be. */}
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fin.interpolate({ inputRange: [0.3, 0.7], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
                  <SignInPreview at={toDesign} k={designK} top={insets.top} screenW={W} />
                </Animated.View>
              </PhoneFrame>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      ) : null}

      {box ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(enter.interpolate({ inputRange: [0.8, 1], outputRange: [0, 1], extrapolate: 'clamp' }), fin.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' })) }]}>
          {PAGES.map((p, i) => <Floats key={p.n} page={i} beat={beats[i]!} x={x} width={W} box={box} />)}
        </Animated.View>
      ) : null}

      {/* The pager: invisible pages over the scene, so a swipe anywhere above the card moves everything. */}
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
        style={[styles.abs, styles.pager, { height: Math.max(1, cardTop) }]}
        testID="welcome-pager"
      >
        {PAGES.map((p) => <View key={p.n} style={{ width: W, height: Math.max(1, cardTop) }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />)}
      </Animated.ScrollView>

      <Animated.View style={[styles.bar, { top: insets.top + space.xs, opacity: Animated.multiply(enter.interpolate({ inputRange: [0.75, 1], outputRange: [0, 1], extrapolate: 'clamp' }), fin.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' })) }]}>
        <Pressable
          onPress={() => { tapFeedback('light', lite); setLang(true); }}
          accessibilityRole="button"
          accessibilityLabel={t('onb.w.langA11y', { name: NAMES[locale].label })}
          hitSlop={8}
          style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
          testID="welcome-lang"
        >
          <Icon name="language-outline" size={16} tone="text" />
          <Txt variant="smallStrong" fixed>{NAMES[locale].label}</Txt>
          <Icon name="chevron-down" size={16} tone="text" />
        </Pressable>
        <View style={styles.logo} pointerEvents="none"><Logo height={22} variant="wordmark" ground="page" /></View>
        <Pressable
          onPress={start}
          accessibilityRole="button"
          accessibilityLabel={index < LAST ? t('onb.w.skip') : t('onb.w.loginShort')}
          hitSlop={8}
          style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
          testID={index < LAST ? 'welcome-skip' : 'welcome-login'}
        >
          <Txt variant="smallStrong" tone="textMuted" fixed>{index < LAST ? t('onb.w.skip') : t('onb.w.loginShort')}</Txt>
        </Pressable>
      </Animated.View>

      <Animated.View
        onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h > 0 && h !== cardH) setCardH(h); }}
        style={[styles.card, { paddingBottom: Math.max(insets.bottom, 22) }, {
          transform: [{ translateY: Animated.add(
            enter.interpolate({ inputRange: [0, 0.62, 1], outputRange: [cardH + 40, cardH + 40, 0], extrapolate: 'clamp' }),
            fin.interpolate({ inputRange: [0, 0.5], outputRange: [0, cardH + 60], extrapolate: 'clamp' }),
          ) }],
        }]}
        testID="welcome-card"
      >
        <Dots x={x} width={W} label={t('onb.w.slideA11y', { n: index + 1, total: PAGES.length })} />
        <View style={[styles.texts, { height: textH || undefined }]}>
          {PAGES.map((p, i) => (
            <PageText key={p.n} n={p.n} i={i} x={x} width={W} active={shownCard && index === i} onLayout={onText} still={still} />
          ))}
        </View>
        <View style={styles.cta}>
          <Animated.View pointerEvents={index < LAST ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: x.interpolate({ inputRange: [(LAST - 1) * W, (LAST - 0.4) * W], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
            <Button label={t('onb.w.next')} size="lg" full onPress={() => go(index + 1)} />
          </Animated.View>
          <Animated.View pointerEvents={index === LAST ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { opacity: x.interpolate({ inputRange: [(LAST - 0.6) * W, LAST * W], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
            <SwipeButton tone="light" label={t('onb.w.start')} hint={t('onb.w.startHint')} onComplete={start} testID="welcome-start" />
          </Animated.View>
        </View>
      </Animated.View>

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

/** One page's title and line, centred, cross-fading with the drag; the title comes into focus when it settles. */
const PageText = memo(function PageText({ n, i, x, width, active, onLayout, still }: {
  n: number; i: number; x: Animated.Value; width: number; active: boolean; onLayout: (i: number, e: LayoutChangeEvent) => void; still: boolean;
}) {
  const t = useT();
  const r = [(i - 1) * width, i * width, (i + 1) * width];
  const body = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { body.setValue(1); return; }
    if (!active) { body.setValue(0); return; }
    const a = Animated.timing(body, { toValue: 1, duration: 520, delay: 460, easing: EO, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [active, still, body]);
  return (
    <Animated.View
      onLayout={(e) => onLayout(i, e)}
      pointerEvents="none"
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!active}
      style={[styles.text, {
        opacity: x.interpolate({ inputRange: r, outputRange: [0, 1, 0], extrapolate: 'clamp' }),
        transform: [{ translateX: x.interpolate({ inputRange: r, outputRange: [24, 0, -24], extrapolate: 'clamp' }) }],
      }]}
    >
      <BlurText text={t(`onb.w.${n}.title` as MessageKey)} variant="h2" align="center" active={active} delay={80} />
      <Animated.View style={{ opacity: body, transform: [{ translateY: body.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
        <Txt tone="textMuted" align="center">{t(`onb.w.${n}.body` as MessageKey)}</Txt>
      </Animated.View>
    </Animated.View>
  );
});

/** The page dots: a black pill glides over the current one as the pager moves (native driver). */
function Dots({ x, width, label }: { x: Animated.Value; width: number; label: string }) {
  const slot = 18;
  const gap = 4;
  return (
    <View style={styles.dotsWrap}>
      <View style={styles.dots} accessible accessibilityLabel={label}>
        {PAGES.map((p) => <View key={p.n} style={[styles.dotSlot, { width: slot }]}><View style={styles.dot} /></View>)}
        <Animated.View style={[styles.dotOn, { width: slot, transform: [{ translateX: x.interpolate({ inputRange: [0, LAST * width], outputRange: [0, LAST * (slot + gap)], extrapolate: 'clamp' }) }] }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Clipped: pieces parked beside the screen for the next page must never widen it (the web would scroll sideways).
  page: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  abs: { position: 'absolute' },
  pager: { left: 0, right: 0, top: 0 },
  bar: { position: 'absolute', left: space.md, right: space.md, height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.raised },
  logo: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  skip: { height: 36, paddingHorizontal: 10, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  card: { position: 'absolute', left: INSET, right: INSET, bottom: INSET, borderRadius: CARD_R, backgroundColor: colors.surface, paddingTop: 16, paddingHorizontal: 22, ...shadow.card },
  dotsWrap: { alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 4, height: 6, alignItems: 'center' },
  dotSlot: { alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  dotOn: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  texts: { marginTop: 14 },
  text: { position: 'absolute', left: 0, right: 0, top: 0, gap: 7 },
  cta: { height: 60, marginTop: 18 },
  langs: { gap: 10, marginBottom: space.md },
});
