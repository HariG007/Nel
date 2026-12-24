import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { STICKER_ART, STICKER_BODY, STICKER_CANVAS } from './stickerArt';
import { color as colors, radius, space, type MascotId } from '@nel/shared';
import { Avatar } from './Home';
import { Mascot } from './Mascot';
import { VerifiedSeal } from './Verified';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** Profile cards, with smooth corners. */
const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const INTRO: SmoothSpec = { radius: radius.md, fill: colors.accentSoft };
const MASCOT = 72;

/**
 * Profile pieces (S13 grower profile, and S46 your own profile in Part 24): who, the intro story, the Wall of cheers.
 * Flat and calm: the avatar is the only solid shape; stickers carry the colour.
 */

/**
 * Nickname and area label (never finer than city and band); shown on a blocked grower's page. With a mascot, it stands in for the photo (and
 * answers a tap); `verified` adds the green tick after the name.
 */
export function ProfileHeader({ name, place, mascot, mascotLabel, verified, verifiedLabel, onVerifiedPress, children }: {
  name: string; place: string; mascot?: MascotId; mascotLabel?: string; verified?: boolean; verifiedLabel?: string; onVerifiedPress?: () => void; children?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.who}>
        {mascot ? (
          <View style={styles.mascotFrame}>
            <Mascot id={mascot} size={MASCOT} interactive label={mascotLabel ?? name} testID="grower-mascot" />
          </View>
        ) : <Avatar name={name} size={64} />}
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Txt variant="h2" numberOfLines={2} accessibilityRole="header" style={styles.shrink}>{name}</Txt>
            {verified ? <VerifiedSeal size={18} label={verifiedLabel ?? ''} onPress={onVerifiedPress} testID="grower-verified" /> : null}
          </View>
          <View style={styles.place}>
            <Icon name="location-outline" size={14} tone="textMuted" />
            <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{place}</Txt>
          </View>
        </View>
      </View>
      {children}
    </View>
  );
}

/**
 * The intro story's first answer inside a grower's own card (PRD 7.9; founder's pick I7, 24 Dec 2026): its label in
 * green, the answer in full (up to 140 letters, never cut), and "Read {name}'s story" when there is more. Tapping it
 * opens the whole story (`IntroList` in a sheet).
 */
export function IntroPeek({ title, text, more, onPress, testID }: { title: string; text: string; more?: string; onPress?: () => void; testID?: string }) {
  const body = (
    <>
      <SmoothFill {...INTRO} />
      <Txt variant="smallStrong" tone="accentText">{title}</Txt>
      <Txt>{text}</Txt>
      {more ? (
        <View style={styles.peekMore}>
          <Txt variant="smallStrong" tone="accentText">{more}</Txt>
          <Icon name="chevron-forward" size={16} tone="accentText" />
        </View>
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.peek} accessible accessibilityLabel={`${title}. ${text}`} testID={testID}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${text}. ${more ?? ''}`.replace(/\. $/, '')} testID={testID} style={({ pressed }) => [styles.peek, pressed && styles.peekPressed]}>
      {body}
    </Pressable>
  );
}

/** The whole intro story: each answer with its icon and label, in the order they were written. */
export function IntroList({ items }: { items: Array<{ key: string; icon: IconName; title: string; text: string }> }) {
  return (
    <View style={styles.introList}>
      {items.map((c) => (
        <View key={c.key} style={styles.introItem} accessible accessibilityLabel={`${c.title}. ${c.text}`}>
          <View style={styles.introDot}><Icon name={c.icon} size={18} tone="accentText" /></View>
          <View style={styles.flex}>
            <Txt variant="smallStrong" tone="accentText">{c.title}</Txt>
            <Txt>{c.text}</Txt>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The Wall of cheers (PRD 6.3): one round sticker per kind with its count, most first. */
/** The wall of cheers a plant or grower received: each cheer's emoji, how many, and its name (none yet: faded). */
export function CheerWall({ stickers, label }: { stickers: Array<{ key: string; emoji: string; label: string; count: number }>; label: string }) {
  return (
    <View style={styles.wall} accessible accessibilityLabel={label}>
      {stickers.map((s) => (
        <View key={s.key} style={styles.sticker}>
          <View style={[styles.stickerDot, s.count === 0 && styles.stickerOff]}>
            <Text style={[styles.stickerEmoji, s.count === 0 && styles.stickerEmojiOff]} allowFontScaling={false}>{s.emoji}</Text>
          </View>
          <Txt variant="bodyStrong" fixed>{String(s.count)}</Txt>
          <Txt variant="caption" tone="textMuted" numberOfLines={2} align="center">{s.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** A quiet panel for a profile you cannot see into (followers only, or blocked). */
export function ProfileGate({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={styles.gate}>
      <View style={styles.gateDot}><Icon name={icon} size={22} tone="text" /></View>
      <Txt variant="h3" align="center">{title}</Txt>
      <Txt tone="textMuted" align="center">{body}</Txt>
      {children}
    </View>
  );
}

/** Up to three cheer emojis overlapping, for a row's value (a grower's cheers received). Decorative. */
export function EmojiStack({ emojis }: { emojis: string[] }) {
  return (
    <View style={styles.stack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {emojis.slice(0, 3).map((e, i) => (
        <View key={e} style={[styles.stackDot, i > 0 && styles.stackOver]}>
          <Text style={styles.stackEmoji} allowFontScaling={false}>{e}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The badge shelf (S46): a sticker book, three across. Earned badges are die-cut vinyl stickers (rendered by
 * scripts/build-stickers.py), each stuck on at its own slight angle; the rest are their empty slots, the shape
 * pressed into the page with a thin bar for how close they are.
 */
export function BadgeGrid({ children }: { children: ReactNode }) {
  return <View style={styles.badgeGrid}><SmoothFill {...CARD} />{children}</View>;
}

/** Each sticker's own slight angle, the same every time (as if stuck on by hand). */
export function stickerTilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return ((h % 11) - 5) * 1.1;
}

/** The sticker art at a body size in dp; its shadow spills outside that box. */
export function Sticker({ id, earned, size }: { id: string; earned: boolean; size: number }) {
  const art = STICKER_ART[id];
  const canvas = (size * STICKER_CANVAS) / (2 * STICKER_BODY);
  if (!art) return <View style={{ width: size, height: size }} />;
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Image source={earned ? art.on : art.slot} style={{ position: 'absolute', width: canvas, height: canvas, left: (size - canvas) / 2, top: (size - canvas) / 2 }} accessibilityIgnoresInvertColors />
    </View>
  );
}

/**
 * One badge. Pressing lifts the sticker a little and straightens it. A badge earned since you last looked
 * "lands": it drops in large and tilted, squashes onto the page and settles at its angle (once; Lite mode and
 * Reduce Motion skip it).
 */
export function BadgeTile({ id, name, earned, progress, caption, land = false, landDelay = 0, onLanded, accessibilityLabel, onPress, compact = false }: {
  id: string; name: string; earned: boolean; progress: number; caption: string;
  land?: boolean; landDelay?: number; onLanded?: () => void; accessibilityLabel: string; onPress: () => void;
  /** A smaller tile for the profile's badge strip (one line of name). */
  compact?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const v = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const tilt = earned ? stickerTilt(id) : 0;
  const lift = useRef(new Animated.Value(0)).current;
  const drop = useRef(new Animated.Value(land && !still ? 0 : 1)).current;
  useEffect(() => {
    if (!land || still) { drop.setValue(1); return; }
    drop.setValue(0);
    const anim = Animated.sequence([
      Animated.delay(landDelay),
      Animated.timing(drop, { toValue: 1, duration: 620, easing: Easing.bezier(0.2, 0.9, 0.25, 1), useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => { if (finished) onLanded?.(); });
    return () => anim.stop();
  }, [land, still]); // eslint-disable-line react-hooks/exhaustive-deps
  const press = (to: number) => { if (!still) Animated.spring(lift, { toValue: to, useNativeDriver: true, tension: 260, friction: 16 }).start(); };
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => press(1)}
      onPressOut={() => press(0)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={compact ? 'badge-strip-tile' : 'badge-tile'}
      style={compact ? styles.badgeCompact : styles.badge}
    >
      <Animated.View
        style={{
          opacity: drop.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateY: Animated.add(drop.interpolate({ inputRange: [0, 0.7, 1], outputRange: [-14, 1, 0] }), lift.interpolate({ inputRange: [0, 1], outputRange: [0, -3] })) },
            { scale: Animated.multiply(drop.interpolate({ inputRange: [0, 0.68, 0.84, 1], outputRange: [1.45, 0.93, 1.02, 1] }), lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] })) },
            { rotate: Animated.add(drop.interpolate({ inputRange: [0, 0.7, 1], outputRange: [tilt + 18, tilt - 1.5, tilt] }), lift.interpolate({ inputRange: [0, 1], outputRange: [0, -tilt] })).interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
          ],
        }}
      >
        <Sticker id={id} earned={earned} size={compact ? 52 : 68} />
      </Animated.View>
      <Txt variant={compact ? 'caption' : 'smallStrong'} align="center" numberOfLines={compact ? 1 : 2} tone={earned ? 'text' : 'textMuted'}>{name}</Txt>
      {earned ? (
        <Txt variant="caption" tone="accentText" align="center" numberOfLines={1}>{caption}</Txt>
      ) : (
        <View style={styles.badgeProgress}>
          <View style={styles.badgeTrack}><View style={[styles.badgeFill, { width: `${v * 100}%` }]} /></View>
          <Txt variant="caption" tone="textMuted" align="center" numberOfLines={1}>{caption}</Txt>
        </View>
      )}
    </Pressable>
  );
}

/**
 * The big sticker in the badge sheet. Drag a finger over it and it tilts toward you, the laminate catching the
 * light (rare stickers shimmer like a hologram); let go and it settles back. Opens with a small settle.
 */
export function StickerShowcase({ id, earned, size = 148 }: { id: string; earned: boolean; size?: number }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion;
  const art = STICKER_ART[id];
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const settle = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    Animated.spring(settle, { toValue: 1, useNativeDriver: true, tension: 120, friction: 9 }).start();
  }, [settle, still]);
  const canvas = (size * STICKER_CANVAS) / (2 * STICKER_BODY);
  const box = { position: 'absolute' as const, width: canvas, height: canvas, left: (size - canvas) / 2, top: (size - canvas) / 2 };
  const toward = (x: number, y: number) => {
    tx.setValue(Math.max(-1, Math.min(1, (x / size) * 2 - 1)));
    ty.setValue(Math.max(-1, Math.min(1, (y / size) * 2 - 1)));
  };
  const release = () => {
    Animated.parallel([
      Animated.spring(tx, { toValue: 0, useNativeDriver: true, tension: 120, friction: 8 }),
      Animated.spring(ty, { toValue: 0, useNativeDriver: true, tension: 120, friction: 8 }),
    ]).start();
  };
  const tiltable = earned && !still;
  return (
    <View
      style={{ width: size, height: size }}
      onStartShouldSetResponder={() => tiltable}
      onMoveShouldSetResponder={() => tiltable}
      onResponderGrant={(e) => toward(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      onResponderMove={(e) => toward(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      onResponderRelease={release}
      onResponderTerminate={release}
      accessibilityIgnoresInvertColors
    >
      <Animated.View
        pointerEvents="none"
        style={{
          width: size, height: size,
          transform: [
            { perspective: 700 },
            { rotateX: ty.interpolate({ inputRange: [-1, 1], outputRange: ['12deg', '-12deg'] }) },
            { rotateY: tx.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] }) },
            { rotate: settle.interpolate({ inputRange: [0, 1], outputRange: ['-7deg', '0deg'] }) },
            { scale: settle.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
        }}
      >
        {art ? <Image source={earned ? art.on : art.slot} style={box} accessibilityIgnoresInvertColors /> : null}
        {art && earned ? (
          <>
            <Animated.Image source={art.shineA} style={[box, { opacity: Animated.add(tx, ty).interpolate({ inputRange: [-2, 0, 2], outputRange: [1, 0.35, 0] }) }]} />
            <Animated.Image source={art.shineB} style={[box, { opacity: Animated.add(tx, ty).interpolate({ inputRange: [-2, 0, 2], outputRange: [0, 0.15, 1] }) }]} />
          </>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { gap: space.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mascotFrame: { width: MASCOT, height: MASCOT, borderRadius: MASCOT / 2, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  peek: { ...smoothBox(INTRO), padding: space.sm, paddingHorizontal: space.md, gap: 4 },
  peekPressed: { opacity: 0.8 },
  peekMore: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 },
  introList: { gap: space.md },
  introItem: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  introDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  wall: { flexDirection: 'row', gap: space.xs },
  sticker: { flex: 1, alignItems: 'center', gap: 4 },
  stickerDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stickerOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  stickerEmoji: { fontSize: 26, lineHeight: 32 },
  stickerEmojiOff: { opacity: 0.4 },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accentSoft, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stackOver: { marginLeft: -8 },
  stackEmoji: { fontSize: 13, lineHeight: 16 },
  pressed: { opacity: 0.85 },
  streakCard: { ...smoothBox(CARD), flexGrow: 1, flexBasis: 150, gap: space.xxs, padding: space.md },
  streakTop: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginBottom: space.xxs },
  streakIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  streakIconOn: { backgroundColor: colors.accent },
  streakValue: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  streakFoot: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.xxs },
  level: { ...smoothBox(CARD), gap: space.xs, padding: space.md },
  levelTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  trackFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  badgeGrid: { ...smoothBox(CARD), flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, padding: space.sm },
  badge: { width: '33.333%', alignItems: 'center', gap: 6, paddingHorizontal: space.xxs, paddingTop: space.xs, paddingBottom: space.xxs },
  badgeCompact: { width: 84, alignItems: 'center', gap: 5, paddingTop: space.xs },
  badgeProgress: { alignSelf: 'stretch', alignItems: 'center', gap: 4, paddingHorizontal: space.sm },
  badgeTrack: { alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  badgeFill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
  gate: { alignItems: 'center', gap: space.xs, paddingVertical: space.lg, paddingHorizontal: space.md },
  gateDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
});
