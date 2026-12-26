import { memo } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { CHEER_EMOJI, color as colors, getPlant, radius, type Locale, type MascotId } from '@nel/shared';
import { useT } from '../../../lib/i18n';
import { plantArt, plantArtRatio } from '../../../lib/photos';
import { usePrefs } from '../../../state/prefs';
import { Icon, MascotFace, Txt } from '../../../ui';

/**
 * The four screens inside Welcome's phone (founder's picks, 26 Dec 2026), drawn at the phone frame's design size
 * (200 × 430) and scaled by it. Each acts out what that page promises, driven by one value, `beat`, that runs 0 → 1
 * once the page settles: everything below is an interpolation of it (opacity and transforms on the native thread),
 * so a page's whole sequence costs one animation and no re-render. At 0 a screen shows its starting state, at 1 its
 * finished one; Lite mode and Reduce Motion simply hold `beat` at 1.
 */
type Beat = Animated.Value;
const at = (b: Beat, from: number, to: number, out: [number, number] = [0, 1]) =>
  b.interpolate({ inputRange: [from, to], outputRange: out, extrapolate: 'clamp' });
const swap = (b: Beat, t: number) => ({ a: at(b, t, t + 0.06, [1, 0]), b: at(b, t, t + 0.06) });
const plantName = (id: 'radish' | 'mustard', locale: Locale) => getPlant(id).name[locale];

/** The phone's own status bar: time, signal and battery, in the screen's ink. */
export function MiniStatus({ dark }: { dark?: boolean }) {
  const ink = dark ? colors.textOnPrimary : colors.text;
  return (
    <View style={styles.status} pointerEvents="none">
      <Txt variant="caption" fixed style={[styles.time, { color: ink }]}>9:41</Txt>
      <Svg width={34} height={9} viewBox="0 0 38 9">
        <Rect x={0} y={6} width={2.6} height={3} rx={0.6} fill={ink} />
        <Rect x={4} y={4} width={2.6} height={5} rx={0.6} fill={ink} />
        <Rect x={8} y={2} width={2.6} height={7} rx={0.6} fill={ink} />
        <Rect x={12} y={0} width={2.6} height={9} rx={0.6} fill={ink} />
        <Rect x={18.5} y={0.5} width={16} height={8} rx={2.2} fill="none" stroke={ink} strokeOpacity={0.45} />
        <Rect x={20} y={2} width={12} height={5} rx={1.2} fill={ink} />
      </Svg>
    </View>
  );
}

// ── 1 · My Garden: the 7-day bar fills to Day 4, the streak ticks 3 → 4 ─────────────────────────────────────────────
export const GardenScreen = memo(function GardenScreen({ beat }: { beat: Beat }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const streak = swap(beat, 0.6);
  return (
    <View style={styles.fill}>
      <MiniStatus />
      <View style={styles.pad}>
        <View style={styles.rowBetween}>
          <Txt variant="bodyStrong" fixed style={styles.title}>{t('onb.m.garden')}</Txt>
          <View style={styles.streakPill}>
            <Icon name="flame" size={11} tone="gold" />
            <View>
              <Animated.View style={{ opacity: streak.a }}><Txt variant="caption" fixed style={styles.bold}>3</Txt></Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, { opacity: streak.b }]}><Txt variant="caption" fixed style={styles.bold}>4</Txt></Animated.View>
            </View>
          </View>
        </View>
        <View style={styles.card}>
          <View style={styles.photo}>
            <Animated.Image
              source={plantArt('radish')}
              resizeMode="contain"
              fadeDuration={0}
              style={[styles.plant, { width: 140 * plantArtRatio('radish'), transform: [{ scale: beat.interpolate({ inputRange: [0, 0.1, 0.35, 0.55], outputRange: [0.95, 0.95, 1.03, 1], extrapolate: 'clamp' }) }] }]}
            />
          </View>
          <View style={[styles.rowBetween, styles.gap6]}>
            <Txt variant="smallStrong" fixed numberOfLines={1} style={[styles.f12, styles.shrink]}>{plantName('radish', locale)}</Txt>
            <Txt variant="caption" fixed tone="textMuted" numberOfLines={1} style={styles.keep}>{t('onb.m.dayOf', { n: 4, total: 7 })}</Txt>
          </View>
          <View style={styles.segs}>
            {Array.from({ length: 7 }, (_, k) => (
              <View key={k} style={styles.seg}>
                {k < 4 ? <Animated.View style={[styles.segFill, k === 3 && styles.segNow, { opacity: at(beat, 0.18 + k * 0.08, 0.26 + k * 0.08) }]} /> : null}
              </View>
            ))}
          </View>
        </View>
        <View style={styles.smallCard}>
          <View style={styles.thumb}><Image source={plantArt('mustard', 'thumb')} style={styles.thumbImg} resizeMode="contain" fadeDuration={0} /></View>
          <View>
            <Txt variant="caption" fixed numberOfLines={1} style={styles.bold}>{plantName('mustard', locale)}</Txt>
            <Txt variant="caption" fixed tone="textMuted">{t('onb.m.dayOf', { n: 2, total: 7 })}</Txt>
          </View>
        </View>
      </View>
    </View>
  );
});

// ── 2 · The camera: the plant drifts into yesterday's outline, it locks, the shutter fires ──────────────────────────
export const CameraScreen = memo(function CameraScreen({ beat }: { beat: Beat }) {
  const t = useT();
  const lock = at(beat, 0.42, 0.5);
  return (
    <View style={[styles.fill, styles.dark]}>
      <MiniStatus dark />
      <View style={styles.hintWrap}>
        <View style={styles.hint}><Txt variant="caption" fixed style={styles.onDark}>{t('onb.m.match')}</Txt></View>
      </View>
      <Animated.Image
        source={plantArt('radish')}
        resizeMode="contain"
        fadeDuration={0}
        style={[styles.camPlant, { width: 170 * plantArtRatio('radish'), transform: [
          { translateX: at(beat, 0.05, 0.38, [26, 0]) },
          { translateY: at(beat, 0.05, 0.38, [-10, 0]) },
          { rotate: at(beat, 0.05, 0.38, [5, 0]).interpolate({ inputRange: [0, 5], outputRange: ['0deg', '5deg'] }) },
          { scale: at(beat, 0.05, 0.38, [0.95, 1]) },
        ] }]}
      />
      <View style={styles.ghost} />
      <Animated.View style={[styles.ghost, styles.ghostLocked, { opacity: lock }]} />
      <View style={styles.shutter}>
        <Animated.View style={[styles.shutterIn, { transform: [{ scale: beat.interpolate({ inputRange: [0.54, 0.58, 0.64], outputRange: [1, 0.82, 1], extrapolate: 'clamp' }) }] }]} />
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: beat.interpolate({ inputRange: [0.56, 0.6, 0.72], outputRange: [0, 0.85, 0], extrapolate: 'clamp' }) }]} />
    </View>
  );
});

/** Where the cheer button sits on the Watch screen, in design points: the floating cheers fly to it. */
export const CHEER_BUTTON = { x: 156, y: 258 };
/** When each of the four cheers lands on the button (beat 0 → 1). */
export const CHEER_LANDS = [0.5, 0.63, 0.76] as const;

// ── 3 · A neighbour's post: four cheers land on the button, the line counts up ─────────────────────────────────────
export const WatchScreen = memo(function WatchScreen({ beat }: { beat: Beat }) {
  const t = useT();
  const pops: number[] = [];
  const scales: number[] = [];
  for (const l of CHEER_LANDS) { pops.push(l, l + 0.03, l + 0.07); scales.push(1, 1.28, 1); }
  const count = swap(beat, 0.84);
  const faces: MascotId[] = ['man-cap', 'bunny', 'hedgehog'];
  return (
    <View style={styles.fill}>
      <MiniStatus />
      <View style={[styles.card, styles.post]}>
        <View style={styles.rowStart}>
          <View style={styles.face26}><MascotFace id="man-beard" size={26} /></View>
          <View style={styles.flex}>
            <Txt variant="caption" fixed style={[styles.bold, styles.f115]} numberOfLines={1}>{t('onb.w.cheerName')}</Txt>
            <Txt variant="caption" fixed tone="textMuted" numberOfLines={1}>{t('onb.w.cheerSub')}</Txt>
          </View>
        </View>
        <View style={[styles.photo, styles.postPhoto]}>
          <Image source={plantArt('radish')} resizeMode="contain" fadeDuration={0} style={[styles.postPlant, { width: 186 * plantArtRatio('radish') }]} />
          <Animated.View style={[styles.cheerBtn, { transform: [{ scale: beat.interpolate({ inputRange: pops, outputRange: scales, extrapolate: 'clamp' }) }] }]}>
            <Text allowFontScaling={false} style={styles.emoji15}>{CHEER_EMOJI.sunshine}</Text>
          </Animated.View>
        </View>
        <View style={styles.rowStart}>
          <View style={styles.faces}>
            {faces.map((id, k) => <View key={id} style={[styles.face20, k > 0 && styles.overlap]}><MascotFace id={id} size={18} /></View>)}
          </View>
          <View style={styles.flex}>
            <Animated.View style={{ opacity: count.a }}><Txt variant="caption" fixed tone="textMuted" numberOfLines={1} style={styles.f10}>{t('onb.w.cheered', { count: 20 })}</Txt></Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: count.b }]}><Txt variant="caption" fixed tone="textMuted" numberOfLines={1} style={styles.f10}>{t('onb.w.cheeredYou', { count: 23 })}</Txt></Animated.View>
          </View>
        </View>
      </View>
    </View>
  );
});

// ── 4 · The Hall of Fame: rows arrive one by one, your own row lights up ──────────────────────────────────────────
const MEDAL = [colors.gold, colors.silver, colors.bronze] as const;
export const HallScreen = memo(function HallScreen({ beat }: { beat: Beat }) {
  const t = useT();
  const rows: Array<{ id: MascotId; name: string; score: string; me?: boolean }> = [
    { id: 'man-beard', name: t('onb.w.cheerName'), score: '412' },
    { id: 'woman-scarf', name: t('onb.m.n.meena'), score: '389' },
    { id: 'man-turban', name: t('onb.m.n.arjun'), score: '351' },
    { id: 'woman-curls', name: t('onb.m.n.divya'), score: '322' },
    { id: 'frog', name: t('onb.m.n.kavin'), score: '298' },
    { id: 'hedgehog', name: t('onb.m.you'), score: '—', me: true },
  ];
  return (
    <View style={styles.fill}>
      <MiniStatus />
      <View style={styles.pad}>
        <Txt variant="bodyStrong" fixed style={styles.title}>{t('onb.m.hall')}</Txt>
        <Txt variant="caption" fixed tone="textMuted">{t('onb.m.hallSub')}</Txt>
        <View style={styles.seg2}>
          <View style={[styles.seg2Item, styles.seg2On]}><Txt variant="caption" fixed style={styles.bold}>{t('onb.m.growers')}</Txt></View>
          <View style={styles.seg2Item}><Txt variant="caption" fixed tone="textMuted">{t('onb.m.watchers')}</Txt></View>
        </View>
        <View style={[styles.card, styles.list]}>
          {rows.map((r, k) => {
            const show = at(beat, 0.08 + k * 0.07, 0.24 + k * 0.07);
            return (
              <Animated.View key={r.id} style={[styles.lrow, { opacity: show, transform: [{ translateY: at(beat, 0.08 + k * 0.07, 0.24 + k * 0.07, [12, 0]) }] }]}>
                {r.me ? <Animated.View style={[StyleSheet.absoluteFill, styles.meGlow, { opacity: beat.interpolate({ inputRange: [0.6, 0.72, 0.95], outputRange: [0, 1, 0.35], extrapolate: 'clamp' }) }]} /> : null}
                {k < 3 ? (
                  <View style={[styles.medal, { backgroundColor: MEDAL[k] }]}><Txt variant="caption" fixed style={styles.medalN}>{k + 1}</Txt></View>
                ) : (
                  <Txt variant="caption" fixed tone="textMuted" style={styles.rank}>{r.me ? '12' : String(k + 1)}</Txt>
                )}
                <View style={styles.face22}><MascotFace id={r.id} size={20} /></View>
                <Txt variant="caption" fixed style={[styles.bold, styles.flex]} numberOfLines={1}>{r.name}</Txt>
                <Txt variant="caption" fixed style={styles.bold}>{r.score}</Txt>
              </Animated.View>
            );
          })}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  signin: { backgroundColor: colors.bg },
  signBack: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  signField: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.text, overflow: 'hidden' },
  signPrefix: { alignSelf: 'stretch', justifyContent: 'center', borderRightWidth: 1, borderRightColor: colors.border },
  fill: { flex: 1, backgroundColor: colors.surfaceMuted },
  dark: { backgroundColor: colors.primary },
  flex: { flex: 1 },
  status: { height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24, paddingRight: 18 },
  time: { fontSize: 10, fontWeight: '600' },
  pad: { paddingHorizontal: 12, paddingTop: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowStart: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontSize: 15, letterSpacing: -0.3 },
  bold: { fontWeight: '700' },
  f12: { fontSize: 12 },
  f10: { fontSize: 10 },
  shrink: { flexShrink: 1 },
  keep: { flexShrink: 0 },
  gap6: { gap: 6 },
  f115: { fontSize: 11.5 },
  streakPill: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 22, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.surface },
  card: { marginTop: 10, borderRadius: 20, backgroundColor: colors.surface, padding: 8, gap: 8 },
  photo: { height: 150, borderRadius: 14, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  plant: { height: 140 },
  segs: { flexDirection: 'row', gap: 3, marginHorizontal: 2, marginBottom: 2 },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  segFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.primary },
  segNow: { backgroundColor: colors.accent },
  smallCard: { marginTop: 8, borderRadius: 16, backgroundColor: colors.surface, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  thumb: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  thumbImg: { width: 30, height: 30 },
  hintWrap: { alignItems: 'center', marginTop: 8 },
  hint: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, backgroundColor: colors.onDarkVeil },
  onDark: { color: colors.textOnPrimary, fontSize: 9.5 },
  camPlant: { position: 'absolute', left: 30, top: 70, height: 170 },
  ghost: { position: 'absolute', left: 48, top: 80, width: 104, height: 150, borderTopLeftRadius: 52, borderTopRightRadius: 52, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, borderWidth: 1.6, borderStyle: 'dashed', borderColor: colors.onDarkFaint },
  ghostLocked: { borderStyle: 'solid', borderColor: colors.today },
  shutter: { position: 'absolute', left: 71, top: 300, width: 58, height: 58, borderRadius: 29, borderWidth: 3, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.surface },
  flash: { backgroundColor: colors.surface },
  post: { marginHorizontal: 10, marginTop: 4, padding: 9 },
  face26: { width: 26, height: 26, borderRadius: 13, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  postPhoto: { height: 200 },
  postPlant: { height: 186 },
  cheerBtn: { position: 'absolute', right: 8, bottom: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.glassVeil, alignItems: 'center', justifyContent: 'center' },
  emoji15: { fontSize: 15, lineHeight: 20 },
  faces: { flexDirection: 'row' },
  face20: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.surface, backgroundColor: colors.surfaceMuted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  overlap: { marginLeft: -7 },
  seg2: { flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: colors.bg, marginTop: 10 },
  seg2Item: { flex: 1, alignItems: 'center', paddingVertical: 5, borderRadius: 9 },
  seg2On: { backgroundColor: colors.surface },
  list: { marginTop: 6, padding: 4, gap: 0 },
  lrow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 12, overflow: 'hidden' },
  meGlow: { backgroundColor: colors.accentSoft, borderRadius: 12 },
  medal: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  medalN: { fontWeight: '800', fontSize: 9, color: colors.goldInk },
  rank: { width: 20, textAlign: 'center', fontWeight: '700' },
  face22: { width: 22, height: 22, borderRadius: 11, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
});

// ── The hand-off: sign-in, drawn inside the phone exactly where the real sign-in will be ─────────────────────────────
/**
 * As the finale grows the phone to fill the screen, this layer fades in over its screen. `at(x, y)` turns a point
 * on the real screen into the phone's design points, and `k` a real size into design points, so when the zoom ends
 * every piece sits where the real sign-in draws it: the back button, the title, the line and the number field.
 * The real screen then fades in over it and nothing moves (founder, 26 Dec 2026: the same transition as the
 * prototype). Sizes follow sign-in's own layout (FlowScreen and TextField).
 */
export const SignInPreview = memo(function SignInPreview({ at: place, k, top, screenW }: {
  at: (x: number, y: number) => { x: number; y: number };
  /** The real screen's width. */
  screenW: number;
  /** Design points per real point. */
  k: number;
  /** The real screen's safe top inset. */
  top: number;
}) {
  const t = useT();
  const back = place(12, top + 8);
  const title = place(16, top + 80);
  const body = place(16, top + 122);
  const label = place(16, top + 168);
  const field = place(16, top + 192);
  const fieldW = (screenW - 32) * k;
  return (
    <View style={[StyleSheet.absoluteFill, styles.signin]}>
      <View style={[styles.abs, { left: back.x, top: back.y, width: 48 * k, height: 48 * k, borderRadius: 24 * k }, styles.signBack]}>
        <Icon name="arrow-back" size={22 * k} tone="text" />
      </View>
      <View style={[styles.abs, { left: title.x, top: title.y, width: fieldW }]}>
        <Txt variant="h1" fixed numberOfLines={1} style={{ fontSize: 30 * k, lineHeight: 36 * k, letterSpacing: -0.6 * k }}>{t('onb.phone.title')}</Txt>
      </View>
      <View style={[styles.abs, { left: body.x, top: body.y, width: fieldW }]}>
        <Txt fixed tone="textMuted" numberOfLines={2} style={{ fontSize: 15 * k, lineHeight: 22 * k }}>{t('onb.phone.body')}</Txt>
      </View>
      <View style={[styles.abs, { left: label.x, top: label.y }]}>
        <Txt variant="smallStrong" fixed style={{ fontSize: 13 * k, lineHeight: 18 * k }}>{t('onb.phone.label')}</Txt>
      </View>
      <View style={[styles.abs, styles.signField, { left: field.x, top: field.y, width: fieldW, height: 56 * k, borderRadius: 16 * k, borderWidth: Math.max(0.5, 1.5 * k) }]}>
        <View style={[styles.signPrefix, { paddingHorizontal: 16 * k }]}>
          <Txt variant="bodyStrong" fixed style={{ fontSize: 15 * k, lineHeight: 20 * k }}>+91</Txt>
        </View>
        <Txt fixed tone="textMuted" style={{ fontSize: 17 * k, lineHeight: 22 * k, paddingHorizontal: 16 * k }}>{t('onb.phone.placeholder')}</Txt>
      </View>
    </View>
  );
});
