import { memo, useRef, useState } from 'react';
import { Image, LayoutAnimation, Pressable, ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, DEFAULT_CHEER, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon } from './Icon';
import { Avatar } from './Home';
import { CheerButton, DoubleTapCheer, type CheerControl, type Reaction } from './Cheer';
import { Sprinkle } from './Sprinkle';
import { useStill } from './Motion';

/*
 * Flat feed pieces for Watch: no cards, no shadows. Posts sit straight on the page and are separated by a
 * hairline; photos carry the colour. Reaction buttons follow the toggle-group pattern from React Native
 * Reusables (MIT): each is a button with a selected state.
 */

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };
/** A post's photo is 4:3 (height over width 0.75; founder, 31 Dec 2026: shorter posts). */
const PHOTO_RATIO = 0.75;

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
  live: string; // "Live · 7:40 am", or a shared post's time
  /** The green live dot: a live snap only, never a post shared later. */
  liveDot?: boolean;
  /** Why a post from someone you do not follow is here ("Suggested for you", "Most cheered today"), above the grower. */
  kicker?: string;
  source: ImageSourcePropType;
  photoLabel: string;
  title: string;
  dayLabel: string;
  /** Kept for older callers; the card shows `harvestLabel` as a chip (founder, 31 Dec 2026). */
  progress?: number;
  progressLabel?: string;
  /** "Harvest · Sat 2 Jan", or "Ready to harvest". */
  harvestLabel?: string;
  /** "Day 3" for each collage photo, in its order. */
  photoDays?: readonly string[];
  moreLabel?: string;
  lessLabel?: string;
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
  /** "Photo 2 of 4", for the swipe-through. */
  pageLabel?: (page: number, count: number) => string;
}

/**
 * A shared post's photos, one at a time (founder, 30 Dec 2026: variant 13): swipe sideways, a quiet "2 / 4" at the
 * top and dots at the bottom. Pages snap; the page width comes from the photo's own width, so nothing is cropped
 * twice. A single photo never shows the counter or dots.
 */
function SwipePhotos({ sources, pageLabel, days }: { sources: readonly ImageSourcePropType[]; pageLabel?: (page: number, count: number) => string; days?: readonly string[] }) {
  const [w, setW] = useState(0);
  const [page, setPage] = useState(0);
  const n = sources.length;
  return (
    <View style={FILL} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}>
      {w > 0 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          onMomentumScrollEnd={(e) => setPage(Math.max(0, Math.min(n - 1, Math.round(e.nativeEvent.contentOffset.x / w))))}
          onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / w); if (i !== page && i >= 0 && i < n) setPage(i); }}
          scrollEventThrottle={64}
          accessibilityLabel={pageLabel?.(page + 1, n)}
          testID="post-photos"
        >
          {sources.map((src, i) => <Image key={i} source={src} style={{ width: w, height: Math.round(w * PHOTO_RATIO) }} resizeMode="cover" />)}
        </ScrollView>
      ) : null}
      {days?.[page] ? <View style={styles.photoDay} pointerEvents="none"><Txt variant="caption" tone="textOnPrimary" fixed>{days[page]}</Txt></View> : null}
      <View style={styles.pageCount} pointerEvents="none"><Txt variant="caption" fixed>{`${page + 1} / ${n}`}</Txt></View>
      <View style={styles.pageDots} pointerEvents="none">
        {sources.map((_, i) => <View key={i} style={[styles.pageDot, i === page && styles.pageDotOn]} />)}
      </View>
    </View>
  );
}

/**
 * The grower's line under a post (founder, 31 Dec 2026): two lines, then "Read more" opens the rest with a soft
 * resize and "Show less" folds it again. Whether it is long is measured from a hidden full copy at the same width
 * (on the web, where text does not report its lines, a character estimate stands in), so the button shows only when
 * there is more to read.
 */
function PostNote({ text, moreLabel, lessLabel }: { text: string; moreLabel: string; lessLabel: string }) {
  const still = useStill();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<number | null>(null);
  const [w, setW] = useState(0);
  const guess = w > 0 ? text.length > Math.floor(w / 7.6) * 2 : false;
  const long = lines === null ? guess : lines > 2;
  const toggle = () => {
    if (!still) {
      try { LayoutAnimation.configureNext(LayoutAnimation.create(220, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity)); } catch { /* a plain change */ }
    }
    setOpen((o) => !o);
  };
  return (
    <View onLayout={(e) => { const n = Math.round(e.nativeEvent.layout.width); setW((o) => (o === n ? o : n)); }}>
      <Txt variant="body" numberOfLines={open ? undefined : 2}>{text}</Txt>
      <Txt
        variant="body"
        style={styles.measure}
        onTextLayout={(e) => { const n = e.nativeEvent.lines.length; setLines((o) => (o === n ? o : n)); }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
      >
        {text}
      </Txt>
      {long ? (
        <Pressable
          onPress={toggle}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={open ? lessLabel : moreLabel}
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}
          testID="post-more"
        >
          <Txt variant="smallStrong" tone="textMuted">{open ? lessLabel : moreLabel}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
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
      {p.kicker ? <Txt variant="caption" tone="textMuted" style={styles.kicker} numberOfLines={1}>{p.kicker}</Txt> : null}
      <Pressable onPress={p.onOpenGrower} accessibilityRole="button" accessibilityLabel={`${p.kicker ? `${p.kicker}. ` : ''}${p.grower}, ${p.place}`} style={styles.head}>
        <Avatar name={p.grower} size={36} />
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{p.grower}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{p.place}</Txt>
        </View>
        <View style={styles.live}>
          {p.liveDot === false ? null : <View style={styles.liveDot} />}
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
              <SwipePhotos sources={p.collage} pageLabel={p.pageLabel} days={p.photoDays} />
            ) : (
              <>
                <Image source={p.collage?.[0] ?? p.source} style={FILL} resizeMode="cover" />
                {p.collage && p.photoDays?.[0] ? <View style={styles.photoDay} pointerEvents="none"><Txt variant="caption" tone="textOnPrimary" fixed>{p.photoDays[0]}</Txt></View> : null}
              </>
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
        {p.note ? <PostNote text={p.note} moreLabel={p.moreLabel ?? '…'} lessLabel={p.lessLabel ?? '…'} /> : null}

        {/* Days to harvest as a quiet chip, not a bar (founder, 31 Dec 2026), beside Grow this too. */}
        <View style={styles.chips}>
          {p.harvestLabel || p.progressLabel ? (
            <View style={styles.harvest} accessible accessibilityLabel={p.harvestLabel ?? p.progressLabel}>
              <Icon name="content-cut" size={14} tone="textMuted" />
              <Txt variant="smallStrong" numberOfLines={1} fixed>{p.harvestLabel ?? p.progressLabel}</Txt>
            </View>
          ) : null}
          <Pressable onPress={p.onGrow} accessibilityRole="button" accessibilityLabel={p.growLabel} hitSlop={6} style={({ pressed }) => [styles.growChip, pressed && { opacity: 0.6 }]}>
            <Txt variant="smallStrong" tone="accentText" numberOfLines={1} fixed>{p.growLabel}</Txt>
            <Icon name="arrow-forward" size={14} tone="accentText" />
          </Pressable>
        </View>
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

export interface DigestPerson {
  key: string;
  name: string;
  /** The spoken label: who, what plant and day, and what a tap does. */
  label: string;
  cheered: boolean;
  onPress: () => void;
}

const DIGEST_FACES = 7;

/**
 * Today's snaps from people you follow, in one card (founder, 30 Dec 2026): who snapped, their faces (a green ring
 * once cheered), and Cheer all. A tap on a face cheers that grower, or opens their plant once cheered. Past seven
 * faces a "+N" stands for the rest; Cheer all covers everyone.
 */
export const TodayDigest = memo(function TodayDigest({ title, sub, people, allLabel, doneLabel, busy, onAll, testID }: {
  title: string; sub: string; people: readonly DigestPerson[]; allLabel: string; doneLabel: string; busy?: boolean; onAll: () => void; testID?: string;
}) {
  const all = people.length > 0 && people.every((p) => p.cheered);
  const faces = people.slice(0, DIGEST_FACES);
  // Mild confetti where the cheer was given: Cheer all's heart, or the face tapped.
  const [spark, setSpark] = useState<{ at: string; id: number } | null>(null);
  const more = people.length - faces.length;
  return (
    <View style={styles.digest} testID={testID}>
      <View style={styles.digestHead}>
        <View style={styles.flex}>
          <Txt variant="h3" numberOfLines={2}>{title}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{sub}</Txt>
        </View>
        {all ? (
          <View style={styles.digestDone} accessible accessibilityLabel={doneLabel}>
            <Icon name="checkmark" size={16} tone="accentText" />
            <Txt variant="smallStrong" tone="accentText" fixed>{doneLabel}</Txt>
          </View>
        ) : (
          <Pressable
            onPress={() => { if (!busy) setSpark({ at: 'all', id: Date.now() }); onAll(); }}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={allLabel}
            accessibilityState={{ busy: !!busy }}
            hitSlop={8}
            style={({ pressed }) => [styles.digestAll, (pressed || busy) && { opacity: 0.6 }]}
            testID="digest-cheer-all"
          >
            <Icon name="heart" size={16} tone="accentText" />
            <Txt variant="smallStrong" tone="accentText" fixed>{allLabel}</Txt>
            {spark?.at === 'all' ? <Sprinkle key={spark.id} x={24} y={16} onDone={() => setSpark(null)} /> : null}
          </Pressable>
        )}
      </View>
      <View style={styles.faces}>
        {faces.map((p, i) => (
          <Pressable
            key={p.key}
            onPress={() => { if (!p.cheered) setSpark({ at: p.key, id: Date.now() }); p.onPress(); }}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            accessibilityState={{ selected: p.cheered }}
            hitSlop={4}
            style={[styles.face, i > 0 && styles.faceOverlap, p.cheered && styles.faceOn]}
            testID={`digest-${p.key}`}
          >
            <Avatar name={p.name} size={40} />
            {p.cheered ? <View style={styles.faceHeart}><Icon name="heart" size={11} tone="textOnAccent" /></View> : null}
            {spark?.at === p.key ? <Sprinkle key={spark.id} x={20} y={20} onDone={() => setSpark(null)} /> : null}
          </Pressable>
        ))}
        {more > 0 ? <View style={[styles.face, styles.faceOverlap, styles.faceMore]}><Txt variant="smallStrong" fixed>{`+${more}`}</Txt></View> : null}
      </View>
    </View>
  );
});

/** One suggested grower: avatar, nickname, city band, what they grow, and a Follow button (PRD 3.3). */
export function GrowerSuggestion({ name, place, detail, tag, state, labels, onFollow, onOpen }: {
  name: string; place: string; detail: string; tag?: string; state: 'none' | 'following' | 'requested';
  labels: { follow: string; following: string; requested: string };
  /** Leave out for someone who cannot be followed (a watcher): the row then has no button. */
  onFollow?: () => void;
  /** Leave out when there is no profile to open (a watcher): the row is then plain, not a button. */
  onOpen?: () => void;
}) {
  const on = state !== 'none';
  const a11y = [name, tag, place, detail].filter(Boolean).join(', ');
  const body = (
    <>
        <Avatar name={name} size={44} />
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Txt variant="bodyStrong" numberOfLines={1} style={styles.shrink}>{name}</Txt>
            {tag ? <View style={styles.crew}><Txt variant="caption" tone="accentText" fixed numberOfLines={1}>{tag}</Txt></View> : null}
          </View>
          <Txt variant="small" tone="textMuted" numberOfLines={2}>{place}</Txt>
          <Txt variant="small" tone="textMuted" numberOfLines={1}>{detail}</Txt>
        </View>
    </>
  );
  return (
    <View style={styles.sugg}>
      {onOpen ? (
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={a11y} style={styles.suggMain}>{body}</Pressable>
      ) : (
        <View accessible accessibilityLabel={a11y} style={styles.suggMain}>{body}</View>
      )}
      {onFollow ? <Pressable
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
      </Pressable> : null}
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
  pageCount: { position: 'absolute', top: 12, right: 12, paddingHorizontal: 9, height: 24, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  pageDots: { position: 'absolute', left: 0, right: 0, bottom: 23, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  pageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.surface, opacity: 0.6 },
  pageDotOn: { width: 16, opacity: 1 },
  digest: { marginHorizontal: space.gutter, marginBottom: space.lg, padding: space.md, gap: space.sm + 2, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  digestHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  digestAll: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  digestDone: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  faces: { flexDirection: 'row', alignItems: 'center' },
  face: { width: 46, height: 46, borderRadius: 23, borderWidth: 3, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  faceOverlap: { marginLeft: -10 },
  faceOn: { borderColor: colors.accent },
  faceHeart: { position: 'absolute', right: -2, bottom: -2, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  faceMore: { backgroundColor: colors.surfaceMuted },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter, paddingVertical: space.sm + 2 },
  statusMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  statusArt: { width: 56, height: 56, borderRadius: radius.sm, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusName: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter },
  kicker: { paddingHorizontal: space.gutter, marginBottom: -4 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  photo: { marginHorizontal: space.gutter, aspectRatio: 1, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  photoBox: { marginHorizontal: space.gutter },
  photoInner: { aspectRatio: 1 / PHOTO_RATIO, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  cheerSpot: { position: 'absolute', right: 12, bottom: 12 },
  dayPill: { position: 'absolute', left: 12, bottom: 12, height: 28, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  body: { paddingHorizontal: space.gutter, gap: space.xs + 2 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  photoDay: { position: 'absolute', top: 12, left: 12, paddingHorizontal: 9, height: 24, borderRadius: radius.pill, backgroundColor: colors.cameraControl, justifyContent: 'center' },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  more: { alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, marginTop: 2 },
  harvest: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.well },
  growChip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  skel: { backgroundColor: colors.surfaceMuted, borderRadius: 6 },
  sugg: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10 },
  suggMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  follow: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 4 },
  followOff: { backgroundColor: colors.primary },
  followOn: { borderWidth: 1, borderColor: colors.border },
  followTick: { width: 36, paddingHorizontal: 0, justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
});
