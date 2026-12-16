import { useEffect, useRef } from 'react';
import { Animated, Easing, Image } from 'react-native';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { SCENE } from './sceneGeometry';

/**
 * The small 3D scenes behind fallback states (rendered by scripts/build-scenes.py): a sprout in a terracotta pot
 * for "nothing here yet", a teak seed tray for an empty garden, a drooping sprout for an error (it perks up
 * while you retry), the sprout under a glass cloche on a walnut plate for a paused account, and a cloud for
 * offline (a small cloud drifting over the pot). Error, paused and offline carry their status as an enamel decal
 * printed on the pot itself, shaded with the clay's own curve and light.
 *
 * Motion with a little physics: the scene rises in; the decal presses onto the pot on a spring; the sprout sways;
 * the cloud drifts. On retry the decal pulses once while the sprout straightens. Lite mode and Reduce Motion keep
 * everything still.
 */
export type SceneKind = 'sprout' | 'tray' | 'wilted' | 'paused' | 'offline';

const IMG = {
  pot: require('../../assets/scenes/pot.png'),
  sprout: require('../../assets/scenes/sprout.png'),
  wilted: require('../../assets/scenes/wilted.png'),
  tray: require('../../assets/scenes/tray.png'),
  plate: require('../../assets/scenes/plate.png'),
  clocheBack: require('../../assets/scenes/cloche-back.png'),
  cloche: require('../../assets/scenes/cloche.png'),
  cloud: require('../../assets/scenes/cloud.png'),
};
/** The status, printed on the pot as an enamel decal (rendered on the pot's own curved, lit surface). */
const DECALS = {
  wilted: require('../../assets/scenes/decal-error.png'),
  offline: require('../../assets/scenes/decal-offline.png'),
  paused: require('../../assets/scenes/decal-paused.png'),
} as const;

export function Scene({ kind, width = 150, perk = false }: { kind: SceneKind; width?: number; perk?: boolean }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const height = (width * SCENE.height) / SCENE.width;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const up = useRef(new Animated.Value(perk ? 1 : 0)).current;
  const press = useRef(new Animated.Value(still ? 1 : 0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const decal = kind === 'wilted' || kind === 'offline' || kind === 'paused' ? DECALS[kind] : null;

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

  // The decal presses onto the pot on a spring once the scene is in.
  useEffect(() => {
    if (!decal) return;
    if (still) { press.setValue(1); return; }
    press.setValue(0);
    const a = Animated.sequence([Animated.delay(320), Animated.spring(press, { toValue: 1, useNativeDriver: true, tension: 190, friction: 9 })]);
    a.start();
    return () => a.stop();
  }, [decal, still, press]);

  // Retry: the decal gives one soft pulse while the sprout straightens.
  useEffect(() => {
    if (!perk || still || !decal) return;
    pulse.setValue(0);
    Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(pulse, { toValue: 0, useNativeDriver: true, tension: 220, friction: 7 }),
    ]).start();
  }, [perk, still, decal, pulse]);

  const layer = { position: 'absolute' as const, left: 0, top: 0, width, height };
  const scale = width / SCENE.width;
  const lift = SCENE.plateLift * scale;
  const lifted = { transform: [{ translateY: -lift }] };
  const decalOrigin = `${(SCENE.decalX / SCENE.width) * 100}% ${(SCENE.decalY / SCENE.height) * 100}%`;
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
      {kind === 'paused' ? (
        <>
          <Image source={IMG.plate} style={layer} />
          <Image source={IMG.clocheBack} style={layer} />
        </>
      ) : null}
      {kind === 'sprout' || kind === 'wilted' || kind === 'paused' || kind === 'offline' ? <Image source={IMG.pot} style={[layer, kind === 'paused' && lifted]} /> : null}
      {decal ? (
        <Animated.Image
          source={decal}
          style={[layer, {
            transformOrigin: decalOrigin,
            opacity: press.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] }),
            transform: [
              ...(kind === 'paused' ? [{ translateY: -lift }] : []),
              { scale: Animated.add(press.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }), pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.09] })) },
            ],
          }]}
        />
      ) : null}
      {kind === 'sprout' || kind === 'paused' || kind === 'offline' ? (
        <Animated.Image
          source={IMG.sprout}
          style={[layer, { transformOrigin: pivot, transform: [...(kind === 'paused' ? [{ translateY: -lift }] : []), { rotate: kind === 'sprout' ? sway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) : '0deg' }] }]}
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

