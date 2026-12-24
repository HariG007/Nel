import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { CHEER_EMOJI, CHEER_REACTIONS, color as colors, getPlant, radius, shadow, space, type CheerReaction, type MascotId } from '@nel/shared';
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

// ── Slide 3: your cheers add up (founder's pick L7, 25 Dec 2026) ────────────────────────────────────────────
//
// A real Watch post (Krishna's radish, Chidambaram) acts out the cheer gestures: a double-tap on the photo, then a
// hold on the cheer button, a slide to Sunshine and a release. The cheer flies down to the row of cheerers, you join
// it, and the card under the post counts one cheer closer to the month's top 3 watchers.
//
// One timeline, built once per play from parallel tracks that each wait for their moment, and run on the native
// thread: opacity and transforms only, no state, no re-render while it plays. Changing words cross-fade between two
// prepared lines, and the progress ring cross-fades between two prepared arcs, so nothing is measured or drawn per
// frame. It replays while the slide stays in view, stops the moment the slide leaves or the screen unmounts, and
// starts again from the top on return. Lite mode and Reduce Motion show the finished picture, still.

const POST = { x: 24, w: 272, pad: 12 };
const PHOTO = { top: 54, h: 128 };
const PHOTO_W = POST.w - POST.pad * 2;
const BTN = 40;
const TRAY_ITEM = 30;
const TRAY_GAP = 4;
const TRAY_PAD = 8;
const TRAY_W = CHEER_REACTIONS.length * TRAY_ITEM + (CHEER_REACTIONS.length - 1) * TRAY_GAP + TRAY_PAD * 2;
const TRAY_H = TRAY_ITEM + 12;
const TRAY = { left: POST.pad + PHOTO_W - 8 - TRAY_W, top: PHOTO.top + PHOTO.h - 56 - TRAY_H };
const PICK: CheerReaction = 'sunshine';
const PICK_I = Math.max(0, CHEER_REACTIONS.indexOf(PICK));
const FOOT_TOP = PHOTO.top + PHOTO.h + 10;
const FACE = 22;
const CHEERERS: readonly MascotId[] = ['man-cap', 'bunny', 'frog'];
const GOAL_TOP = 238;
const RING = 34;
const RING_R = 14;
const RING_C = 2 * Math.PI * RING_R;

// Points the finger and the flying cheer travel between, in the art box.
const AT = {
  photo: { x: POST.x + POST.pad + PHOTO_W / 2, y: PHOTO.top + PHOTO.h / 2 },
  button: { x: POST.x + POST.pad + PHOTO_W - 10 - BTN / 2, y: PHOTO.top + PHOTO.h - 10 - BTN / 2 },
  pick: { x: POST.x + TRAY.left + TRAY_PAD + TRAY_ITEM / 2 + PICK_I * (TRAY_ITEM + TRAY_GAP), y: TRAY.top + TRAY_H / 2 },
  foot: { x: POST.x + POST.pad + CHEERERS.length * (FACE - 8) + FACE / 2, y: FOOT_TOP + FACE / 2 },
};

// When each beat starts (ms from the post's arrival), and how long a play lasts before it starts over.
const BEAT = { finger: 1000, tap1: 1250, tap2: 1450, burst: 1520, toButton: 2350, press: 2850, tray: 3020, toPick: 3700, pick: 4050, release: 4600, joined: 5250, goal: 5700, reset: 7900 };
const LOOP_MS = 8600;
const OUT = Easing.bezier(0.22, 1, 0.36, 1);
const MOVE = Easing.bezier(0.45, 0, 0.2, 1);
const POP = Easing.bezier(0.34, 1.56, 0.64, 1);

const at = (ms: number, a: Animated.CompositeAnimation) => Animated.sequence([Animated.delay(ms), a]);
const to = (v: Animated.Value, value: number, duration: number, easing = OUT) => Animated.timing(v, { toValue: value, duration, easing, useNativeDriver: true });
const blink = (v: Animated.Value) => Animated.sequence([to(v, 0.8, 90), to(v, 1, 110)]);

export const CheerArt = memo(function CheerArt({ active }: { active: boolean }) {
  const t = useT();
  const still = useStill();
  const card = useArrive(active, 40);
  const goal = useArrive(active, 260);
  // Every moving part, made once. `end` is the finished picture (what Lite mode and Reduce Motion show).
  const v = useRef<Record<'fx' | 'fy' | 'fo' | 'fs' | 'burst' | 'press' | 'tray' | 'pick' | 'fly' | 'joined' | 'step', Animated.Value> | null>(null);
  if (!v.current) {
    const n = (x: number) => new Animated.Value(x);
    v.current = { fx: n(AT.photo.x), fy: n(AT.photo.y), fo: n(0), fs: n(1), burst: n(0), press: n(0), tray: n(0), pick: n(0), fly: n(0), joined: n(still ? 1 : 0), step: n(still ? 1 : 0) };
  }
  const m = v.current;

  useEffect(() => {
    const end = (on: boolean) => {
      m.fo.setValue(0); m.fs.setValue(1); m.burst.setValue(0); m.press.setValue(0); m.tray.setValue(0); m.pick.setValue(0); m.fly.setValue(0);
      m.joined.setValue(on ? 1 : 0); m.step.setValue(on ? 1 : 0);
      m.fx.setValue(AT.photo.x); m.fy.setValue(AT.photo.y);
    };
    if (still) { end(true); return; }
    end(false);
    if (!active) return;
    let run: Animated.CompositeAnimation | null = null;
    let alive = true;
    const play = () => {
      end(false);
      run = Animated.parallel([
        // Double-tap the photo: a Mist cheer blooms in the middle.
        at(BEAT.finger, Animated.parallel([to(m.fo, 1, 220), Animated.sequence([Animated.timing(m.fs, { toValue: 1.25, duration: 0, useNativeDriver: true }), to(m.fs, 1, 220)])])),
        at(BEAT.tap1, blink(m.fs)),
        at(BEAT.tap2, blink(m.fs)),
        at(BEAT.burst, Animated.sequence([to(m.burst, 1, 380, POP), Animated.delay(220), to(m.burst, 2, 420)])),
        // Over to the cheer button, and hold: the tray opens.
        at(BEAT.toButton, Animated.parallel([to(m.fx, AT.button.x, 480, MOVE), to(m.fy, AT.button.y, 480, MOVE)])),
        at(BEAT.press, Animated.parallel([to(m.fs, 0.8, 160), to(m.press, 1, 160)])),
        at(BEAT.tray, to(m.tray, 1, 520, OUT)),
        // Slide to Sunshine; it grows under the finger.
        at(BEAT.toPick, Animated.parallel([to(m.fx, AT.pick.x, 380), to(m.fy, AT.pick.y, 380)])),
        at(BEAT.pick, to(m.pick, 1, 240, POP)),
        // Let go: the tray closes, the cheer flies down to the cheerers.
        at(BEAT.release, Animated.parallel([to(m.fo, 0, 200), to(m.fs, 1, 200), to(m.tray, 0, 240), to(m.press, 0, 320, POP), to(m.fly, 1, 680, MOVE)])),
        at(BEAT.joined, to(m.joined, 1, 420, POP)),
        // One cheer closer to the top 3.
        at(BEAT.goal, to(m.step, 1, 520)),
        // Quietly back to the start before the next play.
        at(BEAT.reset, Animated.parallel([to(m.joined, 0, 360), to(m.step, 0, 360), to(m.pick, 0, 1)])),
      ]);
      run.start(({ finished }) => {
        if (!finished || !alive) return;
        run = Animated.delay(LOOP_MS - BEAT.reset - 360);
        run.start(({ finished: f }) => { if (f && alive) play(); });
      });
    };
    play();
    return () => { alive = false; run?.stop(); };
  }, [active, still, m]);

  const burst = { opacity: m.burst.interpolate({ inputRange: [0, 0.3, 1, 2], outputRange: [0, 1, 1, 0] }), transform: [{ scale: m.burst.interpolate({ inputRange: [0, 1, 2], outputRange: [0.4, 1, 1.06] }) }, { translateY: m.burst.interpolate({ inputRange: [0, 1, 2], outputRange: [6, 0, -14] }) }] };
  const flyX = m.fly.interpolate({ inputRange: [0, 0.4, 1], outputRange: [AT.pick.x, AT.pick.x - 50, AT.foot.x] });
  const flyY = m.fly.interpolate({ inputRange: [0, 0.4, 1], outputRange: [AT.pick.y, AT.pick.y - 26, AT.foot.y] });
  const fade = (x: Animated.Value, on: boolean) => ({ opacity: x.interpolate({ inputRange: [0, 1], outputRange: on ? [0, 1] : [1, 0] }) });
  const swap = (x: Animated.Value, on: boolean) => ({ ...fade(x, on), transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: on ? [5, 0] : [0, -5] }) }] });

  return (
    <View style={styles.box}>
      <Animated.View style={[styles.post, rise(card, 24)]}>
        <View style={styles.postHead}>
          <View style={styles.headFace}><MascotFace id="man-beard" size={32} /></View>
          <View style={styles.flex}>
            <Txt variant="smallStrong" fixed numberOfLines={1}>{t('onb.w.cheerName')}</Txt>
            <Txt variant="caption" tone="textMuted" fixed numberOfLines={1}>{t('onb.w.cheerSub')}</Txt>
          </View>
        </View>
        <View style={styles.photo}>
          <LinearGradient colors={[colors.fogLight, colors.accentSoft]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <Image source={plantArt('radish')} style={styles.photoPlant} resizeMode="contain" fadeDuration={0} />
          <Animated.View pointerEvents="none" style={[styles.burst, burst]}><Text allowFontScaling={false} style={styles.burstEmoji}>{CHEER_EMOJI.mist}</Text></Animated.View>
          <Animated.View style={[styles.cheerBtn, { transform: [{ scale: m.press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }]}>
            <Animated.Text allowFontScaling={false} style={[styles.btnEmoji, fade(m.joined, false)]}>{CHEER_EMOJI.mist}</Animated.Text>
            <Animated.Text allowFontScaling={false} style={[styles.btnEmoji, styles.layer, fade(m.joined, true), { transform: [{ scale: m.joined.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>{CHEER_EMOJI[PICK]}</Animated.Text>
          </Animated.View>
        </View>
        <View style={styles.foot}>
          <View style={styles.cheerers}>
            {CHEERERS.map((id, i) => (
              <View key={id} style={[styles.footFace, i > 0 && styles.overlap]}><MascotFace id={id} size={FACE - 4} /></View>
            ))}
            <Animated.View style={[styles.footFace, styles.overlap, { opacity: m.joined, transform: [{ scale: m.joined.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}><MascotFace id="hedgehog" size={FACE - 4} /></Animated.View>
          </View>
          {/* The words sit beside the cheerers, and move over when you join them. */}
          <Animated.View style={[styles.flex, { transform: [{ translateX: m.joined.interpolate({ inputRange: [0, 1], outputRange: [-(FACE - 8), 0] }) }] }]}>
            <Animated.View style={swap(m.joined, false)}><Txt variant="caption" tone="textMuted" fixed numberOfLines={1}>{t('onb.w.cheered', { count: 23 })}</Txt></Animated.View>
            <Animated.View style={[styles.layer, swap(m.joined, true)]}><Txt variant="caption" tone="textMuted" fixed numberOfLines={1}>{t('onb.w.cheeredYou', { count: 23 })}</Txt></Animated.View>
          </Animated.View>
        </View>
        {/* The tray, over the photo; each cheer rises a beat after the one before. */}
        <Animated.View pointerEvents="none" style={[styles.tray, { opacity: m.tray, transform: [{ translateY: m.tray.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }, { scale: m.tray.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }]}>
          {CHEER_REACTIONS.map((k, i) => {
            const from = Math.min(0.6, i * 0.12);
            const item = m.tray.interpolate({ inputRange: [from, from + 0.4], outputRange: [0, 1], extrapolate: 'clamp' });
            const grow = k === PICK ? m.pick.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) : 1;
            return (
              <Animated.View key={k} style={[styles.trayItem, { opacity: item, transform: [{ translateY: item.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }, { scale: grow }] }]}>
                <Text allowFontScaling={false} style={styles.trayEmoji}>{CHEER_EMOJI[k]}</Text>
              </Animated.View>
            );
          })}
        </Animated.View>
      </Animated.View>

      <Animated.View style={[styles.goal, rise(goal, 16), { transform: [{ translateY: goal.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { scale: m.step.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.04, 1] }) }] }]}>
        <View style={styles.ring}>
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={colors.border} strokeWidth={4} fill="none" />
          </Svg>
          <Animated.View style={[StyleSheet.absoluteFill, fade(m.step, false)]}><Arc share={0.68} /></Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, fade(m.step, true)]}><Arc share={0.72} /></Animated.View>
          <Icon name="trophy" size={15} tone="gold" />
        </View>
        <View style={styles.flex}>
          <View>
            <Animated.View style={swap(m.step, false)}><Txt variant="smallStrong" fixed numberOfLines={1}>{t('onb.w.goal', { count: 8 })}</Txt></Animated.View>
            <Animated.View style={[styles.layer, swap(m.step, true)]}><Txt variant="smallStrong" fixed numberOfLines={1}>{t('onb.w.goal', { count: 7 })}</Txt></Animated.View>
          </View>
          <Txt variant="caption" tone="textMuted" fixed numberOfLines={1}>{t('onb.w.goalSub')}</Txt>
        </View>
      </Animated.View>

      {/* The flying cheer and the finger, over everything. */}
      <Animated.View pointerEvents="none" style={[styles.flyer, { opacity: m.fly.interpolate({ inputRange: [0, 0.05, 0.85, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: flyX }, { translateY: flyY }, { scale: m.fly.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1.4, 1.5, 0.6] }) }] }]}>
        <Text allowFontScaling={false} style={styles.trayEmoji}>{CHEER_EMOJI[PICK]}</Text>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.finger, { opacity: m.fo.interpolate({ inputRange: [0, 1], outputRange: [0, 0.9] }), transform: [{ translateX: m.fx }, { translateY: m.fy }, { scale: m.fs }] }]} />
    </View>
  );
});

/** The progress ring's filled part, from the top, clockwise. */
function Arc({ share }: { share: number }) {
  return (
    <Svg width={RING} height={RING}>
      <Circle cx={RING / 2} cy={RING / 2} r={RING_R} stroke={colors.accent} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${RING_C * share} ${RING_C}`} transform={`rotate(-90 ${RING / 2} ${RING / 2})`} />
    </Svg>
  );
}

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
  layer: { position: 'absolute', left: 0, right: 0, top: 0 },
  post: { position: 'absolute', left: POST.x, top: 0, width: POST.w, padding: POST.pad, borderRadius: radius.lg, backgroundColor: colors.surface, ...shadow.raised },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 32 },
  headFace: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  photo: { height: PHOTO.h, marginTop: 10, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  photoPlant: { width: 150, height: PHOTO.h - 8 },
  burst: { position: 'absolute', left: PHOTO_W / 2 - 36, top: PHOTO.h / 2 - 36, width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  burstEmoji: { fontSize: 50, lineHeight: 60 },
  cheerBtn: { position: 'absolute', right: 10, bottom: 10, width: BTN, height: BTN, borderRadius: BTN / 2, backgroundColor: colors.glassVeil, borderWidth: 1, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  btnEmoji: { fontSize: 18, lineHeight: 24, textAlign: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: FACE, marginTop: 10 },
  cheerers: { flexDirection: 'row' },
  footFace: { width: FACE, height: FACE, borderRadius: FACE / 2, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.surfaceMuted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  overlap: { marginLeft: -8 },
  tray: { position: 'absolute', left: TRAY.left, top: TRAY.top, width: TRAY_W, height: TRAY_H, flexDirection: 'row', alignItems: 'center', gap: TRAY_GAP, paddingHorizontal: TRAY_PAD, borderRadius: TRAY_H / 2, backgroundColor: colors.surface, transformOrigin: 'right bottom', ...shadow.raised },
  trayItem: { width: TRAY_ITEM, height: TRAY_ITEM, alignItems: 'center', justifyContent: 'center', transformOrigin: 'bottom' },
  trayEmoji: { fontSize: 20, lineHeight: 26, textAlign: 'center' },
  goal: { position: 'absolute', left: 52, right: 52, top: GOAL_TOP, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md + 4, backgroundColor: colors.surface, ...shadow.raised },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  flyer: { position: 'absolute', left: -15, top: -15, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  finger: { position: 'absolute', left: -17, top: -17, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.scrim, borderWidth: 2, borderColor: colors.surface },
});
