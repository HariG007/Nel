import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, REVEAL_HOLD_MS, revealFrom, space, type RevealTier, type SemanticColor } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Scene } from './Scene';
import { REVEAL } from './revealGeometry';

/*
 * The rank reveal on the Ranks tab (PRD 28a): for a moment the stage goes dark, a spotlight switches on and
 * starts to glow, and your sprout rises on a pedestal finished for your rank (gold, silver, bronze, jade for
 * the top 10, teak for everyone else) while the number rolls down to your place. Then the board opens.
 *
 * It never holds the tab hostage: the screen decides whether to play it, it waits for your rank only as long
 * as the screen allows, a tap skips it at any moment, and every animation runs on the native driver.
 */

const IMG = {
  spot: require('../../assets/reveal/spot.png'),
  pedestal: {
    gold: require('../../assets/reveal/pedestal-gold.png'),
    silver: require('../../assets/reveal/pedestal-silver.png'),
    bronze: require('../../assets/reveal/pedestal-bronze.png'),
    jade: require('../../assets/reveal/pedestal-jade.png'),
    teak: require('../../assets/reveal/pedestal-teak.png'),
  },
  glow: {
    gold: require('../../assets/reveal/glow-gold.png'),
    silver: require('../../assets/reveal/glow-silver.png'),
    bronze: require('../../assets/reveal/glow-bronze.png'),
    jade: require('../../assets/reveal/glow-jade.png'),
    teak: require('../../assets/reveal/glow-teak.png'),
  },
} as const;

type Finish = keyof typeof IMG.pedestal;

const FINISH: Record<RevealTier, Finish> = { gold: 'gold', silver: 'silver', bronze: 'bronze', top10: 'jade', ranked: 'teak', unranked: 'teak', hidden: 'teak' };
const INK: Record<RevealTier, SemanticColor> = { gold: 'gold', silver: 'silver', bronze: 'bronze', top10: 'accent', ranked: 'revealText', unranked: 'revealText', hidden: 'revealText' };

const OUT = Easing.bezier(0.23, 1, 0.32, 1);
const IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

export interface RevealInfo {
  tier: RevealTier;
  rank: number | null;
  /** Small caps line above the number ("YOUR RANK THIS MONTH"). */
  label: string;
  /** "Bengaluru · December 2026". */
  where: string;
  /** One line under the number ("Top 8% of growers"), or the message when there is no public rank. */
  line: string | null;
  /** For no rank yet or a private place: a short title instead of the number. */
  title?: string;
  accessibilityLabel: string;
}

export function RankReveal({ info, cancelled, onOpening, onDone, tapLabel, findingLabel }: {
  /** Null while the rank is still on its way (the light is on, nothing else yet). */
  info: RevealInfo | null;
  /** The rank could not come in time (slow network, an error): the stage fades away without a word. */
  cancelled: boolean;
  /** The overlay starts to lift: mount the board under it now so it rises as the stage fades. */
  onOpening: () => void;
  onDone: () => void;
  tapLabel: string;
  findingLabel: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const stage = useRef(new Animated.Value(0)).current;       // the dark backdrop and everything on it
  const light = useRef(new Animated.Value(0)).current;       // the spotlight switching on
  const breathe = useRef(new Animated.Value(0)).current;     // the slow glow while it waits and after
  const rise = useRef(new Animated.Value(0)).current;        // pedestal, sprout and glow
  const words = useRef(new Animated.Value(0)).current;       // the number and lines
  const leaving = useRef(new Animated.Value(0)).current;     // 0 → 1 as the stage lifts
  const [risen, setRisen] = useState(false);
  const [finding, setFinding] = useState(false);
  const closing = useRef(false);
  const opened = useRef(onOpening);
  opened.current = onOpening;
  const done = useRef(onDone);
  done.current = onDone;

  const close = (fast: boolean) => {
    if (closing.current) return;
    closing.current = true;
    opened.current();
    Animated.timing(leaving, { toValue: 1, duration: fast ? 220 : 420, easing: OUT, useNativeDriver: true }).start(() => done.current());
  };

  // The stage darkens and the light comes on with a soft flicker, then breathes.
  useEffect(() => {
    Animated.timing(stage, { toValue: 1, duration: 180, easing: OUT, useNativeDriver: true }).start();
    const on = Animated.sequence([
      Animated.delay(140),
      Animated.timing(light, { toValue: 0.7, duration: 90, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(light, { toValue: 0.35, duration: 80, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(light, { toValue: 1, duration: 420, easing: OUT, useNativeDriver: true }),
    ]);
    const glow = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 0, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    on.start();
    glow.start();
    // Only if the wait is noticeable, say what is happening.
    const hint = setTimeout(() => setFinding(true), 450);
    return () => { on.stop(); glow.stop(); clearTimeout(hint); };
  }, [stage, light, breathe]);

  // The rank arrived: the pedestal rises into the light, then the number and words; then it opens by itself.
  useEffect(() => {
    if (!info || closing.current) return;
    setRisen(true);
    const a = Animated.sequence([
      Animated.timing(rise, { toValue: 1, duration: 560, easing: OUT, useNativeDriver: true }),
      Animated.timing(words, { toValue: 1, duration: 380, easing: OUT, useNativeDriver: true }),
    ]);
    a.start();
    const t = setTimeout(() => close(false), 560 + 380 + 700 + REVEAL_HOLD_MS);
    return () => { a.stop(); clearTimeout(t); };
  }, [info]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cancelled) close(true);
  }, [cancelled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Layout: the stage takes the upper part of the screen; the pedestal stands near its bottom.
  const stageH = Math.min(Math.max(winH * 0.6, 340), 540);
  const k = Math.min(1.5, (Math.min(winW, 440) * 0.54) / REVEAL.width);   // pedestal scale
  const pedW = REVEAL.width * k;
  const pedH = REVEAL.height * k;
  const groundY = insets.top + stageH;
  const pedTop = groundY - REVEAL.groundY * k;
  const topY = pedTop + REVEAL.topY * k;
  const sceneW = 160 * k;
  const sceneH = 140 * k;
  const sceneTop = topY - 124 * k;
  const spotScale = groundY / REVEAL.spotHeight;
  const spotW = REVEAL.spotWidth * spotScale * 1.05;
  const glowW = REVEAL.glowWidth * k;
  const glowH = REVEAL.glowHeight * k;
  const glowTop = groundY - 186 * k;
  const tier = info?.tier ?? 'ranked';
  const finish = FINISH[tier];
  const ink = INK[tier];

  const fadeOut = leaving.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const lifted = { transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [22 * k, 0] }) }] };
  const glowOpacity = Animated.multiply(rise, breathe.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }));
  const lightOpacity = Animated.multiply(light, breathe.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }));

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => close(true)}>
      <StatusBar style="light" />
      <Animated.View style={[styles.fill, styles.stage, { opacity: Animated.multiply(stage, fadeOut) }]} testID="rank-reveal">
        <Pressable
          style={styles.fill}
          onPress={() => close(true)}
          accessibilityRole="button"
          accessibilityLabel={info ? info.accessibilityLabel : findingLabel}
          accessibilityHint={tapLabel}
        >
          <Animated.View style={[styles.fill, { transform: [{ scale: leaving.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }] }]}>
            <Animated.Image source={IMG.spot} resizeMode="stretch" style={[styles.abs, { left: (winW - spotW) / 2, top: 0, width: spotW, height: groundY, opacity: lightOpacity }]} />
            {risen ? (
              <>
                <Animated.Image source={IMG.glow[finish]} style={[styles.abs, { left: (winW - glowW) / 2, top: glowTop, width: glowW, height: glowH, opacity: glowOpacity }]} />
                <Animated.View style={[styles.abs, { left: (winW - pedW) / 2, top: pedTop, width: pedW, height: pedH, opacity: rise }, lifted]}>
                  <Image source={IMG.pedestal[finish]} style={{ width: pedW, height: pedH }} />
                </Animated.View>
                <Animated.View style={[styles.abs, { left: (winW - sceneW) / 2, top: sceneTop, opacity: rise }, lifted]}>
                  <Scene kind="sprout" width={sceneW} />
                </Animated.View>
              </>
            ) : null}

            <View style={[styles.words, { top: groundY + space.xl + space.sm, paddingBottom: insets.bottom + space.lg }]}>
              {info ? (
                <Animated.View style={[styles.center, { opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
                  <Txt variant="caption" tone="revealMuted" align="center" style={styles.label}>{info.label}</Txt>
                  {info.rank !== null ? (
                    <RankRoll rank={info.rank} run={risen && !lite} tone={ink} glow={colors[ink]} />
                  ) : (
                    <Txt variant="h1" tone="revealText" align="center">{info.title ?? ''}</Txt>
                  )}
                  <Txt variant="small" tone="revealMuted" align="center">{info.where}</Txt>
                  {info.line ? <Txt variant="bodyStrong" tone={info.rank !== null && tier !== 'ranked' ? ink : 'revealText'} align="center" style={styles.line}>{info.line}</Txt> : null}
                </Animated.View>
              ) : finding ? (
                <Txt variant="small" tone="revealFaint" align="center">{findingLabel}</Txt>
              ) : null}
              <View style={styles.flex} />
              <Txt variant="caption" tone="revealFaint" align="center">{tapLabel}</Txt>
            </View>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

/** The rank rolls down to your place and settles; only whole-number changes re-render. */
function RankRoll({ rank, run, tone, glow }: { rank: number; run: boolean; tone: SemanticColor; glow: string }) {
  const from = revealFrom(rank);
  const [shown, setShown] = useState(run ? from : rank);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) { setShown(rank); return; }
    v.setValue(0);
    let last = from;
    const id = v.addListener(({ value }) => {
      const n = Math.round(from + (rank - from) * value);
      if (n !== last) { last = n; setShown(n); }
    });
    // Starts as the words fade in, so the roll is seen from the top.
    Animated.timing(v, { toValue: 1, duration: 950, delay: 480, easing: IN_OUT, useNativeDriver: false }).start(() => setShown(rank));
    return () => { v.removeListener(id); v.stopAnimation(); };
  }, [rank, run, from, v]);
  return (
    <Txt variant="hero" tone={tone} align="center" fixed style={{ textShadowColor: glow, textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } }}>
      {`#${shown.toLocaleString('en-IN')}`}
    </Txt>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: 'transparent' },
  stage: { backgroundColor: colors.revealBg },
  abs: { position: 'absolute' },
  flex: { flex: 1 },
  center: { alignItems: 'center', gap: 6 },
  words: { position: 'absolute', left: space.gutter, right: space.gutter, bottom: 0, alignItems: 'center' },
  label: { letterSpacing: 1.6 },
  line: { marginTop: space.xs },
});
