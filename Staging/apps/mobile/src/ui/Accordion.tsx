import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useAccordions } from '../state/accordions';
import { selectFeedback } from '../lib/haptics';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

/** The accordion's card, with smooth corners. */
const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };

const NATIVE = Platform.OS !== 'web';
const EASE = Easing.bezier(0.23, 1, 0.32, 1); // strong ease-out
const EASE_MOVE = Easing.bezier(0.77, 0, 0.175, 1); // on-screen movement (the chevron)

/**
 * A section that folds away: one light card whose header (icon, title, a one-line summary that stays useful while
 * closed, a turning chevron) opens and closes the body. The open state is remembered per id on the phone.
 *
 * Built so taps can never leave it half way, however fast they come:
 * - The body shows or hides at once with its real, natural height (no measured or animated height to interrupt),
 *   so the card is always exactly the size of what it holds, Large text and changing content included.
 * - On top of that, the content slides and fades in and the chevron turns, on the native thread. Every tap stops
 *   the running animation and starts from a known value, so a burst of taps simply lands on the last state.
 * - The body mounts the first time it opens and stays mounted, so what was picked inside (a calendar day) is kept;
 *   closed, it is out of the layout, out of reach of touch and of screen readers. The header says expanded or not.
 * - Lite mode and Reduce Motion: no slide, no turn; it simply opens and closes.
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
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current; // chevron
  const reveal = useRef(new Animated.Value(open ? 1 : 0)).current; // content slide and fade

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    turn.stopAnimation();
    reveal.stopAnimation();
    const to = open ? 1 : 0;
    if (still) {
      turn.setValue(to);
      reveal.setValue(to);
      return undefined;
    }
    const spin = Animated.timing(turn, { toValue: to, duration: 220, easing: EASE_MOVE, useNativeDriver: NATIVE });
    spin.start();
    let show: Animated.CompositeAnimation | null = null;
    if (open) {
      reveal.setValue(0);
      show = Animated.timing(reveal, { toValue: 1, duration: 260, easing: EASE, useNativeDriver: NATIVE });
      show.start();
    } else {
      reveal.setValue(0);
    }
    return () => { spin.stop(); show?.stop(); };
  }, [open, still, turn, reveal]);

  const press = () => {
    selectFeedback(lite);
    if (!mounted) setMounted(true);
    toggle(id);
  };

  const label = summary ? `${title}. ${summary}` : title;

  return (
    <View style={styles.card} testID={testID}>
      <SmoothFill {...CARD} />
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
        <View
          style={open ? null : styles.hidden}
          pointerEvents={open ? 'auto' : 'none'}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
          aria-hidden={!open}
        >
          <Animated.View style={{ opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }}>
            <View style={styles.rule} />
            <View style={styles.body}>{children}</View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

/**
 * A card that opens something else (a sheet, a page), styled exactly like a closed Accordion so the two sit together
 * as one family: icon tile, title, one-line summary and a round chevron pointing onward.
 */
export function LinkCard({ icon, title, summary, onPress, testID }: {
  icon: IconName; title: string; summary?: string; onPress: () => void; testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const label = summary ? `${title}. ${summary}` : title;
  return (
    <View style={styles.card} testID={testID}>
      <SmoothFill {...CARD} />
      <Pressable
        onPress={() => { selectFeedback(lite); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <View style={styles.icon}><Icon name={icon} size={20} tone="accentText" /></View>
        <View style={styles.titles}>
          <Txt variant="h3" numberOfLines={2}>{title}</Txt>
          {summary ? <Txt variant="small" tone="textMuted" numberOfLines={2}>{summary}</Txt> : null}
        </View>
        <View style={styles.chevron}><Icon name="chevron-forward" size={20} tone="textMuted" /></View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64, paddingVertical: 14, paddingHorizontal: space.md },
  pressed: { backgroundColor: colors.surfaceMuted },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  titles: { flex: 1, minWidth: 0, gap: 2 },
  chevron: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  hidden: { display: 'none' },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginHorizontal: space.md },
  body: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.md, gap: space.sm },
});
