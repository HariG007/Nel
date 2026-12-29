import { memo, useRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, DEFAULT_CHEER, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon } from './Icon';
import { Avatar } from './Home';
import { CheerButton, DoubleTapCheer, type CheerControl, type Reaction } from './Cheer';
import { CollageCard } from './Journal';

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
  cheersLabel: string;
  reactions: readonly Reaction[];
  picked?: string;
  /** Send a cheer; resolve false when it did not count (the button goes back). */
  onReact: (key: string | null) => void | boolean | Promise<boolean | void>;
  /** Quick checks before a cheer shows (own plant, already today, the cap). */
  canCheer?: () => boolean;
  cheerLabel: string;
  cheeredLabel: (name: string) => string;
  growLabel: string;
  onGrow: () => void;
  onOpenGrower: () => void;
  /** Opens the plant page (S14). */
  onOpenPlant?: () => void;
  /** A shared post's collage photos (founder, 29 Dec 2026), oldest first; shown in place of the single photo. */
  collage?: readonly ImageSourcePropType[];
  /** The grower's own line under the title. */
  note?: string;
}

/**
 * One flat post: grower row, photo, the Cheer button, plant line, harvest progress. Double-tap the photo to cheer
 * (it cheers through the button, so both show the same pick); a single tap opens the plant page.
 */
export const FeedPost = memo(function FeedPost(p: FeedPostProps) {
  const lite = usePrefs((s) => s.lite);
  const control = useRef<CheerControl | null>(null);
  const pick = p.reactions.find((r) => r.key === p.picked) ?? p.reactions.find((r) => r.key === DEFAULT_CHEER);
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

      {/* The cheer sits on the photo (founder, 24 Dec 2026): a small glass button at its corner, with the same
          tap, hold and double-tap as before, and no word beside it. */}
      <View style={styles.photoBox}>
        <DoubleTapCheer emoji={pick?.emoji ?? ''} onCheer={() => control.current?.cheer()} onPress={p.onOpenPlant}>
          <View
            style={styles.photoInner}
            accessible
            accessibilityRole={p.onOpenPlant ? 'button' : 'image'}
            accessibilityLabel={p.photoLabel}
            accessibilityActions={p.onOpenPlant ? [{ name: 'activate' }] : undefined}
            onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') p.onOpenPlant?.(); }}
          >
            {lite ? (
              <View style={[FILL, styles.center]}><Icon name="leaf" size={40} tone="accentText" /></View>
            ) : p.collage && p.collage.length > 1 ? (
              <View style={FILL}><CollageCard sources={p.collage} fallback={p.source} label={p.photoLabel} /></View>
            ) : (
              <Image source={p.collage?.[0] ?? p.source} style={FILL} resizeMode="cover" />
            )}
            <View style={styles.dayPill}><Txt variant="smallStrong" numberOfLines={1}>{p.dayLabel}</Txt></View>
          </View>
        </DoubleTapCheer>
        <View style={styles.cheerSpot}>
          <CheerButton
            glass
            reactions={p.reactions}
            picked={p.picked}
            onReact={p.onReact}
            canCheer={p.canCheer}
            label={p.cheerLabel}
            cheeredLabel={p.cheeredLabel}
            control={control}
          />
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Txt variant="h3" numberOfLines={1} style={styles.flex}>{p.title}</Txt>
          <Txt variant="small" tone="textMuted">{p.cheersLabel}</Txt>
        </View>
        {p.note ? <Txt variant="body" numberOfLines={3}>{p.note}</Txt> : null}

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
});

export interface FeedStatusProps {
  grower: string;
  place: string;
  /** "Snapped today · Day 12 of 25" */
  line: string;
  plant: string;
  /** The plant's own art (no photo travels for a snap day). */
  art: ImageSourcePropType;
  reactions: readonly Reaction[];
  picked?: string;
  onReact: (key: string | null) => void | boolean | Promise<boolean | void>;
  canCheer?: () => boolean;
  cheerLabel: string;
  cheeredLabel: (name: string) => string;
  onOpenPlant: () => void;
  onOpenGrower: () => void;
  testID?: string;
}

/**
 * A snap-day card (founder, 29 Dec 2026): the grower snapped today and the photo stayed in their journal. One
 * calm row: who, where, the plant and its day, and the Cheer button, which counts like a cheer on a post.
 */
export const FeedStatus = memo(function FeedStatus(p: FeedStatusProps) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.status} testID={p.testID}>
      <Pressable onPress={p.onOpenPlant} accessibilityRole="button" accessibilityLabel={`${p.grower}, ${p.place}. ${p.plant}. ${p.line}`} style={({ pressed }) => [styles.statusMain, pressed && { opacity: 0.7 }]}>
        <View style={styles.statusArt}>
          {lite ? <Icon name="leaf" size={22} tone="accentText" /> : <Image source={p.art} style={FILL} resizeMode="cover" />}
        </View>
        <View style={styles.flex}>
          <View style={styles.statusName}>
            <Txt variant="bodyStrong" numberOfLines={1} style={styles.shrink}>{p.grower}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{p.place}</Txt>
          </View>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{p.plant}</Txt>
          <View style={styles.statusLine}>
            <View style={styles.liveDot} />
            <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.shrink}>{p.line}</Txt>
          </View>
        </View>
      </Pressable>
      <CheerButton glass round reactions={p.reactions} picked={p.picked} onReact={p.onReact} canCheer={p.canCheer} label={p.cheerLabel} cheeredLabel={p.cheeredLabel} />
    </View>
  );
});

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
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter, paddingVertical: space.sm + 2 },
  statusMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  statusArt: { width: 56, height: 56, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusName: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  photo: { marginHorizontal: space.gutter, aspectRatio: 1, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  photoBox: { marginHorizontal: space.gutter },
  photoInner: { aspectRatio: 1, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  cheerSpot: { position: 'absolute', right: 12, bottom: 12 },
  dayPill: { position: 'absolute', left: 12, bottom: 12, height: 28, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  body: { paddingHorizontal: space.gutter, gap: space.xs + 2 },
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
