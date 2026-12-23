import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useAccordions } from '../state/accordions';
import { selectFeedback } from '../lib/haptics';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { Txt } from './Text';

const NATIVE = Platform.OS !== 'web';
const EASE = Easing.bezier(0.23, 1, 0.32, 1); // strong ease-out
const EASE_MOVE = Easing.bezier(0.77, 0, 0.175, 1); // on-screen movement (the chevron)

/**
 * A section that folds away: one light card whose header (icon, title, a one-line summary that stays useful while
 * closed, a turning chevron) opens and closes the body. The open state is remembered per id on the phone.
 *
 * - The body mounts the first time it opens and stays mounted, so what was picked inside (a calendar day) is kept.
 * - Opening measures the body, grows the card to it and fades the content in; once open, the height is natural
 *   again, so content that changes inside (a new line, Large text) is never clipped.
 * - Closed content is hidden from touch and from screen readers. The header says expanded or collapsed.
 * - Still in Lite mode and with Reduce Motion: it opens and closes at once.
 * - It can't get stuck: each open or close lands on its end state on a timer, and a body not measured in time
 *   opens at its natural height.
 */
export function Accordion({ id, icon, title, summary, trailing, children, testID }: {
  id: string;
  icon: IconName;
  title: string;
  /** One short line under the title: what is inside, so the closed card still says something. */
  summary?: string;
  /** A small thing at the end of the header, before the chevron (a count). */
  trailing?: ReactNode;
  children: ReactNode;
  testID?: string;
}) {
  const open = useAccordions((s) => !!s.open[id]);
  const toggle = useAccordions((s) => s.toggle);
  const lite = usePrefs((s) => s.lite);
  const still = useStill();

  const [mounted, setMounted] = useState(open);
  // Settled open: natural height. Anything else (closed, opening, closing): a measured, animated height.
  const [settled, setSettled] = useState(true);
  const [box, setBox] = useState(0);
  const measured = useRef(0); // the body's latest height, readable at once (state lags a render)
  const want = useRef(open); // where the latest tap asked to go
  const grow = useRef(new Animated.Value(open ? 1 : 0)).current; // JS driver: height
  const fade = useRef(new Animated.Value(open ? 1 : 0)).current; // native: content opacity and slide
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current; // native: chevron
  const waiting = useRef(false); // opened before the body was measured
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clear(); };
  }, []);

  // Lands exactly on the end state. It runs on a timer, not on the animation's callback, so an open or a close
  // always finishes, even if an animation was cut short or never reported back.
  const land = useCallback((to: 0 | 1) => {
    if (!alive.current || want.current !== (to === 1)) return;
    grow.setValue(to);
    fade.setValue(to);
    turn.setValue(to);
    setSettled(true);
  }, [fade, grow, turn]);

  const run = useCallback((to: 0 | 1) => {
    clear();
    waiting.current = false;
    grow.stopAnimation();
    fade.stopAnimation();
    turn.stopAnimation();
    if (still) { land(to); return; }
    setSettled(false);
    const ms = to ? 300 : 240;
    Animated.timing(turn, { toValue: to, duration: 240, easing: EASE_MOVE, useNativeDriver: NATIVE }).start();
    Animated.timing(fade, { toValue: to, duration: to ? 260 : 120, delay: to ? 70 : 0, easing: EASE, useNativeDriver: NATIVE }).start();
    Animated.timing(grow, { toValue: to, duration: ms, easing: EASE, useNativeDriver: false }).start();
    timers.current.push(setTimeout(() => land(to), ms + 60));
  }, [fade, grow, still, turn, land]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    want.current = open;
    if (open && measured.current === 0) {
      // Not measured yet (the body has just mounted): open as soon as it is, and never wait longer than a moment.
      waiting.current = true;
      clear();
      timers.current.push(setTimeout(() => { if (waiting.current) { waiting.current = false; land(1); } }, 400));
      return;
    }
    run(open ? 1 : 0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const onLayout = (e: LayoutChangeEvent) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    if (h <= 0) return;
    measured.current = h;
    if (h !== box) setBox(h);
    if (waiting.current && want.current) run(1);
  };

  const press = () => {
    selectFeedback(lite);
    if (!mounted) setMounted(true);
    toggle(id);
  };

  const natural = settled && open;
  const label = summary ? `${title}. ${summary}` : title;

  return (
    <View style={styles.card} testID={testID}>
      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        testID={testID ? `${testID}-head` : undefined}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <View style={styles.icon}><Icon name={icon} size={20} tone="accentText" /></View>
        <View style={styles.titles}>
          <Txt variant="h3" numberOfLines={2}>{title}</Txt>
          {summary ? <Txt variant="small" tone="textMuted" numberOfLines={1}>{summary}</Txt> : null}
        </View>
        {trailing}
        <Animated.View style={[styles.chevron, { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }]}>
          <Icon name="chevron-down" size={20} tone="textMuted" />
        </Animated.View>
      </Pressable>
      {mounted ? (
        <Animated.View
          style={natural ? null : [styles.clip, { height: grow.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(box, measured.current, 1)] }) }]}
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          aria-hidden={!open}
        >
          <Animated.View
            onLayout={onLayout}
            style={[
              natural ? null : styles.measure,
              { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] },
            ]}
          >
            <View style={styles.rule} />
            <View style={styles.body}>{children}</View>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: 14, paddingHorizontal: space.md },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  titles: { flex: 1, minWidth: 0, gap: 2 },
  chevron: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  clip: { overflow: 'hidden' },
  measure: { position: 'absolute', top: 0, left: 0, right: 0 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: space.md },
  body: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.md, gap: space.sm },
});
