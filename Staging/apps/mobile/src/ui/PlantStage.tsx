import { memo, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType, type ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Ellipse } from 'react-native-svg';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { Avatar } from './Home';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { Txt } from './Text';

/**
 * The plant page (S21, S14), rebuilt around the plant's illustration: a calm heading, a column of four numbers that
 * matter today, the plant standing on a soft podium (it sways a little and answers a tap), and the grower's real
 * snaps as thumbnails under it; a thumbnail shows that day's photo in the plant's place. Below it, today's card: the
 * week around today, the care steps and one primary action. Everything is plain views, one SVG and RN Animated on
 * the native driver; nothing moves in Lite mode or with Reduce Motion.
 */

const NATIVE = Platform.OS !== 'web';
const ART_H = 290;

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

export type StageView =
  | { kind: 'art' }
  | { kind: 'photo'; source: ImageSourcePropType; label: string };

/**
 * The hero: the plant on its podium, centred across the page. `view` swaps the illustration for a day's snap (with
 * a cross-fade); the podium's tag names what is shown.
 */
export function PlantStage({ art, artLabel, view, tag, onArtPress, testID }: {
  art: ImageSourcePropType; artLabel: string; view: StageView; tag?: string; onArtPress?: () => void; testID?: string;
}) {
  return (
    <View style={styles.stage} testID={testID}>
      <View style={styles.podiumArea}>
        <Podium tag={tag} />
        <StageMedia art={art} artLabel={artLabel} view={view} onArtPress={onArtPress} />
      </View>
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

/** A ring the plant stands in, its soft shadow, and a small tag at the front of the ring. */
function Podium({ tag }: { tag?: string }) {
  return (
    <View pointerEvents="none" style={styles.podium}>
      <Svg width="100%" height={56} viewBox="0 0 220 56" preserveAspectRatio="none">
        <Ellipse cx={110} cy={30} rx={70} ry={11} fill={colors.text} fillOpacity={0.09} />
        <Ellipse cx={110} cy={28} rx={104} ry={17} fill="none" stroke={colors.accent} strokeOpacity={0.55} strokeWidth={1.4} />
      </Svg>
      {tag ? (
        <View style={styles.tag}>
          <Txt variant="caption" tone="textOnAccent" fixed numberOfLines={1}>{tag}</Txt>
        </View>
      ) : null}
    </View>
  );
}

/** The illustration (sways gently, wiggles on a tap) or a day's photo, cross-faded. */
function StageMedia({ art, artLabel, view, onArtPress }: { art: ImageSourcePropType; artLabel: string; view: StageView; onArtPress?: () => void }) {
  const still = useStill();
  const lite = usePrefs((s) => s.lite);
  const sway = useRef(new Animated.Value(0)).current;
  const nudge = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(still ? 1 : 0)).current;
  const photo = useRef(new Animated.Value(view.kind === 'photo' ? 1 : 0)).current;
  const loop = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (still) { enter.setValue(1); return; }
    Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: NATIVE }).start();
  }, [still, enter]);

  useEffect(() => {
    Animated.timing(photo, { toValue: view.kind === 'photo' ? 1 : 0, duration: still ? 0 : 220, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [view.kind, photo, still]);

  // A slow sway while the page is in front; it stops when another page covers it, so it never runs unseen.
  useFocusEffect(
    useCallback(() => {
      if (still) { sway.setValue(0); return undefined; }
      const step = (to: number) => Animated.timing(sway, { toValue: to, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE });
      loop.current = Animated.loop(Animated.sequence([step(1), step(-1)]));
      loop.current.start();
      return () => { loop.current?.stop(); loop.current = null; };
    }, [still, sway]),
  );

  const wiggle = () => {
    selectFeedback(lite);
    onArtPress?.();
    if (still) return;
    const s = (to: number, d: number) => Animated.timing(nudge, { toValue: to, duration: d, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE });
    Animated.sequence([s(1, 90), s(-0.7, 120), s(0.35, 120), s(0, 140)]).start();
  };

  const rotate = Animated.add(sway, nudge.interpolate({ inputRange: [-1, 1], outputRange: [-3.2, 3.2] })).interpolate({ inputRange: [-4, 4], outputRange: ['-6deg', '6deg'], extrapolate: 'clamp' });
  // Pivot at the pot's base: shift down by half the height, rotate, shift back.
  const artStyle = {
    opacity: Animated.multiply(enter, photo.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
      { translateY: ART_H / 2 },
      { rotate },
      { translateY: -ART_H / 2 },
      { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
    ],
  };

  return (
    <View style={styles.media}>
      <Pressable
        onPress={wiggle}
        disabled={view.kind === 'photo'}
        accessibilityRole="image"
        accessibilityLabel={artLabel}
        style={styles.artHit}
      >
        <Animated.View style={[styles.artBox, artStyle]}>
          <Image source={art} style={styles.art} resizeMode="contain" accessibilityIgnoresInvertColors />
        </Animated.View>
      </Pressable>
      {view.kind === 'photo' ? (
        <Animated.View style={[styles.photo, { opacity: photo }]} accessible accessibilityRole="image" accessibilityLabel={view.label}>
          <Image source={view.source} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
          <View style={styles.photoTag}><Txt variant="caption" tone="textOnPrimary" fixed numberOfLines={1}>{view.label}</Txt></View>
        </Animated.View>
      ) : null}
    </View>
  );
}

export interface StageThumb {
  key: string;
  /** null: the illustration tile. */
  source: ImageSourcePropType | null;
  art?: ImageSourcePropType;
  label: string;
  a11y: string;
}

/** The thumbnails under the plant: the illustration first, then the latest snaps. */
export function StageThumbs({ items, selected, onSelect, label }: { items: StageThumb[]; selected: string; onSelect: (key: string) => void; label: string }) {
  const lite = usePrefs((s) => s.lite);
  if (items.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} style={styles.thumbScroll} contentContainerStyle={styles.thumbs}>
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
            {it.source ? <View style={styles.thumbTag}><Txt variant="caption" tone="textOnPrimary" fixed>{it.label}</Txt></View> : null}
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

/** One care step inside today's card: a quiet row with a round check. Ticking never touches the streak. */
export const CheckRow = memo(function CheckRow({ icon, label, sub, done, onPress, first }: {
  icon: IconName; label: string; sub?: string; done: boolean; onPress: () => void; first?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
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
      <View style={[styles.box, done && styles.boxOn]}>{done ? <Icon name="checkmark" size={14} tone="textOnAccent" /> : null}</View>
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
  stage: { height: ART_H + 30, alignItems: 'center' },
  statRow: { flexDirection: 'row', gap: space.xs },
  stat: {
    flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 20, borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  podiumArea: { width: '100%', maxWidth: 320, flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  podium: { position: 'absolute', left: 0, right: 0, bottom: 4, height: 56, alignItems: 'center' },
  tag: {
    position: 'absolute', bottom: 0, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.accent,
    maxWidth: '70%',
  },
  media: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 26, alignItems: 'center', justifyContent: 'flex-end' },
  artHit: { height: ART_H, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  artBox: { height: ART_H, aspectRatio: 523 / 900, maxWidth: '100%' },
  art: { width: '100%', height: '100%' },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  photoTag: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.photoGlass },
  thumbScroll: { flexGrow: 0, alignSelf: 'center', maxWidth: '100%' },
  thumbs: { gap: 6, padding: 6, borderRadius: 20, backgroundColor: colors.surface },
  thumb: { width: 52, height: 52, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  thumbOn: { borderColor: colors.text },
  thumbArt: { height: 44, width: 44 },
  thumbTag: { position: 'absolute', left: 3, bottom: 3, paddingHorizontal: 4, borderRadius: 6, backgroundColor: colors.photoGlass },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderCurve: 'continuous', padding: space.md, gap: space.md },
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
  sent: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.surfaceMuted },
  faces: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -10 },
  more: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  sendIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  sentAction: { paddingHorizontal: 4 },
  cal: { backgroundColor: colors.surface, borderRadius: radius.lg, borderCurve: 'continuous', padding: space.md, gap: 10 },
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
