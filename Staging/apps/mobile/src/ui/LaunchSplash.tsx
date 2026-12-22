import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { color as colors, space } from '@nel/shared';
import { useStill } from './Motion';
import { Scene } from './Scene';
import { Txt } from './Text';
import { Logo } from './Logo';
import { SCENE } from './sceneGeometry';

/*
 * The opening moment, once per cold start (PRD brand): the pot settles, a seed drops into the soil, the sprout
 * pushes up and opens its leaves, and the logo fades in under it. About two seconds, then it lifts away to the app.
 * A tap skips it. Lite mode and Reduce Motion skip it altogether (the caller does not mount it).
 */

const SEED_AT = 160;     // ms: the seed starts to fall
const SEED_MS = 420;     // ms: the fall (gravity: slow at the top, fast at the bottom)
const GROW_AT = SEED_AT + SEED_MS + 40;
const WORD_AT = GROW_AT + 640;
const LIFT_AT = WORD_AT + 900;

export function LaunchSplash({ tagline, onDone }: { tagline: string; onDone: () => void }) {
  const still = useStill();
  const { width: winW } = useWindowDimensions();
  const sceneW = Math.min(220, winW * 0.56);
  const k = sceneW / SCENE.baseWidth;
  const seed = useRef(new Animated.Value(0)).current;   // 0 above, 1 in the soil
  const sink = useRef(new Animated.Value(0)).current;   // the seed settles into the soil and is gone
  const word = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const [gone, setGone] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const leaving = useRef(false);

  const leave = (fast: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(lift, { toValue: 1, duration: fast ? 200 : 380, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start(() => {
      setGone(true);
      done.current();
    });
  };

  useEffect(() => {
    if (still) { done.current(); return; }
    const a = Animated.parallel([
      Animated.sequence([
        Animated.delay(SEED_AT),
        Animated.timing(seed, { toValue: 1, duration: SEED_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(sink, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.sequence([Animated.delay(WORD_AT), Animated.timing(word, { toValue: 1, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true })]),
    ]);
    a.start();
    const t = setTimeout(() => leave(false), LIFT_AT);
    return () => { a.stop(); clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (gone || still) return null;
  // Where the seed lands: the soil at the stem, in the scene's own box.
  const soilX = (SCENE.stemX - SCENE.padX) * k;
  const soilY = SCENE.stemY * k;
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.page, {
        opacity: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [{ scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) }],
      }]}
      testID="launch-splash"
    >
      <Pressable style={styles.center} onPress={() => leave(true)} accessibilityRole="button" accessibilityLabel={`Nel. ${tagline}`}>
        <View style={{ width: sceneW, height: SCENE.baseHeight * k }}>
          <Scene kind="sprout" width={sceneW} grow growDelay={GROW_AT} />
          <Animated.View
            pointerEvents="none"
            style={[styles.seed, {
              left: soilX - 3.5, top: soilY - 6,
              opacity: Animated.multiply(seed.interpolate({ inputRange: [0, 0.08, 1], outputRange: [0, 1, 1] }), sink.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
              transform: [
                { translateY: Animated.add(seed.interpolate({ inputRange: [0, 1], outputRange: [-150 * k, 0] }), sink.interpolate({ inputRange: [0, 1], outputRange: [0, 3] })) },
                { rotate: seed.interpolate({ inputRange: [0, 1], outputRange: ['-35deg', '20deg'] }) },
                { scaleY: sink.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 0.8, 0.6] }) },
              ],
            }]}
          />
        </View>
        <Animated.View style={[styles.words, { opacity: word, transform: [{ translateY: word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
          <Logo height={64} />
          <Txt variant="body" tone="textMuted" align="center">{tagline}</Txt>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.splash, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingBottom: space.xl },
  seed: { position: 'absolute', width: 7, height: 10, borderRadius: 4, backgroundColor: colors.seed },
  words: { alignItems: 'center', gap: space.sm },
});
