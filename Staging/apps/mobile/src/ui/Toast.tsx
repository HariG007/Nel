import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { color as colors, radius, shadow, space, zIndex, type SemanticColor } from '@nel/shared';
import { usePrefs, useToast, type ToastItem, type ToastKind } from '../state/prefs';
import { selectFeedback, tapFeedback } from '../lib/haptics';
import { useT } from '../lib/i18n';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';

/**
 * Toasts (founder's pick "Title and line", 30 Dec 2026).
 *
 * - A white card rises from the bottom: a soft tile with the kind's icon, a title, an optional second line or
 *   button, and a close button. It stays 5 to 6 seconds (the store's clock), and pauses while held.
 * - Several at once stack: the newest in front, up to two plates peeking behind it, a "+N" count on the front.
 *   A new toast pushes the front one back; when the front one goes, the next rises out of the stack.
 * - Tap the stack to open it as a list (timers pause), with Clear all and Show less; tap a card to fold it again.
 *   A single toast closes on tap. Swipe a toast down to throw it away.
 * - Placement: above the tab bar and pinned main buttons, higher on the camera, and above the keyboard.
 * - Motion runs on the native driver; Lite mode and Reduce Motion show each state at once.
 */

const KIND: Record<ToastKind, { icon: IconName; tile: SemanticColor; tint: SemanticColor }> = {
  done: { icon: 'checkmark', tile: 'accentSoft', tint: 'accentText' },
  problem: { icon: 'alert-circle-outline', tile: 'warningSoft', tint: 'warningText' },
  note: { icon: 'info-outline', tile: 'surfaceMuted', tint: 'textMuted' },
};
const PEEK = 8;
const PLATES = 2;
const SPRING = { damping: 20, stiffness: 260, mass: 0.9, useNativeDriver: true } as const;

export function ToastHost() {
  const items = useToast((s) => s.items);
  const dismiss = useToast((s) => s.dismiss);
  const clear = useToast((s) => s.clear);
  const pause = useToast((s) => s.pause);
  const lite = usePrefs((s) => s.lite);
  const t = useT();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [frontH, setFrontH] = useState(64);
  const [kb, setKb] = useState(0);
  const holding = useRef(false);
  const seen = useRef(new Set<number>());
  const drag = useRef<{ id: number; y: number } | null>(null);
  const frontWas = useRef<number | null>(null);

  const live = items.filter((x) => !x.leaving);
  const leaving = items.filter((x) => x.leaving && x.id === frontWas.current);
  const front = live[0] ?? null;
  const count = live.length;

  // The keyboard covers the bottom: sit just above it while it is up.
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKb(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // One toast left (or none): the list folds back into a card.
  useEffect(() => { if (count <= 1 && open) setOpen(false); }, [count, open]);
  useEffect(() => { pause(open || holding.current); }, [open, pause]);

  // A screen reader hears each new toast once, as it arrives.
  useEffect(() => {
    if (!front || seen.current.has(front.id)) return;
    AccessibilityInfo.announceForAccessibility(front.body ? `${front.title}. ${front.body}` : front.title);
  }, [front]);

  // Remember who was in the stack this render, so the next front knows to rise from it rather than arrive.
  const wasSeen = (id: number) => seen.current.has(id);
  useEffect(() => {
    seen.current = new Set(live.map((x) => x.id));
    frontWas.current = front?.id ?? frontWas.current;
  });

  if (!items.length) return null;

  const camera = path.startsWith('/camera');
  const base = (camera ? 196 : 104) + insets.bottom;
  const bottom = Math.max(base, kb ? kb + space.sm : 0);
  const hold = (on: boolean) => { holding.current = on; pause(on || open); };

  return (
    <View pointerEvents="box-none" style={styles.layer}>
      {open ? <Scrim label={t('toast.less')} onPress={() => { selectFeedback(lite); setOpen(false); }} /> : null}
      <View pointerEvents="box-none" style={[styles.host, { bottom }]} accessibilityLiveRegion="polite">
      {open ? (
        <View style={styles.list}>
          <View style={styles.listBar}>
            <Pressable onPress={() => { selectFeedback(lite); clear(); }} accessibilityRole="button" accessibilityLabel={t('toast.clearAll')} hitSlop={8} style={({ pressed }) => [styles.listBtn, pressed && styles.pressed]}>
              <Txt variant="smallStrong">{t('toast.clearAll')}</Txt>
            </Pressable>
            <Pressable onPress={() => { selectFeedback(lite); setOpen(false); }} accessibilityRole="button" accessibilityLabel={t('toast.less')} hitSlop={8} style={({ pressed }) => [styles.listBtn, pressed && styles.pressed]}>
              <Txt variant="smallStrong">{t('toast.less')}</Txt>
              <Icon name="chevron-down" size={16} />
            </Pressable>
          </View>
          {[...live].reverse().map((x, i, all) => (
            <ToastCard
              key={x.id}
              item={x}
              enter="list"
              lift={(all.length - 1 - i) * 10}
              closeLabel={t('common.close')}
              onPress={() => { selectFeedback(lite); setOpen(false); }}
              onClose={() => dismiss(x.id)}
              onSwipe={(y) => { drag.current = { id: x.id, y }; dismiss(x.id); }}
            />
          ))}
        </View>
      ) : (
        <View pointerEvents="box-none" style={styles.stack}>
          {live.slice(1, 1 + PLATES).map((x, i) => <Plate key={x.id} depth={i + 1} height={frontH} />)}
          {leaving.map((x) => (
            <View key={`out-${x.id}`} pointerEvents="none" style={styles.out}>
              <ToastCard item={x} enter="none" exitFrom={drag.current?.id === x.id ? drag.current.y : 0} closeLabel="" />
            </View>
          ))}
          {front ? (
            <ToastCard
              key={front.id}
              item={front}
              enter={wasSeen(front.id) ? 'rise' : 'bottom'}
              more={count - 1}
              moreLabel={t('toast.more', { count: count - 1 })}
              hint={count > 1 ? t('toast.openHint') : undefined}
              closeLabel={t('common.close')}
              onLayout={setFrontH}
              onHold={hold}
              onPress={() => {
                if (count > 1) { selectFeedback(lite); setOpen(true); }
                else { tapFeedback('light', lite); dismiss(front.id); }
              }}
              onClose={() => dismiss(front.id)}
              onSwipe={(y) => { drag.current = { id: front.id, y }; dismiss(front.id); }}
            />
          ) : null}
        </View>
      )}
      </View>
    </View>
  );
}

/** Behind the open list: a soft veil that fades in, so the list reads on any screen; a tap folds the list. */
function Scrim({ label, onPress }: { label: string; onPress: () => void }) {
  const still = useStill();
  const o = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.timing(o, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [still, o]);
  return (
    <Animated.View style={[styles.scrim, { opacity: o }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.fill} />
    </Animated.View>
  );
}

/** A card peeking out behind the front one: just its edge, a step smaller each time it goes back. */
const Plate = memo(function Plate({ depth, height }: { depth: number; height: number }) {
  const still = useStill();
  const d = useRef(new Animated.Value(still ? depth : depth - 1)).current;
  useEffect(() => {
    if (still) { d.setValue(depth); return; }
    const a = Animated.spring(d, { toValue: depth, ...SPRING });
    a.start();
    return () => a.stop();
  }, [depth, still, d]);
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.plate, {
        height,
        opacity: d.interpolate({ inputRange: [0, 1, 2, 3], outputRange: [1, 0.92, 0.7, 0], extrapolate: 'clamp' }),
        transform: [
          { translateY: d.interpolate({ inputRange: [0, 3], outputRange: [0, -PEEK * 3] }) },
          { scale: d.interpolate({ inputRange: [0, 3], outputRange: [1, 0.85] }) },
        ],
      }]}
    />
  );
});

function ToastCard({ item, enter, exitFrom, lift = 0, more = 0, moreLabel, hint, closeLabel, onLayout, onHold, onPress, onClose, onSwipe }: {
  item: ToastItem;
  /** bottom: a new toast arriving; rise: coming forward out of the stack; list: opening into the list; none: leaving. */
  enter: 'bottom' | 'rise' | 'list' | 'none';
  /** For a leaving card: where a swipe let go of it. */
  exitFrom?: number;
  lift?: number;
  more?: number;
  moreLabel?: string;
  hint?: string;
  closeLabel: string;
  onLayout?: (h: number) => void;
  onHold?: (on: boolean) => void;
  onPress?: () => void;
  onClose?: () => void;
  onSwipe?: (y: number) => void;
}) {
  const still = useStill();
  const k = KIND[item.kind];
  const leaving = enter === 'none';
  const start = enter === 'bottom' ? { y: 28, s: 0.96, o: 0 } : enter === 'rise' ? { y: -PEEK, s: 0.95, o: 0.9 } : enter === 'list' ? { y: lift, s: 0.98, o: 0.4 } : { y: exitFrom ?? 0, s: 1, o: 1 };
  const y = useRef(new Animated.Value(still ? (leaving ? exitFrom ?? 0 : 0) : start.y)).current;
  const sc = useRef(new Animated.Value(still ? 1 : start.s)).current;
  const op = useRef(new Animated.Value(still ? 1 : start.o)).current;
  const pull = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (leaving) {
      if (still) { op.setValue(0); return; }
      const a = Animated.parallel([
        Animated.timing(y, { toValue: (exitFrom ?? 0) + 24, duration: 220, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }),
        Animated.timing(op, { toValue: 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(sc, { toValue: 0.97, duration: 220, useNativeDriver: true }),
      ]);
      a.start();
      return () => a.stop();
    }
    if (still) return;
    const a = Animated.parallel([
      Animated.spring(y, { toValue: 0, ...SPRING }),
      Animated.spring(sc, { toValue: 1, ...SPRING }),
      Animated.timing(op, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [leaving, still, exitFrom, y, sc, op]);

  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(!leaving && !!onSwipe)
    .activeOffsetY([-10, 10])
    .failOffsetX([-24, 24])
    .onBegin(() => onHold?.(true))
    .onUpdate((e) => pull.setValue(e.translationY < 0 ? e.translationY * 0.15 : e.translationY))
    .onEnd((e) => {
      if (e.translationY > 36 || e.velocityY > 600) { onSwipe?.(Math.max(0, e.translationY)); return; }
      if (still) pull.setValue(0);
      else Animated.spring(pull, { toValue: 0, ...SPRING }).start();
    })
    .onFinalize(() => onHold?.(false));

  const label = item.body ? `${item.title}. ${item.body}` : item.title;
  const card = (
    <Animated.View
      onLayout={onLayout ? (e) => onLayout(Math.round(e.nativeEvent.layout.height)) : undefined}
      style={[styles.card, { opacity: op, transform: [{ translateY: Animated.add(y, pull) }, { scale: sc }] }]}
      testID={leaving ? undefined : 'toast'}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => onHold?.(true)}
        onPressOut={() => onHold?.(false)}
        disabled={leaving || !onPress}
        accessibilityRole="alert"
        accessibilityLabel={more > 0 && moreLabel ? `${label}. ${moreLabel}` : label}
        accessibilityHint={hint}
        style={styles.main}
      >
        <View style={[styles.tile, { backgroundColor: colors[k.tile] }]}>
          <Icon name={k.icon} size={18} tone={k.tint} />
        </View>
        <View style={styles.text}>
          <Txt variant="bodyStrong" numberOfLines={2}>{item.title}</Txt>
          {item.body ? <Txt variant="small" tone="textMuted" numberOfLines={3}>{item.body}</Txt> : null}
          {item.action ? (
            <Pressable
              onPress={() => { item.action?.onPress(); onClose?.(); }}
              accessibilityRole="button"
              accessibilityLabel={item.action.label}
              hitSlop={10}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <Txt variant="smallStrong" tone="accentText">{item.action.label}</Txt>
            </Pressable>
          ) : null}
        </View>
      </Pressable>
      {more > 0 ? (
        <View style={styles.more} importantForAccessibility="no" accessibilityElementsHidden>
          <Txt variant="caption" tone="textMuted" fixed>{`+${more}`}</Txt>
        </View>
      ) : null}
      {onClose && !leaving ? (
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} hitSlop={8} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <Icon name="close" size={18} tone="textMuted" />
        </Pressable>
      ) : null}
    </Animated.View>
  );
  return onSwipe && !leaving ? <GestureDetector gesture={pan}>{card}</GestureDetector> : card;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: zIndex.toast },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  fill: { flex: 1 },
  host: { position: 'absolute', left: space.md, right: space.md },
  stack: { justifyContent: 'flex-end' },
  out: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  list: { gap: space.xs },
  listBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  listBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.card },
  plate: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 18, borderCurve: 'continuous', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow.card },
  card: {
    flexDirection: 'row', alignItems: 'flex-start', minHeight: 60, paddingLeft: 12, paddingRight: 4, paddingVertical: 10,
    borderRadius: 18, borderCurve: 'continuous', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow.float,
  },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: 2 },
  tile: { width: 32, height: 32, borderRadius: 10, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  text: { flex: 1, minWidth: 0, gap: 2, paddingTop: 5 },
  action: { alignSelf: 'flex-start', marginTop: 4, paddingVertical: 2 },
  more: { minWidth: 26, height: 20, marginTop: 8, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
