import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, space, type SemanticColor } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { Avatar } from './Home';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { PODIUM } from './podiumGeometry';

/**
 * The leaderboard podium (S47): three framed teak blocks with gold, silver and bronze medallions on a walnut
 * plinth, rendered art from scripts/build-podium.py. The first three stand on it: a crown for the leader,
 * medal-coloured rings, names and points.
 *
 * Motion, once per board: the blocks rise from behind the plinth (bronze, silver, then gold), the growers pop
 * in, the crown drops and then floats, points count up, a shine crosses the gold medal and (first visit only)
 * leaves burst from the top. Lite mode and Reduce Motion show the final state at once.
 */

const IMG = {
  1: require('../../assets/podium/block-1.png'),
  2: require('../../assets/podium/block-2.png'),
  3: require('../../assets/podium/block-3.png'),
  plinth: require('../../assets/podium/plinth.png'),
  rays: require('../../assets/podium/rays.png'),
};

type Place = 1 | 2 | 3;
const MEDAL: Record<Place, { ring: SemanticColor; soft: SemanticColor; ink: SemanticColor }> = {
  1: { ring: 'gold', soft: 'goldSoft', ink: 'goldInk' },
  2: { ring: 'silver', soft: 'silverSoft', ink: 'silverInk' },
  3: { ring: 'bronze', soft: 'bronzeSoft', ink: 'bronzeInk' },
};
/** Left to right on the podium: second, first, third. */
const COLUMNS: Place[] = [2, 1, 3];
const PODIUM_W = 3 * PODIUM.blockWidth + 2 * PODIUM.overhang;
/** Room above the tallest block for the crown, the leader's avatar, name and points. */
const HEAD = 150;
const AVATAR = { 1: 64, 2: 52, 3: 52 } as const;

export interface PodiumEntry {
  key: string;
  name: string;
  score: number;
  /** The rank shown on the medallion (ties share a number). */
  rank: number;
  isMe: boolean;
  accessibilityLabel: string;
  onPress?: () => void;
}

export function Podium({ entries, unit, youLabel, emptyLabel, playKey, celebrate = false }: {
  /** First, second and third (null for an empty spot). */
  entries: [PodiumEntry | null, PodiumEntry | null, PodiumEntry | null];
  unit: string;
  youLabel: string;
  emptyLabel: string;
  /** Changing it replays the growers' entrance (another board); the blocks rise only once. */
  playKey: string;
  /** Leaves burst once the podium lands (first visit in a session). */
  celebrate?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const [w, setW] = useState(0);
  const s = w / PODIUM_W;
  const blockW = PODIUM.blockWidth * s;
  const tallest = (PODIUM.top + PODIUM.front[1]) * s;
  const standLine = HEAD + tallest;                                 // where the blocks meet the plinth
  const plinthTop = standLine - (PODIUM.plinthTop - PODIUM.sink) * s;
  const plinthH = (PODIUM.plinthTop + PODIUM.plinthFront + PODIUM.plinthShadow) * s;
  const height = plinthTop + plinthH;

  // ── Motion values ─────────────────────────────────────────────────────────────────────────────────────
  const rise = useRef(COLUMNS.map(() => new Animated.Value(still ? 1 : 0))).current;
  const pop = useRef(COLUMNS.map(() => new Animated.Value(still ? 1 : 0))).current;
  const crown = useRef(new Animated.Value(still ? 1 : 0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(still ? 1 : 0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const [counting, setCounting] = useState(still);
  const [burst, setBurst] = useState(false);
  const risen = useRef(still);

  useEffect(() => {
    if (!w) return;
    if (still) {
      rise.forEach((v) => v.setValue(1)); pop.forEach((v) => v.setValue(1)); crown.setValue(1); glow.setValue(1);
      setCounting(true);
      return;
    }
    const ease = Easing.bezier(0.23, 1, 0.32, 1);
    // Bronze rises first, then silver, then gold.
    const blocks = risen.current ? [] : ([3, 2, 1] as Place[]).map((place, i) => Animated.sequence([
      Animated.delay(i * 110),
      Animated.spring(rise[COLUMNS.indexOf(place)]!, { toValue: 1, useNativeDriver: true, tension: 120, friction: 13 }),
    ]));
    risen.current = true;
    pop.forEach((v) => v.setValue(0)); crown.setValue(0); setCounting(false);
    const lead = blocks.length ? 330 : 0;
    const people = ([3, 2, 1] as Place[]).map((place, i) => Animated.sequence([
      Animated.delay(lead + i * 90),
      Animated.spring(pop[COLUMNS.indexOf(place)]!, { toValue: 1, useNativeDriver: true, tension: 170, friction: 11 }),
    ]));
    const t = setTimeout(() => setCounting(true), lead + 120);
    Animated.parallel([
      Animated.timing(glow, { toValue: 1, duration: 600, easing: ease, useNativeDriver: true }),
      ...blocks,
      ...people,
      Animated.sequence([Animated.delay(lead + 360), Animated.spring(crown, { toValue: 1, useNativeDriver: true, tension: 160, friction: 7 })]),
    ]).start(({ finished }) => { if (finished && celebrate) setBurst(true); });
    return () => clearTimeout(t);
  }, [w, playKey, still]); // eslint-disable-line react-hooks/exhaustive-deps

  // Slow sun rays, a floating crown and a shine across the gold medal now and then.
  useEffect(() => {
    if (still || !w) return;
    const loops = [
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 90_000, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.delay(1200),
        Animated.timing(shine, { toValue: 1, duration: 900, easing: Easing.bezier(0.77, 0, 0.175, 1), useNativeDriver: true }),
        Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(2600),
      ]), { iterations: 4 }),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [still, w, spin, float, shine]);

  const raysSize = w * 1.35;
  const medalR = PODIUM.medalRadius * s;
  return (
    <View style={[styles.wrap, { height: w ? height : HEAD + 200 }]} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} testID="podium">
      {w ? (
        <>
          {/* Warm light and slow rays behind the leader. */}
          <Animated.Image
            source={IMG.rays}
            accessibilityIgnoresInvertColors
            style={{
              position: 'absolute', width: raysSize, height: raysSize, left: (w - raysSize) / 2, top: HEAD - raysSize / 2 - 64,
              opacity: glow,
              transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
            }}
          />
          {/* The blocks rise from behind the plinth. */}
          <View style={[styles.clip, { height: standLine }]} pointerEvents="none">
            {COLUMNS.map((place, col) => {
              const h = (PODIUM.top + PODIUM.front[place]) * s;
              const top = HEAD + (PODIUM.front[1] - PODIUM.front[place]) * s;
              const left = (PODIUM.overhang + col * PODIUM.blockWidth) * s;
              const e = entries[place - 1];
              return (
                <Animated.View
                  key={place}
                  style={{
                    position: 'absolute', left, top, width: blockW, height: h, zIndex: place === 1 ? 2 : 1,
                    transform: [{ translateY: rise[col]!.interpolate({ inputRange: [0, 1], outputRange: [h + 4, 0] }) }],
                  }}
                >
                  <Image source={IMG[place]} style={{ width: blockW, height: h }} accessibilityIgnoresInvertColors />
                  <View style={[styles.medal, { width: medalR * 2, height: medalR * 2, borderRadius: medalR, left: blockW / 2 - medalR, top: (PODIUM.top + PODIUM.medalY) * s - medalR }]}>
                    {place === 1 && !still ? (
                      <Animated.View
                        style={[styles.shine, {
                          width: medalR * 0.7, height: medalR * 3, top: -medalR * 0.5,
                          transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-medalR * 1.4, medalR * 2.6] }) }, { rotate: '22deg' }],
                        }]}
                      >
                        <LinearGradient colors={[colors.stageClear, colors.engraveLight, colors.stageClear]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
                      </Animated.View>
                    ) : null}
                    <Txt
                      variant="h2"
                      fixed
                      tone={MEDAL[place].ink}
                      style={[styles.engraved, { fontSize: Math.round(19 * s + 2), lineHeight: Math.round(24 * s + 2) }]}
                    >
                      {String(e?.rank ?? place)}
                    </Txt>
                  </View>
                </Animated.View>
              );
            })}
          </View>
          <Image
            source={IMG.plinth}
            accessibilityIgnoresInvertColors
            style={{ position: 'absolute', left: 0, top: plinthTop, width: w, height: plinthH }}
          />
          {/* The three on the podium. */}
          {COLUMNS.map((place, col) => {
            const e = entries[place - 1] ?? null;
            const blockTop = HEAD + (PODIUM.front[1] - PODIUM.front[place]) * s;
            const left = (PODIUM.overhang + col * PODIUM.blockWidth) * s;
            const v = pop[col]!;
            return (
              <Animated.View
                key={`p${place}`}
                style={[styles.person, {
                  left, width: blockW, bottom: height - blockTop - PODIUM.top * s * 0.35,
                  opacity: v,
                  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }],
                }]}
              >
                {place === 1 && e ? (
                  <Animated.View
                    style={{
                      zIndex: 2, marginBottom: -12,
                      opacity: crown,
                      transform: [
                        { translateY: Animated.add(crown.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }), float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] })) },
                        { rotate: crown.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) },
                      ],
                    }}
                  >
                    <Icon name="crown" size={36} tone="gold" />
                  </Animated.View>
                ) : null}
                {e ? <Standing e={e} place={place} unit={unit} youLabel={youLabel} counting={counting} /> : <OpenSpot label={emptyLabel} size={AVATAR[place]} />}
              </Animated.View>
            );
          })}
          {burst ? <LeafBurst x={w / 2} y={HEAD - 40} onDone={() => setBurst(false)} /> : null}
        </>
      ) : null}
    </View>
  );
}

function Standing({ e, place, unit, youLabel, counting }: { e: PodiumEntry; place: Place; unit: string; youLabel: string; counting: boolean }) {
  const m = MEDAL[place];
  const size = AVATAR[place];
  return (
    <Pressable
      onPress={e.onPress}
      disabled={!e.onPress}
      accessibilityRole={e.onPress ? 'button' : 'text'}
      accessibilityLabel={e.accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [styles.standing, pressed && styles.pressed]}
    >
      <View style={[styles.ring, { width: size + 8, height: size + 8, borderRadius: (size + 8) / 2, borderColor: colors[m.ring] }]}>
        <Avatar name={e.name} size={size} />
        {e.isMe ? (
          <View style={styles.you}><Txt variant="caption" tone="textOnAccent" fixed>{youLabel}</Txt></View>
        ) : null}
      </View>
      <Txt variant="smallStrong" numberOfLines={1} align="center" style={styles.name}>{e.name}</Txt>
      <View style={[styles.score, { backgroundColor: colors[m.soft] }]}>
        <CountUp value={e.score} run={counting} variant="smallStrong" tone={m.ink} suffix={` ${unit}`} />
      </View>
    </Pressable>
  );
}

function OpenSpot({ label, size }: { label: string; size: number }) {
  return (
    <View style={[styles.standing, styles.openWrap]}>
      <View style={[styles.open, { width: size + 8, height: size + 8, borderRadius: (size + 8) / 2 }]}>
        <Icon name="person-outline" size={22} tone="textFaint" />
      </View>
      <Txt variant="small" tone="textMuted" numberOfLines={1} align="center" style={styles.name}>{label}</Txt>
    </View>
  );
}

/** A number that counts up once when `run` turns true (instantly in Lite mode). */
export function CountUp({ value, run, suffix = '', variant = 'bodyStrong', tone = 'text' }: {
  value: number; run: boolean; suffix?: string; variant?: 'bodyStrong' | 'smallStrong' | 'h3'; tone?: SemanticColor;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const [shown, setShown] = useState(run && (lite || reduceMotion) ? value : 0);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!run) { setShown(0); return; }
    if (lite || reduceMotion || value <= 0) { setShown(value); return; }
    v.setValue(0);
    const id = v.addListener(({ value: x }) => setShown(Math.round(x * value)));
    Animated.timing(v, { toValue: 1, duration: 750, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: false }).start(() => setShown(value));
    return () => { v.removeListener(id); v.stopAnimation(); };
  }, [run, value, lite, reduceMotion, v]);
  return <Txt variant={variant} tone={tone} fixed>{`${shown.toLocaleString('en-IN')}${suffix}`}</Txt>;
}

/** A short burst of leaves and sparkles, once. */
export function LeafBurst({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const done = useRef(onDone);
  done.current = onDone;
  const parts = useMemo(() => Array.from({ length: 16 }, (_, i) => {
    const angle = -Math.PI / 2 + ((i / 15) - 0.5) * Math.PI * 1.15 + (Math.sin(i * 12.9) * 0.12);
    const speed = 70 + ((i * 37) % 50);
    const icon: IconName = i % 4 === 0 ? 'sparkles' : i % 3 === 0 ? 'seedling' : 'leaf';
    const tone: SemanticColor = i % 4 === 0 ? 'gold' : i % 2 ? 'accent' : 'accentText';
    return { dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed, spin: (i % 2 ? 1 : -1) * (160 + (i * 23) % 140), icon, tone, size: 12 + (i % 3) * 3 };
  }), []);
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 1500, easing: Easing.linear, useNativeDriver: true }).start(() => done.current());
  }, [t]);
  const steps = [0, 0.25, 0.5, 0.75, 1];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {parts.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: x - p.size / 2, top: y - p.size / 2,
            opacity: t.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: steps, outputRange: steps.map((k) => p.dx * (1 - (1 - k) ** 2) * 1.2) }) },
              { translateY: t.interpolate({ inputRange: steps, outputRange: steps.map((k) => p.dy * k * 1.4 + 160 * k * k) }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
            ],
          }}
        >
          <Icon name={p.icon} size={p.size} tone={p.tone} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'visible' },
  clip: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  medal: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  shine: { position: 'absolute', left: 0 },
  engraved: { textShadowColor: colors.engraveLight, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 0.5, includeFontPadding: false },
  person: { position: 'absolute', alignItems: 'center', gap: 2 },
  standing: { alignItems: 'center', gap: 4, maxWidth: '100%' },
  pressed: { transform: [{ scale: 0.96 }] },
  ring: { alignItems: 'center', justifyContent: 'center', borderWidth: 3, backgroundColor: colors.surface },
  open: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.surfaceMuted },
  openWrap: { marginBottom: space.sm },
  you: { position: 'absolute', bottom: -6, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.accent },
  name: { maxWidth: '100%', paddingHorizontal: space.xxs, marginTop: 2 },
  score: { paddingHorizontal: space.xs, paddingVertical: 2, borderRadius: radius.pill },
});
