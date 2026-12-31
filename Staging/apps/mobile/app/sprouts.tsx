import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated, AppState, Easing, FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  clampVitality, color as colors, formatIstClock, getPlant, loopFrames, space, SPROUT_LOOP_MS, sproutPlayback, sproutQueue,
  vitalityWord, watcherProgress, type CheerReaction, type FeedItem, type MessageKey, type SproutReason,
} from '@nel/shared';
import { failureOf, useFeed, useGarden, useMe } from '../src/services';
import { useT } from '../src/lib/i18n';
import { useSystemFlag } from '../src/lib/a11y';
import { useConnection } from '../src/lib/network';
import { plantPhoto } from '../src/lib/photos';
import { placeLabel } from '../src/lib/place';
import { usePrefs } from '../src/state/prefs';
import { useSeenSprouts } from '../src/state/sprouts';
import { useCheerAction, useCheerGuard, useCheersToday, useReactions } from '../src/features/watch/cheer';
import {
  Button, CameraAction, CameraButton, CameraFade, CameraNote, CheerButton, EmptyState, ErrorState, Icon, LoadingState,
  PlayerBadge, PlayerPage, SproutLoop, StoryBars, Txt, VitalityChip,
} from '../src/ui';

const NATIVE = Platform.OS !== 'web';
type Sprout = FeedItem & { reason: SproutReason };

/**
 * S09 Today's Sprouts player (PRD 6.1): about 30 seconds of 3-second loops, about 8 to 10 plants, followed growers
 * first, then your city, then plants like yours. Tap to pause, swipe for the next or the previous sprout. Data saver
 * shows stills and autoplays only on wifi; Lite mode and Reduce Motion show stills; a screen reader never
 * auto-advances and gets Next and Previous buttons. `?start=` opens at that sprout.
 */
export default function SproutsScreen() {
  const t = useT();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const me = useMe();
  const today = useFeed('today');
  const following = useFeed('following');
  // People I do not follow yet, for the sprouts that fill in while I follow few (sproutQueue decides).
  const others = useFeed('discover');
  const garden = useGarden();

  const queue = useMemo(() => {
    if (!today.data || !me.data || others.isPending) return null;
    return sproutQueue([...today.data, ...(others.data ?? [])], {
      meId: me.data.id,
      city: me.data.browseOnly ? null : me.data.city,
      following: new Set((following.data ?? []).map((f) => f.growerId)),
      myPlants: new Set((garden.data ?? []).map((g) => g.plantId)),
    });
    // The order is fixed for this visit: following someone mid-play must not reshuffle the sequence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today.data, me.data, others.isPending]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/watch'));
  const shell = (body: ReactNode) => <Shell onClose={close} label={t('sprouts.close')}>{body}</Shell>;

  if (today.isPending || me.isPending || others.isPending) return shell(<LoadingState rows={3} />);
  if (today.isError) return shell(<ErrorState failure={failureOf(today.error)} onRetry={() => today.refetch()} />);
  if (me.isError) return shell(<ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} />);
  if (!queue || queue.length === 0) {
    return shell(<EmptyState icon="eye-outline" title={t('watch.empty.title')} body={t('watch.empty.body')} action={{ label: t('sprouts.back'), onPress: close }} />);
  }
  const at = Math.max(0, queue.findIndex((s) => s.id === start));
  return <Player queue={queue} startAt={at} onClose={close} />;
}

/** Loading, error and empty states: the app's light page with a close button, no header. */
function Shell({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.shell, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.md }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <View style={styles.shellTop}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={styles.shellClose}>
          <Icon name="close" size={24} />
        </Pressable>
      </View>
      <View style={styles.shellBody}>{children}</View>
    </View>
  );
}

function Player({ queue, startAt, onClose }: { queue: Sprout[]; startAt: number; onClose: () => void }) {
  const t = useT();
  const win = useWindowDimensions();
  // Pages are exactly as wide as the player itself (the window can be wider than the visible page on the web and
  // in split screen); a page that is off by a few pixels breaks paging.
  const [box, setBox] = useState({ width: win.width, height: win.height });
  const { width, height } = box;
  const insets = useSafeAreaInsets();
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const reduceMotion = useSystemFlag('reduceMotion');
  const screenReader = useSystemFlag('screenReader');
  const connection = useConnection();
  const playback = sproutPlayback({ dataSaver, connection, lite, reduceMotion, screenReader });
  const markSeen = useSeenSprouts((s) => s.markSeen);
  const { picks, progress: served } = useCheersToday();
  const cheer = useCheerAction();
  const guard = useCheerGuard();
  const reactions = useReactions();

  const n = queue.length;
  const [index, setIndex] = useState(startAt); // 0..n; n is the "all caught up" page
  const [paused, setPaused] = useState(false); // the grower tapped pause
  const [hold, setHold] = useState(false); // app in the background, another screen on top, or a finger on the pager
  // A finger on the cheer button, or its tray or emoji picker open: the sprout's clock waits until you let go
  // (founder, 30 Dec 2026, like Instagram stories). The finger is on the button's own gesture, so the pager cannot
  // take it meanwhile.
  const [cheering, setCheering] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const pos = useRef(0);
  const indexRef = useRef(startAt);
  const list = useRef<FlatList<Sprout | 'end'>>(null);
  const atEnd = index >= n;
  const playing = !paused && !hold && !cheering && !atEnd;
  const running = playing && playback.autoAdvance;
  const still = lite || reduceMotion || !playback.autoAdvance;

  const goTo = useCallback((i: number, animate = true) => {
    const next = Math.max(0, Math.min(n, i));
    indexRef.current = next;
    setIndex(next);
    list.current?.scrollToOffset({ offset: next * width, animated: animate && !(lite || reduceMotion) });
  }, [n, width, lite, reduceMotion]);

  // Each sprout starts from the beginning; a new sprout un-pauses.
  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
    pos.current = 0;
    setPaused(false);
    const s = queue[index];
    if (s) markSeen(s.id, new Date());
  }, [index, progress, queue, markSeen]);

  // The 3-second clock: resumes from where a pause left it.
  useEffect(() => {
    if (!running) return;
    const anim = Animated.timing(progress, {
      toValue: 1, duration: Math.max(1, (1 - pos.current) * SPROUT_LOOP_MS), easing: Easing.linear, useNativeDriver: NATIVE,
    });
    anim.start(({ finished }) => { if (finished) goTo(indexRef.current + 1); });
    return () => { progress.stopAnimation((v) => { pos.current = v; }); };
  }, [running, index, progress, goTo]);

  // Hold while another screen is on top or the app is in the background.
  useFocusEffect(useCallback(() => {
    setHold(false);
    return () => setHold(true);
  }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setHold(s !== 'active'));
    return () => sub.remove();
  }, []);

  // Swipes: the pager settles on a page; read it from the offset (the web has no momentum events). Native paging
  // snaps by itself; the web settles on the nearest page once scrolling stops.
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.round(x / width);
    if (Math.abs(x - i * width) < 1) {
      if (i !== indexRef.current) {
        indexRef.current = i;
        setIndex(i);
      }
      return;
    }
    if (!NATIVE) {
      clearTimeout(settle.current);
      settle.current = setTimeout(() => list.current?.scrollToOffset({ offset: Math.max(0, Math.min(n, i)) * width, animated: true }), 140);
    }
  };

  const grow = (s: Sprout) => router.push({ pathname: '/grow-next', params: { plant: s.plantId, inspiredBy: s.growerId } });
  const progressToday = served ?? watcherProgress([], new Date());

  const renderItem = ({ item, index: i }: { item: Sprout | 'end'; index: number }) => {
    if (item === 'end') {
      return (
        <View style={{ width, height }}>
          <PlayerPage>
            <Icon name="checkmark-circle" size={48} tone="accent" />
            <Txt variant="h2" tone="onCamera" align="center" accessibilityRole="header">{t('sprouts.endTitle')}</Txt>
            <Txt tone="onCameraMuted" align="center">{n === 1 ? t('sprouts.endBodyOne') : t('sprouts.endBody', { count: n })}</Txt>
            <Txt variant="small" tone="onCameraMuted" align="center">
              {progressToday.done ? t('watch.streakDone') : t('watch.streak', { count: progressToday.growers, target: progressToday.target })}
            </Txt>
            <View style={styles.endActions}>
              <Button label={t('sprouts.again')} variant="accent" icon="replay" full onPress={() => goTo(0, false)} />
              <CameraAction label={t('sprouts.back')} onPress={onClose} />
            </View>
          </PlayerPage>
        </View>
      );
    }
    return (
      <SproutSlide
        sprout={item}
        width={width}
        height={height}
        insets={insets}
        reserve={screenReader ? 232 : 128}
        active={i === index}
        playing={playing && i === index}
        loop={playback.loop}
        paused={paused && i === index}
        position={t('sprouts.position', { n: i + 1, total: n })}
        picked={picks[item.growId]}
        reactions={reactions}
        onTogglePause={() => setPaused((p) => !p)}
        onReact={(key) => cheer(item, key as CheerReaction | null)}
        canCheer={() => guard(item)}
        onCheerEngage={setCheering}
        onGrow={() => grow(item)}
      />
    );
  };

  return (
    <View
      style={styles.player}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        if (w > 0 && h > 0 && (Math.abs(w - width) > 0.5 || Math.abs(h - height) > 0.5)) {
          setBox({ width: w, height: h });
          list.current?.scrollToOffset({ offset: indexRef.current * w, animated: false });
        }
      }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />
      <FlatList
        ref={list}
        data={[...queue, 'end' as const]}
        keyExtractor={(x) => (x === 'end' ? 'end' : x.id)}
        renderItem={renderItem}
        horizontal
        pagingEnabled={NATIVE}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={startAt}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={onScroll}
        scrollEventThrottle={32}
        onScrollBeginDrag={() => setHold(true)}
        onScrollEndDrag={() => setHold(false)}
        // At most 11 pages. The web keeps every page mounted: its paging is CSS scroll snapping, which snaps back
        // to the nearest mounted page if the target is not rendered yet.
        windowSize={NATIVE ? 3 : 25}
        initialNumToRender={NATIVE ? 2 : n + 1}
        maxToRenderPerBatch={NATIVE ? 2 : n + 1}
        extraData={[index, playing, paused, picks, playback.loop]}
        accessibilityLabel={t('watch.sprouts')}
      />

      {/* The chrome over every sprout: progress, pause, close, and Next/Previous for screen readers. */}
      <View style={[styles.chrome, { paddingTop: insets.top + space.xs }]} pointerEvents="box-none">
        <StoryBars count={n} index={Math.min(index, n)} progress={progress} still={still || atEnd} />
        <View style={styles.buttons} pointerEvents="box-none">
          {screenReader && !atEnd ? (
            <>
              <CameraButton icon="chevron-back" label={t('sprouts.prev')} onPress={() => goTo(index - 1)} disabled={index === 0} />
              <CameraButton icon="chevron-forward" label={t('sprouts.next')} onPress={() => goTo(index + 1)} />
            </>
          ) : null}
          {!atEnd ? (
            <CameraButton icon={paused ? 'play-circle-outline' : 'pause-circle-outline'} label={paused ? t('sprouts.play') : t('sprouts.pause')} onPress={() => setPaused((p) => !p)} />
          ) : null}
          <CameraButton icon="close" label={t('sprouts.close')} onPress={onClose} />
        </View>
        {!atEnd && playback.why ? (
          <View style={styles.note} pointerEvents="none" accessibilityLiveRegion="polite">
            <CameraNote icon={playback.why === 'data_saver' ? 'data-saver' : 'info-outline'}>
              {playback.why === 'data_saver' ? t('sprouts.dataSaver') : t('sprouts.screenReader')}
            </CameraNote>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const REASON: Record<SproutReason, MessageKey> = {
  following: 'sprouts.reason.following',
  nearby: 'sprouts.reason.nearby',
  similar: 'sprouts.reason.similar',
  more: 'sprouts.reason.more',
};

/** One sprout, full screen: its loop, who and where (city and band only), the plant, cheers and actions. */
function SproutSlide({ sprout: s, width, height, insets, reserve, active, playing, loop, paused, position, picked, reactions, onTogglePause, onReact, canCheer, onCheerEngage, onGrow }: {
  sprout: Sprout; width: number; height: number; insets: { top: number; bottom: number }; reserve: number; active: boolean; playing: boolean; loop: boolean;
  paused: boolean; position: string; picked?: CheerReaction; reactions: ReturnType<typeof useReactions>;
  onTogglePause: () => void; onReact: (key: string | null) => Promise<boolean>; canCheer: () => boolean; onCheerEngage: (engaged: boolean) => void; onGrow: () => void;
}) {
  const t = useT();
  const locale = usePrefs((st) => st.locale);
  const plant = getPlant(s.plantId);
  const name = plant.name[locale];
  const frames = loopFrames(s.loop, loop).map((f) => ({ day: f.day, source: f.photoUrl ? { uri: f.photoUrl } : plantPhoto(s.plantId) }));
  const score = clampVitality(s.vitality);
  const word = t(`sprouts.vital.${vitalityWord(score)}` as MessageKey);
  const day = t('home.dayOf', { n: s.day, total: s.totalDays });
  const live = t('watch.live', { time: formatIstClock(new Date(s.postedAt)) });
  const place = placeLabel(t, s.city, s.distanceBand);

  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <SproutLoop frames={frames} active={active} playing={playing} loop={loop} durationMs={SPROUT_LOOP_MS} dayLabel={(d) => t('harvest.glow.day', { n: d })} />
      <CameraFade side="top" height={insets.top + 132} />
      <CameraFade side="bottom" height={Math.min(height * 0.55, 420)} />

      {/* Tap anywhere on the picture to pause or play. */}
      <Pressable
        onPress={onTogglePause}
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={`${position}. ${s.growerNickname}, ${name}, ${day}. ${live}. ${paused ? t('sprouts.play') : t('sprouts.pause')}`}
      />
      {paused ? <PlayerBadge icon="play-circle-outline" label={t('sprouts.paused')} /> : null}

      <View style={[styles.who, { top: insets.top + 28, right: reserve }]} pointerEvents="box-none">
        <Pressable
          onPress={() => router.push({ pathname: '/grower/[id]', params: { id: s.growerId } })}
          accessibilityRole="button"
          accessibilityLabel={`${s.growerNickname}, ${place}`}
          hitSlop={6}
          style={styles.whoText}
        >
          <Txt variant="bodyStrong" tone="onCamera" numberOfLines={1}>{s.growerNickname}</Txt>
          <Txt variant="caption" tone="onCameraMuted" numberOfLines={1}>{`${t(REASON[s.reason])} · ${live}`}</Txt>
        </Pressable>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.md }]} pointerEvents="box-none">
        <VitalityChip score={score} word={word} label={t('sprouts.vitality', { score, word })} />
        <View style={styles.titleRow} pointerEvents="box-none">
          <Pressable
            style={styles.flex}
            onPress={() => router.push({ pathname: '/grow/[id]', params: { id: s.growId } })}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${day}, ${place}`}
          >
            <Txt variant="h2" tone="onCamera" numberOfLines={2}>{name}</Txt>
            <Txt variant="small" tone="onCameraMuted" numberOfLines={1}>{`${day} · ${place}`}</Txt>
          </Pressable>
        </View>
        <View style={styles.actions} pointerEvents="box-none">
          <CheerButton
            reactions={reactions}
            picked={picked}
            onReact={onReact}
            canCheer={canCheer}
            onEngage={active ? onCheerEngage : undefined}
            tone="camera"
            label={t('watch.cheerBtn')}
            cheeredLabel={(n) => t('watch.cheeredAs', { name: n })}
          />
          <CameraAction label={t('watch.grow')} icon="seedling-outline" onPress={onGrow} accessibilityLabel={`${t('watch.grow')}: ${name}`} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  player: { flex: 1, backgroundColor: colors.cameraBg, overflow: 'hidden' },
  chrome: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.md, gap: space.xs },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.xs },
  note: { alignSelf: 'stretch', marginTop: 72 },
  who: { position: 'absolute', left: space.md },
  whoText: { gap: 2, alignSelf: 'flex-start', maxWidth: '100%' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md, gap: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  endActions: { alignSelf: 'stretch', gap: space.sm, alignItems: 'center', marginTop: space.sm },
  shell: { flex: 1, backgroundColor: colors.bg },
  shellTop: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.sm },
  shellClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  shellBody: { flex: 1, justifyContent: 'center', paddingHorizontal: space.gutter },
});
