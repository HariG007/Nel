import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { color as colors, radius, shadow, space, type TalkAnchor } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback, tapFeedback } from '../lib/haptics';
import { Avatar } from './Home';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { Txt } from './Text';
import { SOIL } from '../lib/photos';
import { PlantTalk } from './PlantTalk';
import { SandSpill } from './SandSpill';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** The plant page's cards, with smooth corners. */
const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const SENT: SmoothSpec = { radius: radius.md, fill: colors.surfaceMuted };

/**
 * The plant page (S21, S14), rebuilt around the plant's illustration: a calm heading, a column of four numbers that
 * matter today, the plant standing on a soft podium (it sways a little and answers a tap), and the grower's real
 * snaps as thumbnails under it; a thumbnail shows that day's photo in the plant's place. Below it, today's card: the
 * week around today, the care steps and one primary action. Everything is plain views, one SVG and RN Animated on
 * the native driver; nothing moves in Lite mode or with Reduce Motion.
 */

const NATIVE = Platform.OS !== 'web';
const ART_H = 290;
/** Width over height of the illustration's box (the art files share it; photos.ts). */
const ART_RATIO = 523 / 900;
/** The band above the art where the plant's speech bubble sits (PlantTalk). */
const TALK_H = 42;
/** The pot's base sits this far above the stage's bottom, where it meets the soil bed (SOIL.footY from its top). */
const ART_BOTTOM = SOIL.height - SOIL.footY;
const STAGE_H = TALK_H + ART_H + ART_BOTTOM + 4;

export interface HeroStat { icon: IconName; value: string; label: string; tone?: 'accent' | 'warning' }

/** The title block: the plant's name, one line under it, and its status (a pill) under that. */
export function PlantHeading({ title, subtitle, status }: { title: string; subtitle: string; status?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <Txt variant="h1" accessibilityRole="header" numberOfLines={2}>{title}</Txt>
      <Txt tone="textMuted" numberOfLines={2}>{subtitle}</Txt>
      {status ? <View style={styles.status}>{status}</View> : null}
    </View>
  );
}

/** The four numbers in one row under the plant and its snaps, equal widths. */
export function HeroStats({ stats }: { stats: HeroStat[] }) {
  return (
    <View style={styles.statRow}>
      {stats.map((s) => <StatTile key={s.label} s={s} />)}
    </View>
  );
}

const StatTile = memo(function StatTile({ s }: { s: HeroStat }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
      <Icon name={s.icon} size={18} tone={s.tone === 'warning' ? 'warningText' : 'accentText'} />
      <Txt variant="bodyStrong" align="center" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{s.value}</Txt>
      <Txt variant="caption" tone="textMuted" align="center" numberOfLines={2}>{s.label}</Txt>
    </View>
  );
});

export type StagePage =
  | { key: string; kind: 'art' }
  | { key: string; kind: 'photo'; source: ImageSourcePropType | null; label: string; tag: string };

/**
 * The hero as a swipeable carousel: the plant's illustration first, then the grower's snaps, newest first.
 *
 * - Swiping left and right moves page by page. The page leaving zooms out a little and dims, and the page coming in
 *   zooms up to full size. All of it is driven by the scroll position on the native thread, so a busy JS thread
 *   never makes it stutter. A vertical drag still scrolls the page: the strip only takes horizontal moves.
 * - `index` is controlled: a thumbnail tap scrolls to its page, a swipe reports the page it settles on (the
 *   thumbnails follow halfway through, with a light tick). Taps that scroll ignore the pages they pass on the way.
 * - The illustration has no Day tag, because it is not that day's picture. A snap carries its own "Day N · date".
 * - The podium is a soft glowing cloud, not a line; it breathes slowly while the page is in front.
 * - Lite mode and Reduce Motion: plain paging, no zoom, no sway and a still cloud.
 */
export function PlantStage({ pages, index, onIndex, art, artRatio = ART_RATIO, artLabel, onArtPress, label, talk, testID }: {
  pages: StagePage[]; index: number; onIndex: (i: number) => void; art: ImageSourcePropType; artLabel: string; onArtPress?: () => void;
  /** Width over height of this plant's art (photos.ts plantArtRatio). */
  artRatio?: number;
  label: string;
  /** What the plant says, in order, and where on its illustration it speaks from (PlantTalk). */
  talk?: { lines: readonly string[]; anchors: readonly TalkAnchor[] };
  testID?: string;
}) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = useRef(index); // the page the strip is on
  const target = useRef<number | null>(null); // a scroll we started: ignore the pages it passes
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const report = useRef(onIndex); // the latest callback, so the scroll handler never has to be rebuilt mid-swipe
  report.current = onIndex;
  useEffect(() => () => { if (settle.current) clearTimeout(settle.current); }, []);
  const count = pages.length;
  const last = Math.max(0, count - 1);

  // A thumbnail picked a page: scroll there.
  useEffect(() => {
    if (!w || index === at.current) return;
    at.current = index;
    target.current = still ? null : index;
    strip.current?.scrollTo({ x: index * w, animated: !still });
    // A scroll that never lands exactly (snapped elsewhere, cut short) must not leave swipes ignored.
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => { target.current = null; }, 800);
  }, [index, w, still]);

  // First layout, a new width (rotation, split screen) or fewer pages: stay on the same page.
  useEffect(() => {
    if (!w) return;
    const i = Math.min(at.current, last);
    at.current = i;
    strip.current?.scrollTo({ x: i * w, animated: false });
    if (i !== index) report.current(i);
  }, [w, last]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x } } }], {
      useNativeDriver: NATIVE,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (!w) return;
        const i = Math.min(last, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / w)));
        if (target.current !== null) {
          if (i === target.current) target.current = null;
          return;
        }
        if (i !== at.current) {
          at.current = i;
          selectFeedback(lite);
          report.current(i);
        }
      },
    }),
    [x, w, last, lite],
  );

  return (
    <View style={styles.stage} testID={testID} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      <PodiumGlow x={x} w={w} still={still} />
      {w > 0 ? (
        <Animated.ScrollView
          ref={strip}
          horizontal
          pagingEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          nestedScrollEnabled
          directionalLockEnabled
          scrollEnabled={count > 1}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onScrollBeginDrag={() => { target.current = null; }}
          accessibilityLabel={label}
          style={styles.strip}
          testID="stage-strip"
        >
          {pages.map((p, i) => (
            <StagePageView key={p.key} page={p} i={i} w={w} x={x} still={still} active={i === index} art={art} artRatio={artRatio} artLabel={artLabel} onArtPress={onArtPress} talk={talk} />
          ))}
        </Animated.ScrollView>
      ) : null}
    </View>
  );
}

/** One page of the carousel, zooming with its distance from the middle. */
const StagePageView = memo(function StagePageView({ page, i, w, x, still, active, art, artRatio, artLabel, onArtPress, talk }: {
  page: StagePage; i: number; w: number; x: Animated.Value; still: boolean; active: boolean; art: ImageSourcePropType; artRatio: number; artLabel: string;
  onArtPress?: () => void; talk?: { lines: readonly string[]; anchors: readonly TalkAnchor[] };
}) {
  const range = [(i - 1) * w, i * w, (i + 1) * w];
  const depth = still ? undefined : {
    opacity: x.interpolate({ inputRange: range, outputRange: [0.25, 1, 0.25], extrapolate: 'clamp' }),
    transform: [
      { translateX: x.interpolate({ inputRange: range, outputRange: [-w * 0.18, 0, w * 0.18], extrapolate: 'clamp' }) },
      { scale: x.interpolate({ inputRange: range, outputRange: [0.8, 1, 0.8], extrapolate: 'clamp' }) },
    ],
  };
  return (
    <View style={[styles.page, { width: w }]}>
      <Animated.View style={[styles.pageInner, depth]}>
        {page.kind === 'art'
          ? <StageArt art={art} ratio={artRatio} artLabel={artLabel} active={active} onArtPress={onArtPress} w={w} talk={talk} />
          : <StagePhoto page={page} w={w} />}
      </Animated.View>
    </View>
  );
});

/**
 * The illustration, standing in its soil: it rises in once, sways gently while it is the page in front, wiggles on
 * a tap, and now and then says something (PlantTalk), holding still while it talks so the line stays on its leaf.
 */
function StageArt({ art, ratio, artLabel, active, onArtPress, w, talk }: {
  art: ImageSourcePropType; ratio: number; artLabel: string; active: boolean; onArtPress?: () => void; w: number;
  talk?: { lines: readonly string[]; anchors: readonly TalkAnchor[] };
}) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const sway = useRef(new Animated.Value(0)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const [focused, setFocused] = useState(true);
  const [talking, setTalking] = useState(false);
  // Each tap shakes a few grains loose (a new burst replaces one still falling).
  const [spill, setSpill] = useState<number | null>(null);
  const spills = useRef(0);
  const artW = Math.min(ART_H * ratio, w);
  const geometry = useMemo(() => ({ stageW: w, stageH: STAGE_H, artLeft: (w - artW) / 2, artTop: STAGE_H - ART_BOTTOM - ART_H, artW, artH: ART_H }), [w, artW]);

  useEffect(() => {
    if (still) { enter.setValue(1); return; }
    Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: NATIVE }).start();
  }, [still, enter]);

  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));

  // The sway runs only while this page is in front and the screen is on top, so it never runs unseen. While the
  // plant talks it settles upright, so the line stays on the leaf it comes from.
  useEffect(() => {
    if (still || !active || !focused) { sway.stopAnimation(); return undefined; }
    if (talking) {
      sway.stopAnimation();
      const settle = Animated.timing(sway, { toValue: 0, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE });
      settle.start();
      return () => settle.stop();
    }
    const step = (to: number) => Animated.timing(sway, { toValue: to, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE });
    const loop = Animated.loop(Animated.sequence([step(1), step(-1)]));
    loop.start();
    return () => loop.stop();
  }, [still, active, focused, talking, sway]);

  const wiggle = () => {
    selectFeedback(lite);
    onArtPress?.();
    if (still) return;
    spills.current += 1;
    setSpill(spills.current);
    const s = (to: number, d: number) => Animated.timing(nudge, { toValue: to, duration: d, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE });
    Animated.sequence([s(1, 90), s(-0.7, 120), s(0.35, 120), s(0, 140)]).start();
  };

  const rotate = Animated.add(sway, nudge.interpolate({ inputRange: [-1, 1], outputRange: [-3.2, 3.2] })).interpolate({ inputRange: [-4, 4], outputRange: ['-6deg', '6deg'], extrapolate: 'clamp' });
  // Pivot at the pot's base: shift down by half the height, rotate, shift back.
  const artStyle = {
    opacity: enter,
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
      { translateY: ART_H / 2 },
      { rotate },
      { translateY: -ART_H / 2 },
      { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
    ],
  };

  const bedLeft = (w - SOIL.width) / 2;
  return (
    <View style={[styles.artStage, { width: w }]}>
      <Image source={SOIL.bed} style={[styles.soil, { left: bedLeft }]} resizeMode="stretch" fadeDuration={0} testID="stage-soil" accessibilityIgnoresInvertColors />
      <Pressable onPress={wiggle} accessibilityRole="image" accessibilityLabel={artLabel} style={styles.artHit} testID="stage-art">
        <Animated.View style={[styles.artBox, { aspectRatio: ratio }, artStyle]}>
          <Image source={art} style={styles.art} resizeMode="contain" accessibilityIgnoresInvertColors />
        </Animated.View>
      </Pressable>
      <Image source={SOIL.front} style={[styles.soil, { left: bedLeft }]} resizeMode="stretch" fadeDuration={0} pointerEvents="none" accessibilityIgnoresInvertColors />
      {spill !== null ? <SandSpill key={spill} seed={spill * 7919 + 13} left={bedLeft} onDone={() => setSpill((n) => (n === spill ? null : n))} /> : null}
      {talk ? <PlantTalk lines={talk.lines} anchors={talk.anchors} geometry={geometry} active={active && focused} still={still} onTalking={setTalking} /> : null}
    </View>
  );
}

/** A snap standing where the plant stands: a rounded photo with its day. Data saver: a quiet tile until visited. */
function StagePhoto({ page, w }: { page: Extract<StagePage, { kind: 'photo' }>; w: number }) {
  const width = Math.min(w - space.gutter * 4, 300);
  return (
    <View style={styles.photoSpot}>
    <View style={[styles.photoCard, { width }]} accessible accessibilityRole="image" accessibilityLabel={page.label}>
      {page.source ? (
        <Image source={page.source} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={styles.photoWait}><Icon name="image-outline" size={26} tone="accentText" /></View>
      )}
      <View style={styles.photoTag}><Txt variant="caption" tone="textOnPrimary" fixed numberOfLines={1}>{page.tag}</Txt></View>
    </View>
    </View>
  );
}

/**
 * The podium: soft clouds of light the plant stands in, never a hard line. Three layers of radial gradients in the
 * brand's greens and white (a wide halo, two puffs that breathe, a drifting core) and a few motes of light that rise
 * and fade. It dims a little while a snap is in front. Native-driven loops only, stopped when the screen is covered.
 */
const PodiumGlow = memo(function PodiumGlow({ x, w, still }: { x: Animated.Value; w: number; still: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const breathe = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const rise = useRef(MOTES.map(() => new Animated.Value(0))).current;

  useFocusEffect(
    useCallback(() => {
      if (still) { breathe.setValue(0.5); drift.setValue(0.5); rise.forEach((r) => r.setValue(0)); return undefined; }
      const swing = (v: Animated.Value, ms: number) => Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
        Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE }),
      ]));
      const loops = [
        swing(breathe, 3200),
        swing(drift, 4600),
        ...rise.map((r, k) => Animated.loop(Animated.sequence([
          Animated.delay(MOTES[k]!.delay),
          Animated.timing(r, { toValue: 1, duration: MOTES[k]!.ms, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
          Animated.timing(r, { toValue: 0, duration: 0, useNativeDriver: NATIVE }),
        ]))),
      ];
      loops.forEach((l) => l.start());
      return () => loops.forEach((l) => l.stop());
    }, [still, breathe, drift, rise]),
  );

  const dim = w > 0 ? x.interpolate({ inputRange: [0, w], outputRange: [1, 0.6], extrapolate: 'clamp' }) : 1;
  const g = (k: string) => `url(#${k}${id})`;

  return (
    <Animated.View pointerEvents="none" style={[styles.glow, { opacity: dim }]}>
      <Svg width="100%" height={GLOW_H} viewBox={`0 0 320 ${GLOW_H}`} preserveAspectRatio="none" style={styles.layer}>
        <Defs>
          <RadialGradient id={`halo${id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={0.22} />
            <Stop offset="0.6" stopColor={colors.accent} stopOpacity={0.08} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={160} cy={58} rx={158} ry={34} fill={g('halo')} />
      </Svg>
      <Animated.View style={[styles.layer, { opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }), transform: [{ scaleX: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.04] }) }] }]}>
        <Svg width="100%" height={GLOW_H} viewBox={`0 0 320 ${GLOW_H}`} preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`puff${id}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.accentSoft} stopOpacity={0.95} />
              <Stop offset="0.5" stopColor={colors.accent} stopOpacity={0.16} />
              <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={100} cy={60} rx={78} ry={20} fill={g('puff')} />
          <Ellipse cx={220} cy={60} rx={78} ry={20} fill={g('puff')} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.layer, { opacity: drift.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }), transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-7, 7] }) }] }]}>
        <Svg width="100%" height={GLOW_H} viewBox={`0 0 320 ${GLOW_H}`} preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={`core${id}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.surface} stopOpacity={0.95} />
              <Stop offset="0.55" stopColor={colors.surface} stopOpacity={0.4} />
              <Stop offset="1" stopColor={colors.surface} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse cx={160} cy={62} rx={112} ry={17} fill={g('core')} />
        </Svg>
      </Animated.View>
      {MOTES.map((m, k) => (
        <Animated.View
          key={k}
          style={[
            styles.mote,
            { left: `${m.left}%` as `${number}%`, bottom: m.bottom, width: m.size, height: m.size, borderRadius: m.size / 2 },
            {
              opacity: rise[k]!.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 0.9, 0.6, 0] }),
              transform: [{ translateY: rise[k]!.interpolate({ inputRange: [0, 1], outputRange: [0, -m.travel] }) }],
            },
          ]}
        />
      ))}
    </Animated.View>
  );
});

const GLOW_H = 96;
const MOTES = [
  { left: 22, bottom: 34, size: 5, travel: 34, ms: 3400, delay: 200 },
  { left: 36, bottom: 26, size: 4, travel: 28, ms: 4200, delay: 1500 },
  { left: 63, bottom: 30, size: 6, travel: 38, ms: 3800, delay: 800 },
  { left: 76, bottom: 38, size: 4, travel: 26, ms: 4600, delay: 2300 },
  { left: 50, bottom: 22, size: 3, travel: 30, ms: 3600, delay: 3100 },
];

export interface StageThumb {
  key: string;
  /** null: the illustration tile. */
  source: ImageSourcePropType | null;
  art?: ImageSourcePropType;
  label: string;
  a11y: string;
}

const THUMB = 52;
const THUMB_GAP = 6;

/** The thumbnails under the plant: the illustration first, then the latest snaps. The picked one stays in view. */
export function StageThumbs({ items, selected, onSelect, label }: { items: StageThumb[]; selected: string; onSelect: (key: string) => void; label: string }) {
  const lite = usePrefs((s) => s.lite);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const [vw, setVw] = useState(0);
  const at = items.findIndex((it) => it.key === selected);
  useEffect(() => {
    if (!vw || at < 0) return;
    const mid = THUMB_GAP + at * (THUMB + THUMB_GAP) + THUMB / 2;
    ref.current?.scrollTo({ x: Math.max(0, mid - vw / 2), animated: true });
  }, [at, vw]);
  if (items.length < 2) return null;
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={label}
      style={styles.thumbScroll}
      contentContainerStyle={styles.thumbs}
      onLayout={(e) => setVw(e.nativeEvent.layout.width)}
    >
      {items.map((it) => {
        const on = it.key === selected;
        return (
          <Pressable
            key={it.key}
            onPress={() => { if (!on) { selectFeedback(lite); onSelect(it.key); } }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            accessibilityLabel={it.a11y}
            style={({ pressed }) => [styles.thumb, on && styles.thumbOn, pressed && styles.dim]}
          >
            {it.source ? (
              <Image source={it.source} style={styles.fill} resizeMode="cover" />
            ) : it.art ? (
              <Image source={it.art} style={styles.thumbArt} resizeMode="contain" />
            ) : (
              <Icon name="image-outline" size={18} tone="textMuted" />
            )}
            {it.key !== 'art' ? <View style={styles.thumbTag}><Txt variant="caption" tone="textOnPrimary" fixed>{it.label}</Txt></View> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ── Today's card ─────────────────────────────────────────────────────────────────────────────────────────────────

export type WeekState = 'done' | 'soft' | 'missed' | 'frozen' | 'paused' | 'review' | 'today' | 'todayDone' | 'upcoming';
export interface WeekCell { key: string; num: string; weekday: string; state: WeekState; a11y: string }

const WEEK_ICON: Partial<Record<WeekState, IconName>> = {
  done: 'checkmark', soft: 'checkmark', todayDone: 'checkmark', today: 'camera-outline', missed: 'close', frozen: 'snow', paused: 'airplane', review: 'time-outline',
};

/** Today's card: a title and date, the week around today, the care steps, then the one action that fits now. */
export function TodayCard({ title, date, week, children, footer, testID }: {
  title: string; date: string; week: WeekCell[]; children?: ReactNode; footer?: ReactNode; testID?: string;
}) {
  return (
    <View style={styles.card} testID={testID}>
      <SmoothFill {...CARD} />
      <View style={styles.cardHead}>
        <Txt variant="h3" accessibilityRole="header">{title}</Txt>
        <Txt variant="small" tone="textMuted">{date}</Txt>
      </View>
      {week.length ? (
        <View style={styles.week}>
          {week.map((c) => {
            const today = c.state === 'today' || c.state === 'todayDone';
            const icon = WEEK_ICON[c.state];
            const faint = c.state === 'upcoming';
            return (
              <View key={c.key} style={[styles.weekCell, today && styles.weekToday]} accessible accessibilityLabel={c.a11y}>
                <Txt variant="bodyStrong" tone={today ? 'textOnPrimary' : faint ? 'textFaint' : 'text'} fixed>{c.num}</Txt>
                <Txt variant="caption" tone={today ? 'textOnPrimary' : faint ? 'textFaint' : 'textMuted'} fixed numberOfLines={1}>{c.weekday}</Txt>
                <View style={[styles.weekDot, today && styles.weekDotToday, (c.state === 'done' || c.state === 'soft') && styles.weekDotDone]}>
                  {icon ? <Icon name={icon} size={12} tone={today ? (c.state === 'todayDone' ? 'textOnAccent' : 'text') : c.state === 'done' || c.state === 'soft' ? 'textOnAccent' : 'textMuted'} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {children ? <View style={styles.cardBody}>{children}</View> : null}
      {footer ? <View style={styles.cardFoot}>{footer}</View> : null}
    </View>
  );
}

/**
 * One care step inside today's card: a quiet row with a round check. Ticking never touches the streak. The tick
 * answers the tap itself: a light haptic and a small pop on the check, in the same frame as the tap (the parent
 * updates the data optimistically, so the check fills at once too). Lite mode: no haptic, no pop.
 */
export const CheckRow = memo(function CheckRow({ icon, label, sub, done, onPress, first }: {
  icon: IconName; label: string; sub?: string; done: boolean; onPress: () => void; first?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const pop = useRef(new Animated.Value(1)).current;
  const was = useRef(done);
  useEffect(() => {
    if (done && !was.current && !still) {
      pop.setValue(0.6);
      Animated.spring(pop, { toValue: 1, tension: 320, friction: 9, useNativeDriver: NATIVE }).start();
    }
    was.current = done;
  }, [done, still, pop]);
  const press = () => {
    tapFeedback(done ? 'light' : 'medium', lite);
    onPress();
  };
  return (
    <Pressable
      onPress={press}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      aria-checked={done}
      accessibilityLabel={[label, sub].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.check, !first && styles.rule, pressed && styles.pressed]}
    >
      <View style={styles.checkIcon}><Icon name={icon} size={18} tone="accentText" /></View>
      <View style={styles.flex}>
        <Txt variant="bodyStrong" tone={done ? 'textMuted' : 'text'} style={done ? styles.struck : undefined}>{label}</Txt>
        {sub ? <Txt variant="small" tone="textMuted">{sub}</Txt> : null}
      </View>
      <Animated.View style={[styles.box, done && styles.boxOn, { transform: [{ scale: pop }] }]}>
        {done ? <Icon name="checkmark" size={14} tone="textOnAccent" /> : null}
      </Animated.View>
    </Pressable>
  );
});

/** Who today's snap went to: their faces and names, or a nudge to send it; the whole row opens the send screen. */
export function SentRow({ names, title, sub, action, onPress, testID }: {
  names: readonly string[]; title: string; sub?: string; action: string; onPress: () => void; testID?: string;
}) {
  const shown = names.slice(0, 3);
  const more = names.length - shown.length;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[title, sub, action].filter(Boolean).join('. ')} style={({ pressed }) => [styles.sent, pressed && styles.pressed]} testID={testID}>
      <SmoothFill {...SENT} />
      {shown.length ? (
        <View style={styles.faces}>
          {shown.map((n, i) => <View key={`${n}-${i}`} style={i > 0 ? styles.overlap : undefined}><Avatar name={n} size={30} /></View>)}
          {more > 0 ? <View style={[styles.more, styles.overlap]}><Txt variant="caption" tone="textMuted" fixed>{`+${more}`}</Txt></View> : null}
        </View>
      ) : (
        <View style={styles.sendIcon}><Icon name="send-outline" size={16} tone="accentText" /></View>
      )}
      <View style={styles.flex}>
        <Txt variant="smallStrong" numberOfLines={2}>{title}</Txt>
        {sub ? <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt> : null}
      </View>
      <View style={styles.sentAction}><Txt variant="smallStrong" tone="accentText" numberOfLines={1}>{action}</Txt></View>
    </Pressable>
  );
}

// ── Day by day ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface CalDay { day: number; state: WeekState; a11y: string; disabled: boolean }

const CAL_ICON: Partial<Record<WeekState, IconName>> = {
  done: 'leaf', soft: 'leaf', todayDone: 'leaf', missed: 'close', frozen: 'snow', paused: 'airplane', review: 'time-outline',
};

/**
 * The crop as a calendar (after the founder's reference): weekday letters, one row per week, a circle per day.
 * Snapped days carry a leaf in a green ring on a soft band that joins days in a row; today is a black ring; a frozen
 * or paused day keeps its quiet icon; days to come are faint rings; slots outside the crop stay empty. No photos.
 * A tap picks a past day and the line under the grid says how it went. The footer: days in a row, and Day N of M.
 */
export function CropCalendar({ weekdays, weeks, runs, selected, onSelect, detail, run, progress, label, bare = false }: {
  weekdays: string[]; weeks: Array<Array<CalDay | null>>; runs: Array<Array<[number, number]>>; selected: number | null;
  onSelect: (day: number) => void; detail?: ReactNode; run: string; progress: string; label: string;
  /** Inside a card that already has its own frame and says the run (an Accordion): no card and no footer. */
  bare?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={bare ? styles.calBare : styles.cal} accessibilityLabel={label}>
      {bare ? null : <SmoothFill {...CARD} />}
      <View style={styles.calRow}>
        {weekdays.map((w, i) => (
          <View key={i} style={styles.calCell}><Txt variant="smallStrong" tone="textMuted" fixed numberOfLines={1}>{w}</Txt></View>
        ))}
      </View>
      {weeks.map((row, r) => (
        <View key={r} style={styles.calWeek}>
          {(runs[r] ?? []).map(([a, b]) => (
            <View key={`${a}-${b}`} pointerEvents="none" style={[styles.band, { left: `${(a * 100) / 7}%` as `${number}%`, width: `${((b - a + 1) * 100) / 7}%` as `${number}%` }]} />
          ))}
          {row.map((d, i) => (
            <View key={i} style={styles.calCell}>
              {d ? (
                <Pressable
                  onPress={() => { if (d.day !== selected) { selectFeedback(lite); onSelect(d.day); } }}
                  disabled={d.disabled}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityState={{ selected: d.day === selected, disabled: d.disabled }}
                  aria-selected={d.day === selected}
                  accessibilityLabel={d.a11y}
                  style={[styles.dot, DOT_STYLE[d.state], d.day === selected && styles.dotPicked]}
                >
                  {CAL_ICON[d.state] ? (
                    <Icon
                      name={CAL_ICON[d.state] as IconName}
                      size={d.state === 'done' || d.state === 'soft' || d.state === 'todayDone' ? 18 : 14}
                      tone={d.state === 'done' || d.state === 'soft' || d.state === 'todayDone' ? 'accentText' : d.state === 'review' ? 'warningText' : 'textFaint'}
                    />
                  ) : null}
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ))}
      {detail ? <View style={styles.calDetail}>{detail}</View> : null}
      {bare ? null : (
        <View style={styles.calFoot}>
          <Icon name="leaf" size={18} tone="accentText" />
          <Txt variant="bodyStrong" style={styles.flex} numberOfLines={1}>{run}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{progress}</Txt>
        </View>
      )}
    </View>
  );
}

const DOT = 36;
const DOT_STYLE: Record<WeekState, ViewStyle> = StyleSheet.create({
  done: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  soft: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  todayDone: { borderWidth: 2.5, borderColor: colors.accentText, backgroundColor: colors.surface },
  today: { borderWidth: 2.5, borderColor: colors.text, backgroundColor: colors.surface },
  missed: { borderWidth: 1.5, borderColor: colors.border },
  frozen: { borderWidth: 1.5, borderColor: colors.borderStrong },
  paused: { borderWidth: 1.5, borderColor: colors.borderStrong },
  review: { borderWidth: 1.5, borderColor: colors.warning },
  upcoming: { borderWidth: 1.5, borderColor: colors.border },
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  dim: { opacity: 0.8 },
  pressed: { backgroundColor: colors.surfaceMuted },
  struck: { textDecorationLine: 'line-through' },
  heading: { gap: 2 },
  status: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 8 },
  // The stage runs to the screen's edges, so a swipe can start anywhere and the pages never clip at the padding.
  stage: { height: STAGE_H, marginHorizontal: -space.gutter },
  strip: { flex: 1 },
  page: { height: STAGE_H },
  pageInner: { flex: 1 },
  artStage: { height: STAGE_H },
  soil: { position: 'absolute', bottom: 0, width: SOIL.width, height: SOIL.height },
  photoSpot: { position: 'absolute', left: 0, right: 0, bottom: ART_BOTTOM + 6, alignItems: 'center' },
  glow: { position: 'absolute', left: 0, right: 0, bottom: 0, height: GLOW_H },
  layer: { position: 'absolute', left: 0, right: 0, bottom: 0, height: GLOW_H },
  mote: { position: 'absolute', backgroundColor: colors.surface, ...shadow.glow },
  photoCard: {
    height: ART_H - 22, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft,
    marginBottom: 6, ...shadow.photo,
  },
  photoWait: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  statRow: { flexDirection: 'row', gap: space.xs },
  stat: {
    flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 20, borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  artHit: { position: 'absolute', left: 0, right: 0, bottom: ART_BOTTOM, height: ART_H, alignItems: 'center', justifyContent: 'flex-end' },
  artBox: { height: ART_H, aspectRatio: ART_RATIO, maxWidth: '100%' },
  art: { width: '100%', height: '100%' },
  photoTag: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.scrim },
  thumbScroll: { flexGrow: 0, alignSelf: 'center', maxWidth: '100%' },
  thumbs: { gap: 6, padding: 6, borderRadius: 20, backgroundColor: colors.surface },
  thumb: { width: 52, height: 52, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  thumbOn: { borderColor: colors.text },
  thumbArt: { height: 44, width: 44 },
  thumbTag: { position: 'absolute', left: 3, bottom: 3, paddingHorizontal: 4, borderRadius: 6, backgroundColor: colors.scrim },
  card: { ...smoothBox(CARD), padding: space.md, gap: space.md },
  cardHead: { gap: 2 },
  cardBody: { gap: 0, marginHorizontal: -space.xs },
  cardFoot: { gap: space.sm },
  week: { flexDirection: 'row', gap: 4 },
  weekCell: { flex: 1, alignItems: 'center', gap: 2, paddingTop: 8, paddingBottom: 6, borderRadius: 22, borderCurve: 'continuous', backgroundColor: colors.surfaceMuted, minWidth: 0 },
  weekToday: { backgroundColor: colors.primary },
  weekDot: { marginTop: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  weekDotDone: { backgroundColor: colors.accent },
  weekDotToday: { backgroundColor: colors.surface },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 12, paddingHorizontal: space.xs, borderRadius: radius.sm },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  checkIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  box: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  sent: { ...smoothBox(SENT), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
  faces: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -10 },
  more: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  sendIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  sentAction: { paddingHorizontal: 4 },
  cal: { ...smoothBox(CARD), padding: space.md, gap: 10 },
  calBare: { gap: 10 },
  calRow: { flexDirection: 'row' },
  calWeek: { flexDirection: 'row', height: DOT + 8, alignItems: 'center' },
  calCell: { flex: 1, alignItems: 'center', justifyContent: 'center', minWidth: 0 },
  band: { position: 'absolute', top: 2, bottom: 2, borderRadius: (DOT + 4) / 2, backgroundColor: colors.accentSoft },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center' },
  dotPicked: { transform: [{ scale: 1.08 }], shadowColor: colors.text, shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  calDetail: { paddingTop: 2, gap: 2 },
  calFoot: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingTop: space.sm, marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
});
