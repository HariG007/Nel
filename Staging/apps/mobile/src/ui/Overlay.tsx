import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { OnSurfaceProvider } from './Shell';

/** The iOS sheet curve for the panel; a strong ease-out for the scrim. Both run on the native driver. */
const SHEET_EASE = Easing.bezier(0.32, 0.72, 0, 1);
const SCRIM_EASE = Easing.bezier(0.23, 1, 0.32, 1);
const OPEN_MS = 300;
const SCRIM_MS = 200;
const CLOSE_MS = 220;
/** The start height's limit, as a share of the screen. */
const FIT = 0.85;
/** Below this much extra room, a sheet does not bother growing. */
const MIN_GROW = 24;

/** What a sheet's scroller reports to its sheet, and how it is driven (one scroller per sheet). */
type SheetScrollLink = {
  gesture: ReturnType<typeof Gesture.Simultaneous>;
  /** The scroll offset, written by the scroller on the native driver: it moves the panel, so nothing runs per frame in JS. */
  scrollY: Animated.Value;
  /** Room above the content while the sheet can grow: the panel's start height sits this far down. */
  top: number;
  /** Room below the content when a filling sheet is taller than its content, so it can still scroll to full height. */
  bottom: number;
  /** Where the scroller snaps: at its start height or full height, never halfway (undefined when it cannot grow). */
  snap?: number[];
  /** Holds the scroller still on screen while the panel around it moves (so the finger never fights the panel). */
  counter: Animated.AnimatedInterpolation<number>;
  onViewport: (h: number) => void;
  onContent: (h: number) => void;
  onScroll: (y: number) => void;
  register: (r: unknown) => void;
  /** The scroller left (the sheet switched content): measure from scratch. */
  onDetach: () => void;
  /** Keeps a SheetFooter at the bottom you can see while the sheet sits at its start height. */
  footerShift: Animated.AnimatedInterpolation<number>;
  /** A tap in the room above the content (the dimmed area over a sheet that has not grown yet) closes the sheet. */
  outside: () => void;
  outsideLabel: string;
};
const SheetScrollContext = createContext<SheetScrollLink | null>(null);

/**
 * The scroller inside a sheet. `Sheet` uses it for its own content; a sheet with `scroll={false}` (a button pinned
 * under its list) uses it in place of ScrollView, so it grows to full height and pulls down to close like every other
 * sheet. Outside a sheet it is a plain ScrollView.
 *
 * Inside a sheet that can grow (founder, 1 Jan 2027, like LinkedIn's sheets): the scroller never moves on screen. The
 * panel, its title and its footer move around it, driven by the scroll offset on the native driver: the first part of
 * a scroll grows the sheet (the content rides up with it), the rest scrolls the content. A finger on a scroller that
 * itself moves reads that movement as more scrolling and the two fight (the sheet "juggles"); a still scroller cannot.
 */
export function SheetScrollView({ children, onLayout, onContentSizeChange, onScroll, scrollEnabled, style, contentContainerStyle, ...rest }: ScrollViewProps) {
  const link = useContext(SheetScrollContext);
  const detach = link?.onDetach;
  useEffect(() => () => detach?.(), [detach]);
  const latest = useRef({ link, onScroll });
  latest.current = { link, onScroll };
  const scrollY = link?.scrollY;
  const onScrollEvent = useMemo(() => (scrollY ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      latest.current.link?.onScroll(e.nativeEvent.contentOffset.y);
      latest.current.onScroll?.(e);
    },
  }) : undefined), [scrollY]);
  if (!link) {
    return <ScrollView {...rest} style={style} contentContainerStyle={contentContainerStyle} onLayout={onLayout} onContentSizeChange={onContentSizeChange} onScroll={onScroll} scrollEnabled={scrollEnabled}>{children}</ScrollView>;
  }
  return (
    <GestureDetector gesture={link.gesture}>
      <Animated.ScrollView
        ref={link.register}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        {...rest}
        style={[style, { transform: [{ translateY: link.counter }] }]}
        contentContainerStyle={link.bottom ? { paddingBottom: link.bottom } : undefined}
        bounces={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        scrollEnabled={scrollEnabled !== false}
        snapToOffsets={link.snap}
        snapToStart={link.snap ? true : undefined}
        snapToEnd={link.snap ? false : undefined}
        onLayout={(e) => { link.onViewport(e.nativeEvent.layout.height); onLayout?.(e); }}
        onContentSizeChange={onContentSizeChange}
        onScroll={onScrollEvent}
      >
        {/* The room above the content. The still scroller reaches up over the dimmed area while the sheet sits at its
            start height, so this room answers taps there the way the dimmed area would: it closes the sheet (founder,
            2 Jan 2027). A drag still scrolls, so it grows the sheet. Screen readers use the dimmed area's own Close. */}
        {link.top > 0 ? (
          <Pressable
            onPress={link.outside}
            style={{ height: link.top }}
            accessibilityRole="none"
            accessibilityLabel={link.outsideLabel}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            testID="sheet-outside"
          />
        ) : null}
        {/* The content itself is measured here, without the room above it. */}
        <View style={contentContainerStyle} onLayout={(e) => link.onContent(e.nativeEvent.layout.height)}>{children}</View>
      </Animated.ScrollView>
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

type Geo = { start: number; full: number; grows: boolean; pad: number };
const FLAT: Geo = { start: 0, full: 0, grows: false, pad: 0 };
type SheetMoves = {
  setDrag: (v: number) => void;
  /** To full height (true) or back to the start height, by scrolling the content. */
  to: (full: boolean) => void;
  back: () => void;
  close: () => void;
  settle: (ty: number, vy: number, raw: number) => void;
};

/**
 * Bottom sheet. The scrim fades in place at one fixed intensity (`overlay`) while only the panel rises; closing plays
 * the same in reverse and can be interrupted.
 *
 * Two heights (founder, 27 Dec 2026; reworked 1 Jan 2027 after it juggled on Android): it opens at its content's
 * height, up to 85% of the screen. When the content is longer than that, scrolling it grows the sheet to full height,
 * filling the screen up behind the status bar with square top corners, then the content scrolls; scrolling back to the
 * top brings it down again. It rests only at one of the two heights (the scroller snaps). All of it follows the scroll
 * on the native driver, with the scroller held still, so it stays smooth on low-end phones.
 *
 * Closing: tap the scrim, press Back, drag the handle or title down, or pull the content down from its top. From full
 * height a short pull on the handle goes back to the start height and a long pull or a flick closes; from the start
 * height a pull past a quarter of the panel or a flick closes, anything less springs back. A flick up on the handle
 * grows the sheet. Reduce Motion fades the panel in and out; Lite mode moves at once.
 */
export function Sheet({ visible, onClose, title, children, scroll = true, start = FIT, fill = false, icon, closeButton, tone = 'surface', onHidden, eyebrow, subtitle }: {
  visible: boolean; onClose: () => void; title: string; children: ReactNode;
  /** False when the content brings its own scroller (use SheetScrollView for it). */
  scroll?: boolean;
  /** The most of the screen it opens at (0.85 by default; the insight sheets open at half, founder 1 Jan 2027). */
  start?: number;
  /** Grow to the whole screen on scroll even when the content is shorter than that (the insight sheets). */
  fill?: boolean;
  /** A round icon before the title. */
  icon?: IconName;
  /** A Close button at the end of the title row (the title row stays put while the content scrolls). */
  closeButton?: boolean;
  /** 'bg' for content made of white cards (the insight sheets); the default is a white panel. */
  tone?: 'surface' | 'bg';
  /** Called once the sheet has fully gone after closing (a sheet that is its own route goes back then). */
  onHidden?: () => void;
  /** A small label above the title (the step-by-step sheet's badge). */
  eyebrow?: ReactNode;
  /** One short line under the title, in the header (so it sits close under it and never scrolls off). */
  subtitle?: string;
}) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [panelH, setPanelH] = useState(0);
  const [geo, setGeo] = useState<Geo>(FLAT);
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
  const hidden = useRef(onHidden);
  hidden.current = onHidden;
  const fillRef = useRef(fill);
  fillRef.current = fill;
  const scrim = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  // The sheet's scroller, for growing or shrinking it by a handle flick (only scrollTo is used).
  const scroller = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);

  // The sheet's own area (the modal covers the whole screen, status bar included). Android's window height leaves the
  // status bar out, so taking it off again left a gap at the top of a full sheet (founder, 2 Jan 2027): the real
  // area is measured, and the window height only stands in until then. A keyboard that resizes the window never
  // shrinks it (the lift handles the keyboard).
  const [areaH, setAreaH] = useState(0);
  const screenH = areaH || winH;
  const onArea = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (!(h > 0)) return;
    setAreaH((was) => (Math.abs(was - h) < 1 || (was && h < was && Keyboard.isVisible()) ? was : h));
  }, []);
  const maxStart = Math.round(screenH * Math.min(FIT, Math.max(0.3, start)));
  // Full height fills the screen: the panel stops under the status bar and a cap fills the bar behind it.
  const maxFull = Math.round(screenH - insets.top);
  const delta = geo.grows ? geo.full - geo.start : 0;

  // Everything the gestures need, read fresh at the moment they need it.
  const live = useRef({ onClose, lite, delta, geo, panelH, expanded: false, dragNow: 0, scrollY: 0, base: 0 });
  Object.assign(live.current, { onClose, lite, delta, geo, panelH });

  // ── Measuring ───────────────────────────────────────────────────────────────────────────────────────────────────
  // The sheet's "chrome" (handle, title, padding, any pinned footer) is the panel minus its scroller's window, taken
  // only from the plain layout (no fixed height), where the panel is never taller than the start limit. While the
  // sheet can grow it is frozen, and the decision rests on chrome + content alone (the content measured without the
  // room above it): the panel's own size never feeds back into it, so a late size report (Android sends them
  // asynchronously) cannot start a flip-flop. Hysteresis on top: it starts growing at MIN_GROW of extra room and stops
  // only below half of that.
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
    // A filling sheet (the insights) grows to the whole screen once its content is longer than the start height,
    // with room below short content so the scroll can still carry it there.
    const full = fillRef.current && natural > start ? maxFull : Math.min(natural, maxFull);
    const room = full - start;
    const grows = geoNow.current.grows ? room >= MIN_GROW / 2 : room >= MIN_GROW;
    const pad = grows ? Math.max(0, full - natural) : 0;
    const next = { start, full, grows, pad };
    setGeo((g) => (Math.abs(g.start - next.start) < 1 && Math.abs(g.full - next.full) < 1 && g.grows === next.grows && Math.abs(g.pad - next.pad) < 1 ? g : next));
  };
  const schedule = useRef(() => {
    if (m.current.raf) return;
    m.current.raf = requestAnimationFrame(() => { m.current.raf = 0; measure.current(); });
  }).current;
  useEffect(() => () => { if (m.current.raf) cancelAnimationFrame(m.current.raf); }, []);
  // A new screen size (rotation, split screen) or status bar: measure again.
  useEffect(() => schedule(), [maxStart, maxFull, fill, schedule]);
  // Content that shrank below the start height cannot stay grown.
  useEffect(() => { if (!geo.grows) live.current.expanded = false; }, [geo.grows]);

  // ── Opening and closing ─────────────────────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!visible) return;
    setMounted(true);
    drag.setValue(0);
    scrollY.setValue(0);
    live.current.expanded = false;
    live.current.dragNow = 0;
    live.current.scrollY = 0;
  }, [visible, drag, scrollY]);

  useEffect(() => {
    if (!mounted) return;
    const to = visible ? 1 : 0;
    if (lite) {
      scrim.setValue(to);
      lift.setValue(to);
      if (!visible) { setMounted(false); hidden.current?.(); }
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(scrim, { toValue: to, duration: visible ? SCRIM_MS : CLOSE_MS, easing: SCRIM_EASE, useNativeDriver: true }),
      Animated.timing(lift, { toValue: to, duration: visible ? (reduceMotion ? SCRIM_MS : OPEN_MS) : CLOSE_MS, easing: SHEET_EASE, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => {
      if (finished && !visible) { setMounted(false); hidden.current?.(); }
    });
    return () => anim.stop();
  }, [visible, mounted, lite, reduceMotion, scrim, lift]);

  // ── Moving between the two heights, springing back, closing ─────────────────────────────────────────────────────
  const moves = useMemo(() => {
    const mv: SheetMoves = {
      setDrag: (v: number) => { live.current.dragNow = v; drag.setValue(v); },
      to: (full: boolean) => {
        const L = live.current;
        try { scroller.current?.scrollTo({ y: full ? L.delta : 0, animated: !L.lite }); } catch { /* the scroller is gone */ }
        mv.back();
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
      // Where a drag that just ended goes, from how far it went (ty, down is positive, never below 0), how fast (vy)
      // and the finger's own travel (raw, for a flick up on the handle).
      settle: (ty: number, vy: number, raw: number) => {
        const L = live.current;
        if (L.geo.grows && !L.expanded) {
          if (raw < -40 || vy < -700) return mv.to(true);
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
  }, [drag]);

  // The handle and title: down to go back or close, a flick up to grow. Built once; they read `live`.
  const handlePan = useMemo(() => Gesture.Pan()
    .runOnJS(true)
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onUpdate((e) => moves.setDrag(Math.max(0, e.translationY)))
    .onEnd((e) => moves.settle(live.current.dragNow, e.velocityY, e.translationY)), [moves]);

  // The content: it scrolls (and, while it can, grows the sheet on the native driver); only a pull down from its very
  // top moves the whole sheet.
  const contentGesture = useMemo(() => {
    const native = Gesture.Native();
    const pan = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetY([-10, 10])
      .failOffsetX([-24, 24])
      .onStart((e) => { live.current.base = live.current.scrollY > 0.5 ? e.translationY : 0; })
      .onUpdate((e) => {
        const L = live.current;
        if (L.scrollY > 0.5 && L.dragNow === 0) { L.base = e.translationY; return; }
        moves.setDrag(Math.max(0, e.translationY - L.base));
      })
      .onEnd((e) => { if (live.current.dragNow !== 0) moves.settle(live.current.dragNow, e.velocityY, 0); })
      .simultaneousWithExternalGesture(native);
    return Gesture.Simultaneous(native, pan);
  }, [moves]);

  // How far below full height the panel sits: all of delta at the start height, none once scrolled that far.
  // (A sheet that cannot grow keeps them at a constant, still on the animated graph.)
  const offset = useMemo(() => scrollY.interpolate(delta > 0 ? { inputRange: [0, delta], outputRange: [delta, 0], extrapolate: 'clamp' } : { inputRange: [0, 1], outputRange: [0, 0], extrapolate: 'clamp' }), [scrollY, delta]);
  const counter = useMemo(() => scrollY.interpolate(delta > 0 ? { inputRange: [0, delta], outputRange: [-delta, 0], extrapolate: 'clamp' } : { inputRange: [0, 1], outputRange: [0, 0], extrapolate: 'clamp' }), [scrollY, delta]);
  // The cap behind the status bar and the square corners, faded in over the last bit of growing.
  const fullness = useMemo(() => scrollY.interpolate(delta > 0 ? { inputRange: [Math.max(0, delta - 20), delta], outputRange: [0, 1], extrapolate: 'clamp' } : { inputRange: [0, 1], outputRange: [0, 0], extrapolate: 'clamp' }), [scrollY, delta]);
  // The scroller's reports, stable for the sheet's life (its clean-up must run only when it really goes away).
  const reports = useRef({
    onViewport: (h: number) => { m.current.viewport = Math.round(h); schedule(); },
    onContent: (h: number) => { m.current.content = Math.round(h); schedule(); },
    onDetach: () => { m.current.viewport = 0; m.current.content = 0; m.current.chrome = 0; scroller.current = null; schedule(); },
    register: (r: unknown) => {
      const c = r as { scrollTo?: unknown } | null;
      scroller.current = c && typeof c.scrollTo === 'function' ? (c as { scrollTo: (o: { y: number; animated?: boolean }) => void }) : null;
    },
    onScroll: (y: number) => {
      const L = live.current;
      L.scrollY = y;
      L.expanded = L.geo.grows && y >= L.delta - 1;
    },
  }).current;

  const link = useMemo<SheetScrollLink>(() => ({
    gesture: contentGesture,
    scrollY,
    top: delta,
    bottom: geo.pad,
    snap: delta > 0 ? [delta] : undefined,
    counter,
    footerShift: counter,
    outside: () => live.current.onClose(),
    outsideLabel: t('common.close'),
    ...reports,
  }), [contentGesture, scrollY, delta, geo.pad, counter, reports, t]);

  // Until the panel is measured it waits a full screen below, so it never flashes in place.
  const shown = geo.grows ? geo.full : panelH;
  const translateY = Animated.add(Animated.add(lift.interpolate({ inputRange: [0, 1], outputRange: [shown || screenH, 0] }), offset), drag);
  const panelMotion = reduceMotion ? { opacity: lift, transform: [{ translateY: Animated.add(offset, drag) }] } : { transform: [{ translateY }] };
  const size = geo.grows ? { height: geo.full } : { maxHeight: maxStart };
  const body = <OnSurfaceProvider>{children}</OnSurfaceProvider>;

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.backdropWrap} onLayout={onArea}>
        <Animated.View style={[styles.backdrop, { opacity: scrim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} />
        </Animated.View>
        <Animated.View
          ref={panelRef}
          onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); m.current.panel = h; setPanelH(h); schedule(); }}
          style={[styles.sheet, tone === 'bg' && styles.sheetBg, size, { paddingBottom: (scroll ? 0 : space.lg) + (lift_ > 0 ? space.sm : insets.bottom), marginBottom: lift_ }, panelMotion]}
          accessibilityViewIsModal
          testID="sheet-panel"
        >
          {/* Only a sheet whose full height reaches the top fills the status bar and squares its corners. */}
          {geo.grows && geo.full >= maxFull - 1 ? (
            <Animated.View pointerEvents="none" testID="sheet-cap" style={[styles.cap, tone === 'bg' && styles.sheetBg, { top: -insets.top, height: insets.top + radius.xl, opacity: fullness }]} />
          ) : null}
          <View style={styles.headWrap}>
            <GestureDetector gesture={handlePan}>
              <View style={styles.head} testID="sheet-head">
                <View style={styles.handle} />
                {eyebrow ? <View style={styles.eyebrow}>{eyebrow}</View> : null}
                {icon || closeButton ? (
                  <View style={[styles.titleRow, closeButton ? styles.titleRowClose : null]}>
                    {icon ? <View style={styles.titleIcon}><Icon name={icon} size={20} tone="accentText" /></View> : null}
                    <Txt variant="h2" accessibilityRole="header" numberOfLines={2} style={styles.titleText}>{title}</Txt>
                  </View>
                ) : (
                  <Txt variant="h2">{title}</Txt>
                )}
                {subtitle ? <Txt variant="body" tone="textMuted" style={[styles.subtitle, closeButton ? styles.titleRowClose : null]}>{subtitle}</Txt> : null}
              </View>
            </GestureDetector>
            {/* Close sits beside the drag area, not in it, so a tap is always a tap. */}
            {closeButton ? (
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10} testID="sheet-close" style={({ pressed }) => [styles.closeBtn, pressed && styles.closePressed]}>
                <Icon name="close" size={22} />
              </Pressable>
            ) : null}
          </View>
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

const styles = StyleSheet.create({
  backdropWrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space.lg, paddingTop: space.xs, gap: space.md },
  head: { gap: space.md, paddingTop: space.xs, paddingBottom: space.xxs },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  sheetBg: { backgroundColor: colors.bg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // The badge sits close over the title it belongs to (the head's gap is for the handle).
  eyebrow: { flexDirection: 'row', marginBottom: -space.xs },
  // The line reads as the title's subtitle: close under it (the head's gap is for the handle).
  subtitle: { marginTop: -space.sm },
  titleIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  titleText: { flex: 1, minWidth: 0 },
  // Above the scroller: at the start height the scroller is lifted over the title (its empty top keeps it still while
  // the panel grows), and without this it would take the taps meant for Close and the handle.
  headWrap: { position: 'relative', zIndex: 2 },
  titleRowClose: { paddingRight: 44 },
  closeBtn: { position: 'absolute', right: -10, bottom: space.xxs - 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  closePressed: { opacity: 0.6 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollBody: { gap: space.md, paddingBottom: space.lg },
  footer: { backgroundColor: colors.surface, zIndex: 1 },
  footerFill: { position: 'absolute', left: -space.lg, right: -space.lg, top: 0, bottom: -480, backgroundColor: colors.surface },
  cap: { position: 'absolute', left: 0, right: 0, backgroundColor: colors.surface },
});
