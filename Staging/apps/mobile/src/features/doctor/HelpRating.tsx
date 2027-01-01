import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, HELP_SCORES, radius, space, type HelpScore, type MessageKey } from '@nel/shared';
import { Button, Icon, Sheet, Txt } from '../../ui';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { useSystemFlag } from '../../lib/a11y';
import { selectFeedback, successFeedback } from '../../lib/haptics';

/** Noto Emoji (SIL OFL 1.1), built by scripts/build-emoji.py at 56 dp. */
const ART: Record<HelpScore, ImageSourcePropType> = {
  little: require('../../../assets/emoji/little.webp'),
  somewhat: require('../../../assets/emoji/somewhat.webp'),
  fully: require('../../../assets/emoji/fully.webp'),
};
const EMOJI = 56;
const STAGGER = 70;
/** Sparkles only for "Fully": the moment worth a little more. Angles in degrees, spread evenly from the top. */
const SPARKS = [-90, -45, 0, 45, 90, 135, 180, 225];
const SPARK_R = 44;

/**
 * "Did it solve the problem?" after This helped: three cards with real emoji. They pop in one by one; a pick
 * bounces and wiggles its emoji, dims the others, sends a ripple (and, for Fully, a ring of sparkles) and then
 * floats gently until Done. Everything runs on the native driver; Lite mode and Reduce Motion show the same
 * states without motion, and loops stop when the sheet closes or the app leaves the screen.
 */
export function HelpRating({ visible, onClose, onDone }: {
  visible: boolean;
  /** Closed without Done: the "helped" report already stands, with no score. */
  onClose: () => void;
  onDone: (score: HelpScore | null) => void;
}) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const reduce = useSystemFlag('reduceMotion');
  const still = lite || reduce;
  const [picked, setPicked] = useState<HelpScore | null>(null);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const sent = useRef(false);

  // One set of values per card, made once.
  const anim = useMemo(() => HELP_SCORES.map(() => ({
    pop: new Animated.Value(0), // entrance 0 → 1
    focus: new Animated.Value(0), // -1 dimmed, 0 none picked, 1 picked
    bump: new Animated.Value(1), // emoji scale on pick
    wiggle: new Animated.Value(0), // -1 … 1 → rotation
    ripple: new Animated.Value(0), // 0 → 1
    float: new Animated.Value(0), // 0 → 1 → 0 loop
  })), []);
  const sparks = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => sub.remove();
  }, []);

  // Each opening starts fresh: no pick, cards pop in one by one.
  useEffect(() => {
    if (!visible) return;
    sent.current = false;
    setPicked(null);
    sparks.setValue(0);
    for (const a of anim) { a.focus.setValue(0); a.bump.setValue(1); a.wiggle.setValue(0); a.ripple.setValue(0); a.float.setValue(0); }
    if (still) { for (const a of anim) a.pop.setValue(1); return; }
    for (const a of anim) a.pop.setValue(0);
    const run = Animated.stagger(STAGGER, anim.map((a) => Animated.spring(a.pop, { toValue: 1, tension: 170, friction: 11, useNativeDriver: true })));
    const delay = setTimeout(() => run.start(), 140); // after the sheet has risen
    return () => { clearTimeout(delay); run.stop(); };
  }, [visible, still, anim, sparks]);

  // The picked emoji floats gently while the sheet is open and the app is in front.
  const pickedIndex = picked ? HELP_SCORES.indexOf(picked) : -1;
  useEffect(() => {
    const a = pickedIndex >= 0 ? anim[pickedIndex] : undefined;
    if (!a || still || !visible || !active) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a.float, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(a.float, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const delay = setTimeout(() => loop.start(), 420); // after the bounce settles
    return () => { clearTimeout(delay); loop.stop(); a.float.setValue(0); };
  }, [pickedIndex, still, visible, active, anim]);

  const pick = (score: HelpScore) => {
    if (score === picked) return;
    selectFeedback(lite);
    setPicked(score);
    const i = HELP_SCORES.indexOf(score);
    anim.forEach((a, k) => {
      const to = k === i ? 1 : -1;
      if (still) a.focus.setValue(to);
      else Animated.timing(a.focus, { toValue: to, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
    if (still) return;
    const a = anim[i];
    if (!a) return;
    a.bump.setValue(0.86);
    a.wiggle.setValue(0);
    a.ripple.setValue(0);
    Animated.parallel([
      Animated.spring(a.bump, { toValue: 1, tension: 260, friction: 6, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(a.wiggle, { toValue: -1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(a.wiggle, { toValue: 1, duration: 120, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.spring(a.wiggle, { toValue: 0, tension: 200, friction: 8, useNativeDriver: true }),
      ]),
      Animated.timing(a.ripple, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    if (score === 'fully') {
      sparks.setValue(0);
      Animated.timing(sparks, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
  };

  const done = () => {
    if (sent.current) return; // one Done per opening, however fast the taps
    sent.current = true;
    if (picked) successFeedback(lite);
    onDone(picked);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('doctor.rate.title')} scroll={false}>
      <View style={styles.body} testID="doctor-rate">
        <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('doctor.rate.title')}>
          {HELP_SCORES.map((score, i) => {
            const a = anim[i];
            if (!a) return null;
            const on = picked === score;
            const label = t(`doctor.rate.${score}` as MessageKey);
            const cardStyle = {
              opacity: Animated.multiply(a.pop, a.focus.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.55, 1, 1] })),
              transform: [
                { translateY: a.pop.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
                { scale: a.focus.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.95, 1, 1] }) },
              ],
            };
            const emojiStyle = {
              transform: [
                { translateY: a.float.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
                { scale: Animated.multiply(a.bump, a.pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] })) },
                { rotate: a.wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] }) },
              ],
            };
            return (
              <Animated.View key={score} style={[styles.cell, cardStyle]}>
                <Pressable
                  onPress={() => pick(score)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={label}
                  testID={`doctor-rate-${score}`}
                  style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && !on && styles.pressed]}
                >
                  <View style={styles.art}>
                    <Animated.View
                      pointerEvents="none"
                      style={[styles.ripple, {
                        opacity: a.ripple.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.5, 0] }),
                        transform: [{ scale: a.ripple.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.6] }) }],
                      }]}
                    />
                    {score === 'fully' && on ? SPARKS.map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      return (
                        <Animated.View
                          key={deg}
                          pointerEvents="none"
                          style={[styles.spark, {
                            opacity: sparks.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                            transform: [
                              { translateX: sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(rad) * SPARK_R] }) },
                              { translateY: sparks.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(rad) * SPARK_R] }) },
                              { scale: sparks.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1, 0.6] }) },
                            ],
                          }]}
                        >
                          <Icon name="star" size={12} tone={deg % 90 === 0 ? 'gold' : 'accent'} />
                        </Animated.View>
                      );
                    }) : null}
                    <Animated.View style={emojiStyle}>
                      <Image source={ART[score]} style={styles.emoji} accessibilityIgnoresInvertColors fadeDuration={0} />
                    </Animated.View>
                  </View>
                  <Txt variant="smallStrong" align="center" numberOfLines={2}>{label}</Txt>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
        <Button label={t('common.done')} size="lg" full onPress={done} />
      </View>
    </Sheet>
  );
}

const CARD_BORDER = 2; // the same width picked or not, so nothing shifts by a pixel

const styles = StyleSheet.create({
  body: { gap: space.lg, paddingBottom: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  cell: { flex: 1 },
  card: {
    alignItems: 'center', gap: space.sm, paddingTop: space.md, paddingBottom: space.sm, paddingHorizontal: space.xxs,
    borderRadius: radius.group, borderWidth: CARD_BORDER, borderColor: colors.border, backgroundColor: colors.surface, minHeight: 124,
  },
  cardOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  pressed: { backgroundColor: colors.surfaceMuted },
  art: { width: EMOJI, height: EMOJI, alignItems: 'center', justifyContent: 'center' },
  emoji: { width: EMOJI, height: EMOJI },
  ripple: { position: 'absolute', width: EMOJI, height: EMOJI, borderRadius: EMOJI / 2, borderWidth: 2, borderColor: colors.accent },
  spark: { position: 'absolute' },
});
