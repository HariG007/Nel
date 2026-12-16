import { useEffect, useRef } from 'react';
import { Animated, Easing, Image } from 'react-native';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { SCENE } from './sceneGeometry';

/**
 * The small rendered scenes behind fallback states (scripts/build-scenes.py): a sprout in a terracotta pot for
 * "nothing here yet", a teak seed tray for an empty garden, a drooping sprout for an error (it perks up while
 * you retry), a sprout under a glass cloche for a paused account, and a cloud for offline.
 *
 * Quiet motion: the scene rises in once; the sprout sways a little; the cloud drifts. Lite mode and Reduce
 * Motion keep everything still.
 */
export type SceneKind = 'sprout' | 'tray' | 'wilted' | 'paused' | 'offline';

const IMG = {
  pot: require('../../assets/scenes/pot.png'),
  sprout: require('../../assets/scenes/sprout.png'),
  wilted: require('../../assets/scenes/wilted.png'),
  tray: require('../../assets/scenes/tray.png'),
  cloche: require('../../assets/scenes/cloche.png'),
  cloud: require('../../assets/scenes/cloud.png'),
};

export function Scene({ kind, width = 150, perk = false }: { kind: SceneKind; width?: number; perk?: boolean }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const height = (width * SCENE.height) / SCENE.width;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const up = useRef(new Animated.Value(perk ? 1 : 0)).current;

  useEffect(() => {
    if (still) { enter.setValue(1); return; }
    Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [enter, still]);

  useEffect(() => {
    if (still || (kind !== 'sprout' && kind !== 'offline')) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(sway, { toValue: 1, duration: kind === 'offline' ? 3200 : 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(sway, { toValue: -1, duration: kind === 'offline' ? 3200 : 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [kind, still, sway]);

  // A drooping sprout straightens while you retry, and droops again if it did not help.
  useEffect(() => {
    if (kind !== 'wilted') return;
    if (still) { up.setValue(perk ? 1 : 0); return; }
    Animated.spring(up, { toValue: perk ? 1 : 0, useNativeDriver: true, tension: perk ? 140 : 40, friction: perk ? 7 : 12 }).start();
  }, [kind, perk, still, up]);

  const layer = { position: 'absolute' as const, left: 0, top: 0, width, height };
  const pivot = `${(SCENE.stemX / SCENE.width) * 100}% ${(SCENE.stemY / SCENE.height) * 100}%`;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}
    >
      {kind === 'tray' ? <Image source={IMG.tray} style={layer} /> : null}
      {kind === 'offline' ? (
        <Animated.Image
          source={IMG.cloud}
          style={[layer, { transform: [{ translateX: sway.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) }, { translateY: sway.interpolate({ inputRange: [-1, 1], outputRange: [1.5, -1.5] }) }] }]}
        />
      ) : null}
      {kind === 'sprout' || kind === 'wilted' || kind === 'paused' ? <Image source={IMG.pot} style={layer} /> : null}
      {kind === 'sprout' || kind === 'paused' ? (
        <Animated.Image
          source={IMG.sprout}
          style={[layer, { transformOrigin: pivot, transform: [{ rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) }] }]}
        />
      ) : null}
      {kind === 'wilted' ? (
        <>
          <Animated.Image source={IMG.wilted} style={[layer, { opacity: up.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
          <Animated.Image
            source={IMG.sprout}
            style={[layer, {
              transformOrigin: pivot,
              opacity: up.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ scaleY: up.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }, { rotate: up.interpolate({ inputRange: [0, 1], outputRange: ['14deg', '0deg'] }) }],
            }]}
          />
        </>
      ) : null}
      {kind === 'paused' ? <Image source={IMG.cloche} style={layer} /> : null}
    </Animated.View>
  );
}

