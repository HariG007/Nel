import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex } from '@nel/shared';
import { usePrefs, useToast } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { HEADER_BAR, OnSurfaceProvider } from './Shell';

/** The iOS sheet curve for the panel; a strong ease-out for the scrim. Both run on the native driver. */
const SHEET_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const SCRIM_EASE = Easing.bezier(0.23, 1, 0.32, 1);
const OPEN_MS = 300;
const SCRIM_MS = 200;
const CLOSE_MS = 220;
const DETENT_MS = 300;
/** The start height's limit, as a share of the screen. */
const FIT = 0.85;
/** Below this much extra room, a sheet does not bother growing. */
const MIN_GROW = 24;

/** What a sheet's scroller reports to its sheet, and how it is driven (one scroller per sheet). */
type SheetScrollLink = {
  gesture: ReturnType<typeof Gesture.Simultaneous>;
  scrollEnabled: boolean;
  /** At the start height the scroller's window stops at the bottom you can see (the rest of the panel is below it). */
  spare: number;
  onViewport: (h: number) => void;
  onContent: (h: number) => void;
  onScroll: (y: number) => void;
  /** The scroller left (the sheet switched content): measure from scratch. */
  onDetach: () => void;
  /** Keeps a SheetFooter at the bottom you can see while the sheet sits at its start height. */
  footerShift: Animated.AnimatedInterpolation<number> | Animated.AnimatedMultiplication;
};
const SheetScrollContext = createContext<SheetScrollLink | null>(null);

/**
 * The scroller inside a sheet. `Sheet` uses it for its own content; a sheet with `scroll={false}` (a button pinned
 * under its list) uses it in place of ScrollView, so it grows to full height and pulls down to close like every other
 * sheet. Outside a sheet it is a plain ScrollView.
 */
export function SheetScrollView({ children, onLayout, onContentSizeChange, onScroll, scrollEnabled, style, ...rest }: ScrollViewProps) {
  const link = useContext(SheetScrollContext);
  const detach = link?.onDetach;
  useEffect(() => () => detach?.(), [detach]);
  if (!link) {
    return <ScrollView {...rest} style={style} onLayout={onLayout} onContentSizeChange={onContentSizeChange} onScroll={onScroll} scrollEnabled={scrollEnabled}>{children}</ScrollView>;
  }
  return (
    <GestureDetector gesture={link.gesture}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        {...rest}
        style={[style, link.spare ? { marginBottom: link.spare } : null]}
        bounces={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        scrollEnabled={link.scrollEnabled && scrollEnabled !== false}
        onLayout={(e) => { link.onViewport(e.nativeEvent.layout.height); onLayout?.(e); }}
        onContentSizeChange={(w, h) => { link.onContent(h); onContentSizeChange?.(w, h); }}
        onScroll={(e) => { link.onScroll(e.nativeEvent.contentOffset.y); onScroll?.(e); }}
      >
        {children}
      </ScrollView>
    </GestureDetector>
  );
}

/**
 * A sheet's pinned footer (the main button under a SheetScrollView). At the start height of a sheet that can grow it
 * stays at the bottom you can see, over the content's hidden end; at full height it is simply last.
 */
export function SheetFooter({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const link = useContext(SheetScrollContext);
  if (!link) return <View style={style}>{children}</View>;
  return (
    <Animated.View style={[styles.footer, style, { transform: [{ translateY: link.footerShift }] }]}>
      <View pointerEvents="none" style={styles.footerFill} />
      {children}
    </Animated.View>
  );
}

type Geo = { start: number; full: number; grows: boolean };
const FLAT: Geo = { start: 0, full: 0, grows: false };
type SheetMoves = {
  setDrag: (v: number) => void;
  /** To full height (true) or back to the start height. */
  to: (full: boolean) => void;
  back: () => void;
  close: () => void;
  settle: (ty: number, vy: number) => void;
};

/**
 * Bottom sheet. The scrim fades in place at one fixed intensity (`overlay`) while only the panel rises; closing plays
 * the same in reverse and can be interrupted.
 *
 * Two heights (founder, 27 Dec 2026): it opens at its content's height, up to 85% of the screen. When the content is
 * longer than that, scrolling the content grows the sheet to full height (just under the status bar), and then the
 * content scrolls. On a phone the sheet follows the finger up and settles at full height; on the web, or with a screen
 * reader, the content scrolls at once and the sheet grows with the first scroll.
 *
 * Closing: tap the scrim, press Back, drag the handle or title down, or pull the content down from its top. From full
 * height a short pull goes back to the start height and a long pull or a flick closes; from the start height a pull past
 * a quarter of the panel or a flick closes, anything less springs back. Reduce Motion fades the panel in and out;
 * Lite mode moves at once.
 */
export function Sheet({ visible, onClose, title, children, scroll = true }: {
  visible: boolean; onClose: () => void; title: string; children: ReactNode;
  /** False when the content brings its own scroller (use SheetScrollView for it). */
  scroll?: boolean;
}) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const screenReader = useSystemFlag('screenReader');
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [panelH, setPanelH] = useState(0);
  const [geo, setGeo] = useState<Geo>(FLAT);
  const [expanded, setExpanded] = useState(false);
  const [spare, setSpare] = useState(0);
  // The keyboard (a field in the sheet): the panel lifts by exactly what the keyboard would hide, measured on screen,
  // so it is right whether or not the phone already resized the window for it.
  const [lift_, setLift] = useState(0);
  const panelRef = useRef<ComponentRef<typeof View> | null>(null);
  useEffect(() => {
    if (!mounted) return;
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEv, (e) => {
      const top = e.endCoordinates.screenY;
      panelRef.current?.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        const hidden = Math.round(y + h - top);
        setLift((was) => Math.max(0, hidden + was));
      });
    });
    const hide = Keyboard.addListener(hideEv, () => setLift(0));
    return () => { show.remove(); hide.remove(); setLift(0); };
  }, [mounted]);
  const scrim = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  /** 1 at the start height, 0 at full height. */
  const detent = useRef(new Animated.Value(1)).current;

  const maxStart = Math.round(winH * FIT);
  const maxFull = Math.round(winH - insets.top - space.sm);
  const delta = geo.grows ? geo.full - geo.start : 0;
  const lockScroll = geo.grows && !expanded && Platform.OS !== 'web' && !screenReader;

  // Everything the gestures need, read fresh at the moment they need it.
  const live = useRef({ onClose, lite, delta, geo, panelH, lockScroll, expanded: false, dragNow: 0, scrollY: 0, base: 0 });
  Object.assign(live.current, { onClose, lite, delta, geo, panelH, lockScroll });

  // ── Measuring ───────────────────────────────────────────────────────────────────────────────────────────────────
  // The sheet's "chrome" (handle, title, padding, any pinned footer) is the panel minus its scroller's window, taken
  // only from the plain layout (no fixed height, no spare), where the panel is never taller than the start limit. While
  // the sheet can grow it is frozen, and the decision rests on chrome + content alone: the panel's own size never feeds
  // back into it, so a late size report from the previous layout (Android sends them asynchronously) cannot start a
  // flip-flop. Hysteresis on top: it starts growing at MIN_GROW of extra room and stops only below half of that.
  const m = useRef({ panel: 0, viewport: 0, content: 0, chrome: 0, raf: 0 });
  const geoNow = useRef(geo);
  geoNow.current = geo;
  const measure = useRef(() => {});
  measure.current = () => {
    const { panel, viewport, content } = m.current;
    if (!content || (!m.current.chrome && (!panel || !viewport))) { setGeo((g) => (g.grows ? FLAT : g)); return; }
    if (!geoNow.current.grows && panel && viewport && panel <= maxStart + 1 && viewport < panel) m.current.chrome = panel - viewport;
    const chrome = m.current.chrome;
    if (!chrome) return;
    const natural = Math.round(chrome + content);
    const start = Math.min(natural, maxStart);
    const full = Math.min(natural, maxFull);
    const room = full - start;
    const grows = geoNow.current.grows ? room >= MIN_GROW / 2 : room >= MIN_GROW;
    const next = { start, full, grows };
    setGeo((g) => (Math.abs(g.start - next.start) < 1 && Math.abs(g.full - next.full) < 1 && g.grows === next.grows ? g : next));
  };
  const schedule = useRef(() => {
    if (m.current.raf) return;
    m.current.raf = requestAnimationFrame(() => { m.current.raf = 0; measure.current(); });
  }).current;
  useEffect(() => () => { if (m.current.raf) cancelAnimationFrame(m.current.raf); }, []);
  // A new screen size (rotation, split screen) or status bar: measure again.
  useEffect(() => schedule(), [maxStart, maxFull, schedule]);

  // Content that shrank below the start height cannot stay grown; at the start height the window ends on screen.
  useEffect(() => {
    if (!geo.grows && live.current.expanded) {
      live.current.expanded = false;
      setExpanded(false);
      detent.setValue(1);
    }
    setSpare(geo.grows && !live.current.expanded ? geo.full - geo.start : 0);
  }, [geo, detent]);

  // ── Opening and closing ─────────────────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!visible) return;
    setMounted(true);
    drag.setValue(0);
    detent.setValue(1);
    live.current.expanded = false;
    live.current.dragNow = 0;
    live.current.scrollY = 0;
    setExpanded(false);
    setSpare(live.current.delta);
  }, [visible, drag, detent]);

  useEffect(() => {
    if (!mounted) return;
    const to = visible ? 1 : 0;
    if (lite) {
      scrim.setValue(to);
      lift.setValue(to);
      if (!visible) setMounted(false);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(scrim, { toValue: to, duration: visible ? SCRIM_MS : CLOSE_MS, easing: SCRIM_EASE, useNativeDriver: true }),
      Animated.timing(lift, { toValue: to, duration: visible ? (reduceMotion ? SCRIM_MS : OPEN_MS) : CLOSE_MS, easing: SHEET_EASE, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => anim.stop();
  }, [visible, mounted, lite, reduceMotion, scrim, lift]);

  // ── Moving between the two heights, springing back, closing ─────────────────────────────────────────────────────
  const moves = useMemo(() => {
    const mv: SheetMoves = {
      setDrag: (v: number) => { live.current.dragNow = v; drag.setValue(v); },
      to: (full: boolean) => {
        const L = live.current;
        L.expanded = full;
        L.dragNow = 0;
        setExpanded(full);
        // Growing: the window takes the whole panel at once (the new part is still below the screen). Going back: it
        // shrinks once the panel has settled, so nothing on screen moves.
        if (full) setSpare(0);
        const settled = () => { if (!live.current.expanded) setSpare(live.current.delta); };
        if (L.lite) { detent.setValue(full ? 0 : 1); drag.setValue(0); if (!full) settled(); return; }
        Animated.parallel([
          Animated.timing(detent, { toValue: full ? 0 : 1, duration: DETENT_MS, easing: SHEET_EASE, useNativeDriver: true }),
          Animated.timing(drag, { toValue: 0, duration: DETENT_MS, easing: SHEET_EASE, useNativeDriver: true }),
        ]).start(({ finished }) => { if (finished && !full) settled(); });
      },
      back: () => {
        const L = live.current;
        L.dragNow = 0;
        if (L.lite) drag.setValue(0);
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true, tension: 220, friction: 22 }).start();
      },
      close: () => {
        const L = live.current;
        L.onClose();
        // The panel leaves from where the finger let go; the offset clears once it is gone.
        L.dragNow = 0;
        if (L.lite) drag.setValue(0);
        else Animated.timing(drag, { toValue: 0, duration: 0, delay: CLOSE_MS + 40, useNativeDriver: true }).start();
      },
      // Where a drag that just ended goes, from how far it went (ty, down is positive) and how fast (vy).
      settle: (ty: number, vy: number) => {
        const L = live.current;
        if (L.geo.grows && !L.expanded) {
          if (ty < -Math.min(60, L.delta * 0.3) || vy < -700) return mv.to(true);
          if (ty > Math.max(80, L.geo.start * 0.25) || vy > 900) return mv.close();
          return mv.back();
        }
        if (L.geo.grows && L.expanded) {
          if (ty > L.delta + Math.max(80, L.geo.start * 0.25) || vy > 1800) return mv.close();
          if (ty > Math.min(80, L.delta * 0.3) || vy > 700) return mv.to(false);
          return mv.back();
        }
        if (ty > Math.max(80, L.panelH * 0.25) || vy > 900) return mv.close();
        return mv.back();
      },
    };
    return mv;
  }, [detent, drag]);

  // The handle and title: up to full height (when the content is longer than the start height), down to go back or
  // close. Built once; they read the latest values through `live`.
  const handlePan = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onUpdate((e) => {
      const L = live.current;
      const lowest = L.geo.grows && !L.expanded ? -L.delta : 0;
      moves.setDrag(Math.max(lowest, e.translationY));
    })
    .onEnd((e) => moves.settle(live.current.dragNow, e.velocityY)), [moves]);

  // The content: on a phone at the start height the sheet follows the finger (up to grow, down to close) and the
  // content waits; otherwise the content scrolls, and only a pull down from its very top moves the sheet.
  const contentGesture = useMemo(() => {
    const native = Gesture.Native();
    const pan = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetY([-10, 10])
      .failOffsetX([-24, 24])
      .onStart((e) => { live.current.base = live.current.scrollY > 0.5 ? e.translationY : 0; })
      .onUpdate((e) => {
        const L = live.current;
        if (L.lockScroll) { moves.setDrag(Math.max(-L.delta, e.translationY)); return; }
        if (L.scrollY > 0.5 && L.dragNow === 0) { L.base = e.translationY; return; }
        moves.setDrag(Math.max(0, e.translationY - L.base));
      })
      .onEnd((e) => { if (live.current.dragNow !== 0) moves.settle(live.current.dragNow, e.velocityY); })
      .simultaneousWithExternalGesture(native);
    return Gesture.Simultaneous(native, pan);
  }, [moves]);

  const offset = useMemo(() => detent.interpolate({ inputRange: [0, 1], outputRange: [0, delta] }), [detent, delta]);
  // Pulled up toward full height, the footer stays put at the bottom of the screen until the sheet settles.
  const dragUp = useMemo(() => drag.interpolate({ inputRange: [-1, 0], outputRange: [-1, 0], extrapolateLeft: 'extend', extrapolateRight: 'clamp' }), [drag]);
  const footerShift = useMemo(() => Animated.multiply(Animated.add(offset, dragUp), -1), [offset, dragUp]);
  // The scroller's reports, stable for the sheet's life (its clean-up must run only when it really goes away).
  const reports = useRef({
    onViewport: (h: number) => { m.current.viewport = Math.round(h); schedule(); },
    onContent: (h: number) => { m.current.content = Math.round(h); schedule(); },
    onDetach: () => { m.current.viewport = 0; m.current.content = 0; m.current.chrome = 0; schedule(); },
  }).current;

  const link = useMemo<SheetScrollLink>(() => ({
    gesture: contentGesture,
    footerShift,
    ...reports,
    spare,
    scrollEnabled: !lockScroll,
    onScroll: (y) => {
      const L = live.current;
      L.scrollY = y;
      // On the web or with a screen reader the content scrolls straight away: the first scroll grows the sheet.
      if (y > 2 && L.geo.grows && !L.expanded) moves.to(true);
    },
  }), [contentGesture, lockScroll, moves, footerShift, reports, spare]);

  // Until the panel is measured it waits a full screen below, so it never flashes in place. Off screen means the
  // height you can see: the start height, or all of it when grown.
  const shown = geo.grows ? (expanded ? geo.full : geo.start) : panelH;
  const translateY = Animated.add(Animated.add(lift.interpolate({ inputRange: [0, 1], outputRange: [shown || winH, 0] }), offset), drag);
  const panelMotion = reduceMotion ? { opacity: lift, transform: [{ translateY: Animated.add(offset, drag) }] } : { transform: [{ translateY }] };
  const size = geo.grows ? { height: geo.full } : { maxHeight: maxStart };
  const body = <OnSurfaceProvider>{children}</OnSurfaceProvider>;

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.backdropWrap}>
        <Animated.View style={[styles.backdrop, { opacity: scrim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
        </Animated.View>
        <Animated.View
          ref={panelRef}
          onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); m.current.panel = h; setPanelH(h); schedule(); }}
          style={[styles.sheet, size, { paddingBottom: (scroll ? 0 : space.lg) + (lift_ > 0 ? space.sm : insets.bottom), marginBottom: lift_ }, panelMotion]}
          accessibilityViewIsModal
          testID="sheet-panel"
        >
          <GestureDetector gesture={handlePan}>
            <View style={styles.head}>
              <View style={styles.handle} />
              <Txt variant="h2">{title}</Txt>
            </View>
          </GestureDetector>
          <SheetScrollContext.Provider value={link}>
            {scroll ? (
              <SheetScrollView style={styles.scroll} contentContainerStyle={styles.scrollBody}>
                {body}
              </SheetScrollView>
            ) : body}
          </SheetScrollContext.Provider>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * Rendered once at the root. Sits above the tab bar on tab screens; on full-screen flows (no tab bar, a main
 * button pinned at the bottom) it sits at the top so it never covers that button.
 */
export function ToastHost() {
  const message = useToast((s) => s.message);
  const clear = useToast((s) => s.clear);
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const top = path.startsWith('/onboarding') || path.startsWith('/camera') || path.startsWith('/check-in') || path.startsWith('/grow-next');
  if (!message) return null;
  return (
    <Pressable
      onPress={clear}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.toast, top ? { top: insets.top + HEADER_BAR + space.xxs } : { bottom: 104 + insets.bottom }]}
    >
      <Txt variant="small" tone="textOnPrimary">{message}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdropWrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space.lg, paddingTop: space.xs, gap: space.md },
  head: { gap: space.md, paddingTop: space.xs, paddingBottom: space.xxs },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollBody: { gap: space.md, paddingBottom: space.lg },
  footer: { backgroundColor: colors.surface, zIndex: 1 },
  footerFill: { position: 'absolute', left: -space.lg, right: -space.lg, top: 0, bottom: -480, backgroundColor: colors.surface },
  toast: { position: 'absolute', left: space.md, right: space.md, backgroundColor: colors.primary, borderRadius: radius.md, padding: space.md, zIndex: zIndex.toast, ...shadow.float },
});
