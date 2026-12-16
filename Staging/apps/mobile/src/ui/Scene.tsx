import { useEffect, useRef } from 'react';
import { Animated, Easing, Image } from 'react-native';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { SCENE } from './sceneGeometry';

/**
 * The small 3D scenes behind fallback states (rendered by scripts/build-scenes.py): a sprout in a terracotta pot
 * for "nothing here yet", a teak seed tray for an empty garden, a drooping sprout for an error (it perks up
 * while you retry), the sprout under a glass cloche on a walnut plate for a paused account, and a cloud for
 * offline. Error, paused and offline carry a glossy status badge.
 *
 * Motion with a little physics: the scene rises in; the badge drops in on a spring, settles with an overshoot
 * and then bobs gently; the sprout sways; the cloud drifts. On retry the badge hops and turns once while the
 * sprout straightens. Lite mode and Reduce Motion keep everything still.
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
const BADGES = {
  wilted: require('../../assets/scenes/badge-error.png'),
  offline: require('../../assets/scenes/badge-offline.png'),
  paused: require('../../assets/scenes/badge-paused.png'),
} as const;

export function Scene({ kind, width = 150, perk = false }: { kind: SceneKind; width?: number; perk?: boolean }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const height = (width * SCENE.height) / SCENE.width;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const up = useRef(new Animated.Value(perk ? 1 : 0)).current;
  const drop = useRef(new Animated.Value(still ? 1 : 0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const badge = kind === 'wilted' || kind === 'offline' || kind === 'paused' ? BADGES[kind] : null;

  // The badge drops in on a spring after the scene appears, then bobs gently.
  useEffect(() => {
    if (!badge) return;
    if (still) { drop.setValue(1); return; }
    drop.setValue(0);
    const a = Animated.sequence([Animated.delay(300), Animated.spring(drop, { toValue: 1, useNativeDriver: true, tension: 170, friction: 8 })]);
    a.start(({ finished }) => {
      if (!finished) return;
      Animated.loop(Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])).start();
    });
    return () => { a.stop(); bob.stopAnimation(); };
  }, [badge, still, drop, bob]);

  // Retry: the badge hops and turns once.
  useEffect(() => {
    if (!perk || still || !badge) return;
    hop.setValue(0);
    Animated.timing(hop, { toValue: 1, duration: 720, easing: Easing.bezier(0.3, 0, 0.2, 1), useNativeDriver: true }).start();
  }, [perk, still, badge, hop]);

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
  const scale = width / SCENE.width;
  const lift = SCENE.plateLift * scale;
  const lifted = { transform: [{ translateY: -lift }] };
  const badgeSize = SCENE.badge * scale * 1.05;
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
      {kind === 'sprout' || kind === 'wilted' || kind === 'paused' ? <Image source={IMG.pot} style={[layer, kind === 'paused' && lifted]} /> : null}
      {kind === 'sprout' || kind === 'paused' ? (
        <Animated.Image
          source={IMG.sprout}
          style={[layer, { transformOrigin: pivot, transform: [...(kind === 'paused' ? [{ translateY: -lift }] : []), { rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) }] }]}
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
      {badge ? (
        <Animated.Image
          source={badge}
          style={{
            position: 'absolute', width: badgeSize, height: badgeSize, left: width * 0.62, top: height * 0.06,
            opacity: drop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
            transform: [
              { perspective: 400 },
              { translateY: Animated.add(drop.interpolate({ inputRange: [0, 1], outputRange: [-22, 0] }), Animated.add(bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] }), hop.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0, -9, 1, 0] }))) },
              { scale: drop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
              { rotate: drop.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '0deg'] }) },
              { rotateY: hop.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
            ],
          }}
        />
      ) : null}
    </Animated.View>
  );
}

