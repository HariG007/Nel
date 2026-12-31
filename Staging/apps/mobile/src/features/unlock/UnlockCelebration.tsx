import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, font, getPlant, radius, shadow, space, type CatalogEntry, type PlantId } from '@nel/shared';
import { useCatalog } from '../../services';
import { useCelebrate } from '../../state/celebrate';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { plantArt, plantTile } from '../../lib/photos';
import { successFeedback, tapFeedback } from '../../lib/haptics';
import { Button, Sprinkle, Txt, useStill } from '../../ui';

/**
 * After an unlock: "Added to your collection" (founder's pick 17, 31 Dec 2026). A see-through splash over the page
 * you were on; the new plant's print drops in, tilted, in front of two prints of plants you already have, which
 * fan out behind it; a NEW tag pops on its corner, confetti goes up from behind it, and the words and buttons
 * follow. Tapping the print gives it a little wiggle and another sprinkle.
 *
 * Built for low-end phones: no blur, transform and opacity only, every animation on the native driver, one short
 * timeline (about 0.7 s), 32 bits of confetti at most, and nothing running once it settles. Lite mode and Reduce
 * Motion show the settled scene at once with no confetti. A screen reader hears what opened; Back closes it.
 *
 * Start goes to the plant's guide; with every slot in use it offers the garden instead, and says why.
 */
export function UnlockCelebration() {
  const req = useCelebrate((s) => s.req);
  if (!req) return null;
  return <Scene key={req.id} plantId={req.plantId} />;
}

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** A soft in-out for the dissolve: it starts gently, so nothing jumps at the tap. */
const EASE_CLOUD = Easing.bezier(0.4, 0, 0.2, 1);
const OUT_MS = 460;

const Scene = memo(function Scene({ plantId }: { plantId: PlantId }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const clear = useCelebrate((s) => s.clear);
  const catalog = useCatalog();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  let name = '';
  try { name = getPlant(plantId).name[locale]; } catch { name = ''; }

  // Two plants you already have stand behind the new one: the ones you opened yourself first, then launch plants.
  const others = useMemo(() => {
    const entries: CatalogEntry[] = catalog.data?.entries ?? [];
    return entries
      .filter((e) => e.state === 'open' && e.plant.id !== plantId)
      .sort((a, b) => Number(b.via === 'earned') - Number(a.via === 'earned'))
      .slice(0, 2)
      .map((e) => e.plant.id);
  }, [catalog.data, plantId]);
  const owned = (catalog.data?.entries ?? []).filter((e) => e.state === 'open' && e.plant.id !== plantId).length + 1;
  const slots = catalog.data?.slots;
  const full = !!slots && slots.used >= slots.total;

  const hero = Math.round(Math.max(150, Math.min(232, width * 0.54)));
  const side = Math.round(hero * 0.74);
  const stageH = Math.round(hero * 1.2 + 64);

  const veil = useRef(new Animated.Value(still ? 1 : 0)).current;
  const drop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const fan = useRef(new Animated.Value(still ? 1 : 0)).current;
  const badge = useRef(new Animated.Value(still ? 1 : 0)).current;
  const words = useRef(new Animated.Value(still ? 1 : 0)).current;
  const acts = useRef(new Animated.Value(still ? 1 : 0)).current;
  const wig = useRef(new Animated.Value(0)).current;
  const [burst, setBurst] = useState(0);
  const leaving = useRef(false);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.(t('unl.cel.a11y', { name }));
    if (still) return undefined;
    const spring = (v: Animated.Value, damping: number, stiffness: number) => Animated.spring(v, { toValue: 1, damping, stiffness, mass: 0.9, useNativeDriver: true });
    const timing = (v: Animated.Value, ms: number) => Animated.timing(v, { toValue: 1, duration: ms, easing: EASE_OUT, useNativeDriver: true });
    const run = Animated.parallel([
      timing(veil, 220),
      Animated.sequence([Animated.delay(60), spring(drop, 13, 170)]),
      Animated.sequence([Animated.delay(170), spring(fan, 16, 150)]),
      Animated.sequence([Animated.delay(380), spring(badge, 10, 240)]),
      Animated.sequence([Animated.delay(300), timing(words, 300)]),
      Animated.sequence([Animated.delay(440), timing(acts, 260)]),
    ]);
    run.start();
    // The print lands at about 0.38 s: the confetti and the one haptic go with it.
    const land = setTimeout(() => { setBurst(1); successFeedback(lite); }, 380);
    return () => { run.stop(); clearTimeout(land); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaving dissolves like a cloud (founder, 31 Dec 2026): the prints and words drift up a little, swell softly and
  // fade, the side prints drift apart, and the veil thins last, so the page comes back through it. ~0.45 s, native.
  const out = useRef(new Animated.Value(0)).current;
  const [gone, setGone] = useState(false);
  const close = (then?: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    setGone(true); // no taps while it dissolves
    const done = () => { clear(); then?.(); };
    if (still) { done(); return; }
    Animated.timing(out, { toValue: 1, duration: OUT_MS, easing: EASE_CLOUD, useNativeDriver: true }).start(() => done());
  };
  const wiggle = () => {
    tapFeedback('light', lite);
    if (still) return;
    wig.setValue(0);
    Animated.sequence([
      Animated.timing(wig, { toValue: 1, duration: 90, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(wig, { toValue: -0.7, duration: 120, easing: EASE_OUT, useNativeDriver: true }),
      Animated.spring(wig, { toValue: 0, damping: 9, stiffness: 260, useNativeDriver: true }),
    ]).start();
    setBurst((b) => b + 1);
  };

  const clamp = { extrapolate: 'clamp' as const };
  const fade = (v: Animated.Value, upTo = 1) => v.interpolate({ inputRange: [0, upTo], outputRange: [0, 1], ...clamp });
  const rise = (v: Animated.Value, px: number) => ({ opacity: fade(v), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [px, 0], ...clamp }) }] });
  // The stage's own width (the page padding is inside the modal), so the prints are truly centred.
  const [stageW, setStageW] = useState(width - space.lg * 2);
  const cx = stageW / 2;
  const heroTop = 24;
  const veilOut = Animated.multiply(veil, out.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0], ...clamp }));
  const cloud = {
    opacity: out.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], ...clamp }),
    transform: [
      { translateY: out.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) },
      { scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) },
    ],
  };
  const spread = out.interpolate({ inputRange: [0, 1], outputRange: [0, 18] });

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
      <Animated.View style={[styles.veil, { opacity: veilOut }]} />
      <Animated.View
        style={[styles.body, { paddingTop: insets.top + space.lg, paddingBottom: Math.max(insets.bottom, space.md) + space.sm }, cloud]}
        pointerEvents={gone ? 'none' : 'box-none'}
        accessibilityViewIsModal
        testID="unlock-celebration"
      >
        {/* The prints and the words sit together in the middle; the buttons stay at the bottom, in thumb reach. */}
        <View style={styles.middle} pointerEvents="box-none">
        <View
          style={[styles.stage, { height: stageH }]}
          pointerEvents="box-none"
          onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== stageW) setStageW(w); }}
        >
          {others.map((id, i) => {
            const dir = i === 0 ? -1 : 1;
            return (
              <Animated.View
                key={id}
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.abs, { left: cx - side / 2, top: heroTop + hero * 0.1, opacity: fade(fan, 0.5), transform: [
                  { translateX: fan.interpolate({ inputRange: [0, 1], outputRange: [0, dir * hero * 0.36] }) },
                  { translateX: Animated.multiply(spread, dir) },
                  { translateY: fan.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
                  { rotate: fan.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${dir * 11}deg`] }) },
                ] }]}
              >
                <Print id={id} w={side} />
              </Animated.View>
            );
          })}
          {burst ? (
            <>
              <Sprinkle key={`l${burst}`} x={cx - hero * 0.25} y={heroTop + hero * 0.35} count={16} reach={burst === 1 ? 120 : 70} duration={burst === 1 ? 1150 : 800} drop={burst === 1 ? 70 : 30} />
              <Sprinkle key={`r${burst}`} x={cx + hero * 0.25} y={heroTop + hero * 0.35} count={16} reach={burst === 1 ? 120 : 70} duration={burst === 1 ? 1150 : 800} drop={burst === 1 ? 70 : 30} />
            </>
          ) : null}
          <Animated.View style={[styles.abs, { left: cx - hero / 2, top: heroTop, opacity: fade(drop, 0.35), transform: [
            { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-64, 0] }) },
            { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
            { rotate: drop.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '-3deg'] }) },
            { rotate: wig.interpolate({ inputRange: [-1, 1], outputRange: ['-4deg', '4deg'] }) },
          ] }]}
          >
            <Pressable onPress={wiggle} accessibilityRole="image" accessibilityLabel={name} testID="celebration-print">
              <Print id={plantId} w={hero} name={name} hand={locale === 'en'} />
            </Pressable>
            <Animated.View style={[styles.badge, { opacity: fade(badge, 0.4), transform: [{ scale: badge.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }, { rotate: '8deg' }] }]} pointerEvents="none">
              <Txt variant="caption" tone="textOnAccent" fixed style={styles.badgeText}>{t('unl.cel.new')}</Txt>
            </Animated.View>
          </Animated.View>
        </View>

        <Animated.View style={[styles.words, rise(words, 12)]}>
          <Txt variant="h2" align="center" accessibilityRole="header">{t('unl.cel.title')}</Txt>
          <Txt tone="textMuted" align="center">{t('unl.cel.sub', { name })}</Txt>
          <Txt variant="small" tone="textMuted" align="center">{full ? t('unl.cel.fullNote') : owned === 1 ? t('unl.cel.countOne') : t('unl.cel.count', { n: owned })}</Txt>
        </Animated.View>
        </View>

        <Animated.View style={[styles.actions, rise(acts, 10)]}>
          {full ? (
            <View testID="celebration-garden"><Button label={t('unl.cel.garden')} full onPress={() => close(() => router.navigate('/garden'))} /></View>
          ) : (
            <View testID="celebration-start"><Button label={t('unl.cel.start', { name })} full onPress={() => close(() => router.push({ pathname: '/start/[plant]', params: { plant: plantId } }))} /></View>
          )}
          <View testID="celebration-later"><Button label={full ? t('unl.cel.done') : t('unl.cel.later')} variant="ghost" full onPress={() => close()} /></View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
});

/** One print: a white border, the plant on its pot's colour, and its name written under it (on the new one). */
const Print = memo(function Print({ id, w, name, hand = false }: { id: PlantId; w: number; name?: string; hand?: boolean }) {
  const pad = Math.round(w * 0.06);
  const tile = w - pad * 2;
  return (
    <View style={[styles.print, { width: w, padding: pad, paddingBottom: name ? Math.round(pad * 0.6) : pad }]}>
      <View style={[styles.tile, { width: tile, height: tile, backgroundColor: plantTile(id) }]}>
        <Image source={plantArt(id)} style={styles.art} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      {name ? (
        <Txt
          variant="bodyStrong"
          align="center"
          numberOfLines={1}
          style={[styles.caption, hand && { fontFamily: font.hand, fontSize: Math.max(16, Math.round(w * 0.09)), fontWeight: 'normal' }]}
        >
          {name}
        </Txt>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  veil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.celebrateVeil },
  body: { flex: 1, paddingHorizontal: space.lg },
  middle: { flex: 1, justifyContent: 'center', gap: space.md },
  stage: {},
  abs: { position: 'absolute' },
  print: { borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.surface, ...shadow.polaroid },
  tile: { borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  art: { width: '88%', height: '88%' },
  caption: { marginTop: space.xs },
  badge: { position: 'absolute', top: -10, right: -14, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.accent },
  badgeText: { letterSpacing: 0.6 },
  words: { gap: space.xs, alignItems: 'center' },
  actions: { gap: space.xs },
});
