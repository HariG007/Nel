import { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { Avatar } from './Home';
import { Splash } from './Splash';
import { useSystemFlag } from '../lib/a11y';

/*
 * Flat feed pieces for Watch: no cards, no shadows. Posts sit straight on the page and are separated by a
 * hairline; photos carry the colour. Reaction buttons follow the toggle-group pattern from React Native
 * Reusables (MIT): each is a button with a selected state.
 */

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };

export interface SproutBubble { id: string; name: string; source: ImageSourcePropType; seen?: boolean }

/** Round "Today's Sprouts" bubbles: a green ring marks growers you have not watched yet. */
export function SproutStrip({ items, label, onOpen }: { items: SproutBubble[]; label: string; onOpen: (id: string) => void }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled accessibilityLabel={label} contentContainerStyle={styles.strip}>
      {items.map((b) => (
        <Pressable
          key={b.id}
          onPress={() => onOpen(b.id)}
          accessibilityRole="button"
          accessibilityLabel={b.name}
          style={({ pressed }) => [styles.bubble, { opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={[styles.ring, { borderColor: b.seen ? colors.border : colors.accent }]}>
            <View style={styles.bubbleInner}>
              {lite ? <Icon name="leaf" size={22} tone="accentText" /> : <Image source={b.source} style={FILL} resizeMode="cover" />}
            </View>
          </View>
          <Txt variant="caption" tone={b.seen ? 'textMuted' : 'text'} numberOfLines={1} align="center" style={styles.bubbleName}>{b.name}</Txt>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** A cheer sticker. `splash`: plays the water splash when chosen (Mist It). */
export interface Reaction { key: string; label: string; icon: IconName; iconOn: IconName; splash?: boolean }

export interface FeedPostProps {
  grower: string;
  place: string; // city and distance band only
  live: string; // "Live · 7:40 am"
  source: ImageSourcePropType;
  photoLabel: string;
  title: string;
  dayLabel: string;
  progress: number; // 0..1 of the crop cycle
  progressLabel: string;
  caption: string;
  cheersLabel: string;
  reactions: Reaction[];
  picked?: string;
  onReact: (key: string) => void;
  guessLabel: string;
  onGuess: () => void;
  growLabel: string;
  onGrow: () => void;
  onOpenGrower: () => void;
  /** Opens the plant page (S14). */
  onOpenPlant?: () => void;
}

/** One flat post: grower row, photo, plant line, the plant's daily voice, harvest progress, reactions. */
export function FeedPost(p: FeedPostProps) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.post}>
      <Pressable onPress={p.onOpenGrower} accessibilityRole="button" accessibilityLabel={`${p.grower}, ${p.place}`} style={styles.head}>
        <Avatar name={p.grower} size={36} />
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{p.grower}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{p.place}</Txt>
        </View>
        <View style={styles.live}>
          <View style={styles.liveDot} />
          <Txt variant="caption" tone="textMuted" fixed>{p.live}</Txt>
        </View>
      </Pressable>

      <Pressable
        onPress={p.onOpenPlant}
        disabled={!p.onOpenPlant}
        style={styles.photo}
        accessible
        accessibilityRole={p.onOpenPlant ? 'button' : 'image'}
        accessibilityLabel={p.photoLabel}
      >
        {lite ? (
          <View style={[FILL, styles.center]}><Icon name="leaf" size={40} tone="accentText" /></View>
        ) : (
          <Image source={p.source} style={FILL} resizeMode="cover" />
        )}
        <View style={styles.dayPill}><Txt variant="smallStrong" numberOfLines={1}>{p.dayLabel}</Txt></View>
      </Pressable>

      <View style={styles.body}>
        <View style={styles.actions}>
          <View style={styles.reactions}>
            {p.reactions.map((r) => (
              <ReactionButton key={r.key} reaction={r} on={p.picked === r.key} dim={!!p.picked && p.picked !== r.key} onPress={() => p.onReact(r.key)} />
            ))}
          </View>
          <Pressable
            onPress={p.onGuess}
            accessibilityRole="button"
            accessibilityLabel={p.guessLabel}
            hitSlop={6}
            style={({ pressed }) => [styles.guess, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Txt variant="smallStrong" numberOfLines={1}>{p.guessLabel}</Txt>
          </Pressable>
        </View>

        <View style={styles.titleRow}>
          <Txt variant="h3" numberOfLines={1} style={styles.flex}>{p.title}</Txt>
          <Txt variant="small" tone="textMuted">{p.cheersLabel}</Txt>
        </View>
        <Txt>{p.caption}</Txt>

        <View style={styles.progressRow} accessible accessibilityLabel={p.progressLabel}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(Math.max(0, Math.min(1, p.progress)) * 100)}%` }]} />
          </View>
          <Txt variant="caption" tone="textMuted">{p.progressLabel}</Txt>
        </View>

        <Pressable onPress={p.onGrow} accessibilityRole="button" accessibilityLabel={p.growLabel} hitSlop={6} style={({ pressed }) => [styles.grow, { opacity: pressed ? 0.6 : 1 }]}>
          <Txt variant="bodyStrong" tone="accentText">{p.growLabel}</Txt>
          <Icon name="arrow-forward" size={18} tone="accentText" />
        </Pressable>
      </View>
    </View>
  );
}

/** The four cheer stickers in a row, for a plant page or a post. The chosen one fills; the rest dim. */
export function ReactionBar({ reactions, picked, onReact }: { reactions: Reaction[]; picked?: string; onReact: (key: string) => void }) {
  return (
    <View style={styles.reactions}>
      {reactions.map((r) => (
        <ReactionButton key={r.key} reaction={r} on={picked === r.key} dim={!!picked && picked !== r.key} onPress={() => onReact(r.key)} />
      ))}
    </View>
  );
}

/** Round sticker button. A short spring when chosen; Lite mode skips the motion. */
function ReactionButton({ reaction, on, dim, onPress }: { reaction: Reaction; on: boolean; dim: boolean; onPress: () => void }) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const scale = useRef(new Animated.Value(1)).current;
  const was = useRef(on);
  useEffect(() => {
    if (on && !was.current && !lite) {
      scale.setValue(0.8);
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
    }
    was.current = on;
  }, [on, lite, scale]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={reaction.label}
      accessibilityState={{ selected: on }}
      aria-selected={on}
      hitSlop={4}
      style={({ pressed }) => [styles.react, on && styles.reactOn, { opacity: dim ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      {reaction.splash ? <Splash play={on} still={lite || reduceMotion} /> : null}
      <Animated.View style={{ transform: [{ scale }] }}>
        <Icon name={on ? reaction.iconOn : reaction.icon} size={22} tone={on ? 'textOnAccent' : 'text'} />
      </Animated.View>
    </Pressable>
  );
}

/** One suggested grower: avatar, nickname, city band, what they grow, and a Follow button (PRD 3.3). */
export function GrowerSuggestion({ name, place, detail, tag, state, labels, onFollow, onOpen }: {
  name: string; place: string; detail: string; tag?: string; state: 'none' | 'following' | 'requested';
  labels: { follow: string; following: string; requested: string }; onFollow: () => void; onOpen: () => void;
}) {
  const on = state !== 'none';
  return (
    <View style={styles.sugg}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={[name, tag, place, detail].filter(Boolean).join(', ')} style={styles.suggMain}>
        <Avatar name={name} size={44} />
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Txt variant="bodyStrong" numberOfLines={1} style={styles.shrink}>{name}</Txt>
            {tag ? <View style={styles.crew}><Txt variant="caption" tone="accentText" fixed numberOfLines={1}>{tag}</Txt></View> : null}
          </View>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{place}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{detail}</Txt>
        </View>
      </Pressable>
      <Pressable
        onPress={onFollow}
        accessibilityRole="button"
        accessibilityLabel={`${on ? (state === 'following' ? labels.following : labels.requested) : labels.follow}: ${name}`}
        accessibilityState={{ selected: on }}
        hitSlop={6}
        style={({ pressed }) => [styles.follow, on ? styles.followOn : styles.followOff, state === 'following' && styles.followTick, { opacity: pressed ? 0.7 : 1 }]}
      >
        {/* Following is a quiet tick (its words are in the label), so long Tamil and Kannada words never crowd the name. */}
        {on ? <Icon name="checkmark" size={16} tone="text" /> : null}
        {state === 'following' ? null : <Txt variant="smallStrong" tone={on ? 'text' : 'textOnPrimary'} numberOfLines={1}>{on ? labels.requested : labels.follow}</Txt>}
      </Pressable>
    </View>
  );
}

/** Placeholder post while the feed loads. */
export function FeedPostSkeleton() {
  return (
    <View style={styles.post} accessibilityElementsHidden importantForAccessibility="no">
      <View style={styles.head}>
        <View style={[styles.skel, { width: 36, height: 36, borderRadius: 18 }]} />
        <View style={[styles.flex, { gap: 6 }]}>
          <View style={[styles.skel, { width: '40%', height: 12 }]} />
          <View style={[styles.skel, { width: '28%', height: 10 }]} />
        </View>
      </View>
      <View style={[styles.photo, styles.skel]} />
      <View style={styles.body}>
        <View style={[styles.skel, { width: '55%', height: 14 }]} />
        <View style={[styles.skel, { width: '80%', height: 12 }]} />
      </View>
    </View>
  );
}

/** Hairline between flat sections. */
export function Divider({ inset = true }: { inset?: boolean }) {
  return <View style={[styles.divider, inset && { marginHorizontal: space.gutter }]} />;
}

const styles = StyleSheet.create({
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  crew: { backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  strip: { paddingHorizontal: space.gutter, gap: 14 },
  bubble: { width: 68, alignItems: 'center', gap: 6 },
  ring: { width: 68, height: 68, borderRadius: 34, borderWidth: 2, padding: 3 },
  bubbleInner: { flex: 1, borderRadius: 30, overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  bubbleName: { width: 68 },
  post: { gap: space.sm, paddingVertical: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  photo: { marginHorizontal: space.gutter, aspectRatio: 1, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  dayPill: { position: 'absolute', left: 12, bottom: 12, height: 28, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  body: { paddingHorizontal: space.gutter, gap: space.xs + 2 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginBottom: 2 },
  reactions: { flexDirection: 'row', gap: 6 },
  react: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  reactOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  guess: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  progressRow: { gap: 6, marginTop: 4 },
  track: { height: 3, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 3, backgroundColor: colors.text },
  grow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32, marginTop: 2 },
  skel: { backgroundColor: colors.surfaceMuted, borderRadius: 6 },
  sugg: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  suggMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  follow: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 4 },
  followOff: { backgroundColor: colors.primary },
  followOn: { borderWidth: 1, borderColor: colors.border },
  followTick: { width: 36, paddingHorizontal: 0, justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
});
