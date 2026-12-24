import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, getPlant, radius, shadow, space, type MascotId } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { plantArt } from '../../lib/photos';
import { usePrefs } from '../../state/prefs';
import { Icon, MascotFace, Txt, type IconName } from '../../ui';
import { useStill } from '../../ui/Motion';

/**
 * The welcome slides' art (founder's pick C with B's step 2, 25 Dec 2026), drawn in a 320 x 300 box that the screen
 * scales to fit. Real Nel pieces (a plant card, today's tasks, the characters), never photos of people. Each piece
 * arrives when its slide comes in (`active`), with a short spring and a stagger; Lite mode and Reduce Motion show it
 * in place. Purely decorative: screen readers read the slide's words instead.
 */
export const ART_W = 320;
export const ART_H = 300;

const EASE = Easing.bezier(0.23, 1, 0.32, 1);

/** 0 → 1 once when `active` turns on (and back to 0 when it leaves, so it plays again on return). */
function useArrive(active: boolean, delay = 0): Animated.Value {
  const still = useStill();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { v.setValue(1); return; }
    if (!active) { v.setValue(0); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 620, delay, easing: EASE, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [active, delay, still, v]);
  return v;
}

/** A gentle float up and down, forever (still in Lite mode and Reduce Motion). */
function useBob(period = 3600): Animated.Value {
  const still = useStill();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const l = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, [period, still, v]);
  return v;
}

const rise = (v: Animated.Value, from = 22) => ({
  opacity: v,
  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
});

// ── Slide 1: your plant, growing ─────────────────────────────────────────────────────────────────────────────

export const GrowArt = memo(function GrowArt({ active }: { active: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const card = useArrive(active, 60);
  const chip = useArrive(active, 260);
  const fill = useArrive(active, 420);
  const bob = useBob(3800);
  return (
    <View style={styles.box}>
      <View style={[styles.ghost, { transform: [{ rotate: '-7deg' }] }]} />
      <Animated.View style={[styles.plantCard, rise(card), { transform: [{ translateY: card.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }, { rotate: card.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '0deg'] }) }] }]}>
        <View style={styles.cardTop}>
          <View style={styles.darkPill}><Txt variant="caption" tone="textOnPrimary" fixed>{t('home.dayOf', { n: 5, total: 7 })}</Txt></View>
          <View style={styles.roundBtn}><Icon name="chevron-forward" size={18} tone="text" /></View>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.flex}>
            <Txt variant="h3" fixed numberOfLines={2}>{getPlant('radish').name[locale]}</Txt>
            <View style={styles.track}>
              <Animated.View style={[styles.trackFill, { transform: [{ scaleX: fill.interpolate({ inputRange: [0, 1], outputRange: [0.02, 0.7] }) }] }]} />
            </View>
            <Txt variant="small" tone="textMuted" fixed>{t('onb.w.harvestIn')}</Txt>
          </View>
          <Image source={plantArt('radish')} style={styles.radish} resizeMode="contain" fadeDuration={0} />
        </View>
      </Animated.View>
      <Animated.View style={[styles.streak, { opacity: chip, transform: [{ translateY: Animated.add(chip.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }), bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] })) }, { rotate: '5deg' }] }]}>
        <Icon name="flame" size={20} tone="accent" />
        <View>
          <Txt variant="smallStrong" fixed>{t('onb.w.streak')}</Txt>
          <Txt variant="caption" tone="textMuted" fixed>{t('onb.w.bestYet')}</Txt>
        </View>
      </Animated.View>
    </View>
  );
});

// ── Slide 2: your day, planned (B's step 2 in C's look) ──────────────────────────────────────────────────────

const PLAN_FACES: readonly MascotId[] = ['woman-scarf', 'man-cap', 'hedgehog', 'woman-curls', 'frog'];

function Task({ icon, art, title, sub, tag, tagTone, v, tilt = 0, check }: {
  icon?: IconName; art?: boolean; title: string; sub?: string; tag?: string; tagTone?: 'accent' | 'neutral'; v: Animated.Value; tilt?: number; check?: boolean;
}) {
  return (
    <Animated.View style={[styles.task, check && styles.taskSmall, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }, { rotate: `${tilt}deg` }] }]}>
      {check ? <View style={styles.checkRing} /> : art ? (
        <View style={styles.taskArt}><Image source={plantArt('mustard')} style={styles.taskArtImg} resizeMode="contain" fadeDuration={0} /></View>
      ) : icon ? <View style={styles.taskDot}><Icon name={icon} size={18} tone="accentText" /></View> : null}
      <View style={styles.flex}>
        <Txt variant={check ? 'small' : 'smallStrong'} fixed numberOfLines={1}>{title}</Txt>
        {sub ? <Txt variant="caption" tone="textMuted" fixed numberOfLines={1}>{sub}</Txt> : null}
      </View>
      {tag ? <View style={[styles.tag, tagTone === 'accent' ? styles.tagAccent : styles.tagNeutral]}><Txt variant="caption" tone={tagTone === 'accent' ? 'accentText' : 'textMuted'} fixed>{tag}</Txt></View> : null}
    </Animated.View>
  );
}

export const PlanArt = memo(function PlanArt({ active }: { active: boolean }) {
  const t = useT();
  const a = useArrive(active, 40);
  const b = useArrive(active, 160);
  const c = useArrive(active, 280);
  const f = useArrive(active, 420);
  return (
    <View style={styles.box}>
      <View style={styles.frame} />
      <View style={styles.tasks}>
        <Task art title={t('onb.w.task1')} sub={t('onb.w.task1sub')} tag={t('onb.w.today')} tagTone="accent" v={a} />
        <Task icon="water" title={t('onb.w.task2')} sub={t('onb.w.task2sub')} tag={t('onb.w.care')} tagTone="neutral" v={b} tilt={-1.5} />
        <Task check title={t('onb.w.task3')} v={c} />
      </View>
      <Animated.View style={[styles.faces, rise(f, 14)]}>
        {PLAN_FACES.map((m, i) => (
          <View key={m} style={[styles.face, { width: i === 2 ? 64 : 44, height: i === 2 ? 64 : 44, borderRadius: i === 2 ? 32 : 22, marginTop: i % 2 ? 14 : 0 }]}>
            <MascotFace id={m} size={i === 2 ? 64 : 44} />
          </View>
        ))}
      </Animated.View>
    </View>
  );
});

// ── Slide 3: neighbours cheer ────────────────────────────────────────────────────────────────────────────────

const FAN: ReadonlyArray<{ icon: IconName; bg: string; fg: 'textOnPrimary' | 'text'; angle: number; size: number }> = [
  { icon: 'camera', bg: colors.text, fg: 'textOnPrimary', angle: -150, size: 56 },
  { icon: 'water', bg: colors.accent, fg: 'textOnPrimary', angle: -120, size: 64 },
  { icon: 'heart', bg: colors.fogDeep, fg: 'textOnPrimary', angle: -90, size: 76 },
  { icon: 'trophy', bg: colors.gold, fg: 'textOnPrimary', angle: -60, size: 64 },
  { icon: 'sunny', bg: colors.fogLime, fg: 'text', angle: -30, size: 56 },
];
const HUB = { x: ART_W / 2, y: 268 };
const R = 168;

export const CheerArt = memo(function CheerArt({ active }: { active: boolean }) {
  const vs = [useArrive(active, 40), useArrive(active, 110), useArrive(active, 180), useArrive(active, 250), useArrive(active, 320)];
  const bob = useBob(4200);
  return (
    <View style={styles.box}>
      {FAN.map((f, i) => {
        const rad = (f.angle * Math.PI) / 180;
        const v = vs[i]!;
        return (
          <Animated.View key={`beam${i}`} style={[styles.beam, { left: HUB.x - 14, top: HUB.y, height: R, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }), transform: [{ translateY: -R / 2 }, { rotate: `${f.angle - 90}deg` }, { translateY: R / 2 }] }]}>
            <LinearGradient colors={[colors.fogClear, f.bg]} style={StyleSheet.absoluteFill} />
          </Animated.View>
        );
      })}
      {FAN.map((f, i) => {
        const rad = (f.angle * Math.PI) / 180;
        const x = HUB.x + R * Math.cos(rad) - f.size / 2;
        const y = HUB.y + R * Math.sin(rad) - f.size / 2;
        const v = vs[i]!;
        const dx = HUB.x - (x + f.size / 2);
        const dy = HUB.y - (y + f.size / 2);
        return (
          <Animated.View
            key={f.icon}
            style={[styles.fanDot, {
              left: x, top: y, width: f.size, height: f.size, borderRadius: f.size / 2, backgroundColor: f.bg,
              opacity: v,
              transform: [
                { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dx * 0.6, 0] }) },
                { translateY: Animated.add(v.interpolate({ inputRange: [0, 1], outputRange: [dy * 0.6, 0] }), bob.interpolate({ inputRange: [0, 1], outputRange: [0, i % 2 ? 4 : -4] })) },
                { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
              ],
            }]}
          >
            <Icon name={f.icon} size={Math.round(f.size * 0.42)} tone={f.fg} />
          </Animated.View>
        );
      })}
      <View style={styles.hub} />
    </View>
  );
});

const styles = StyleSheet.create({
  box: { width: ART_W, height: ART_H },
  flex: { flex: 1, minWidth: 0 },
  ghost: { position: 'absolute', left: 30, top: 18, width: 260, height: 196, borderRadius: radius.lg, backgroundColor: colors.fogLight, opacity: 0.38 },
  plantCard: { position: 'absolute', left: 14, top: 20, width: 292, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.raised },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  darkPill: { height: 28, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: colors.primary, justifyContent: 'center' },
  roundBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, marginTop: space.sm },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, marginTop: space.sm, marginBottom: space.xs, overflow: 'hidden' },
  trackFill: { height: 6, width: '100%', borderRadius: 3, backgroundColor: colors.accent, transformOrigin: 'left' },
  radish: { width: 104, height: 118, marginBottom: -space.xs, marginRight: -space.xs },
  streak: { position: 'absolute', right: 18, top: 214, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.surface, ...shadow.raised },
  frame: { position: 'absolute', left: 36, top: 0, width: 248, height: 222, borderTopLeftRadius: 40, borderTopRightRadius: 40, borderWidth: 5, borderBottomWidth: 0, borderColor: colors.fogLight, opacity: 0.7 },
  tasks: { position: 'absolute', left: 0, right: 0, top: 30, alignItems: 'center', gap: space.xs },
  task: { width: 296, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.md + 4, backgroundColor: colors.surface, ...shadow.raised },
  taskSmall: { width: 236, paddingVertical: 10 },
  taskArt: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  taskArtImg: { width: 30, height: 36 },
  taskDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  checkRing: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong },
  tag: { height: 24, paddingHorizontal: 10, borderRadius: radius.pill, justifyContent: 'center' },
  tagAccent: { backgroundColor: colors.accentSoft },
  tagNeutral: { backgroundColor: colors.surfaceMuted },
  faces: { position: 'absolute', left: 0, right: 0, top: 220, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: space.sm },
  face: { overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 3, borderColor: colors.surface, ...shadow.raised },
  beam: { position: 'absolute', width: 28, borderRadius: 14, overflow: 'hidden' },
  fanDot: { position: 'absolute', alignItems: 'center', justifyContent: 'center', ...shadow.raised },
  hub: { position: 'absolute', left: HUB.x - 50, top: HUB.y - 20, width: 100, height: 40, borderRadius: 50, backgroundColor: colors.bg, opacity: 0.9 },
});
