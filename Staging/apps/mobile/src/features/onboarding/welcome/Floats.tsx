import { memo, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { CHEER_EMOJI, color as colors, radius, shadow, type CheerReaction, type MascotId, type MessageKey } from '@nel/shared';
import { useT } from '../../../lib/i18n';
import { Icon, MascotFace, SCREEN_W, Txt } from '../../../ui';
import { CHEER_BUTTON, CHEER_LANDS } from './PhoneScreens';

/** Where the phone sits on screen, so the floating pieces can sit around it at the same proportions on any phone. */
export type PhoneBox = { left: number; top: number; w: number; h: number };
type Beat = Animated.Value;
const at = (b: Beat, from: number, to: number, out: [number, number] = [0, 1]) =>
  b.interpolate({ inputRange: [from, to], outputRange: out, extrapolate: 'clamp' });

/**
 * The pieces floating in front of the phone on each Welcome page (founder's picks, 26 Dec 2026): small white chips
 * like the app's own, a neighbour's name tag with their cheer, the certificate. They are the nearest layer: as the
 * pages are dragged they travel furthest (the pager's `x`), and each page's `beat` makes them arrive and act. All
 * opacity and transforms on the native thread. Placed as fractions of the phone, so they hug it on every size.
 */
export const Floats = memo(function Floats({ page, beat, x, width, box }: { page: number; beat: Beat; x: Animated.Value; width: number; box: PhoneBox }) {
  const range = [(page - 1) * width, page * width, (page + 1) * width];
  const fade = x.interpolate({ inputRange: range, outputRange: [0, 1, 0], extrapolate: 'clamp' });
  const drift = x.interpolate({ inputRange: range, outputRange: [width * 0.45, 0, -width * 0.45], extrapolate: 'clamp' });
  const P = (fx: number, fy: number) => ({ left: box.left + box.w * fx, top: box.top + box.h * fy });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade, transform: [{ translateX: drift }] }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {page === 0 ? <Page0 beat={beat} P={P} /> : null}
      {page === 1 ? <Page1 beat={beat} P={P} /> : null}
      {page === 2 ? <Page2 beat={beat} P={P} box={box} /> : null}
      {page === 3 ? <Page3 beat={beat} P={P} /> : null}
    </Animated.View>
  );
});

type Place = (fx: number, fy: number) => { left: number; top: number };
const pop = (b: Beat, from: number, rot = 0) => ({
  opacity: at(b, from, from + 0.06),
  transform: [{ rotate: `${rot}deg` }, { scale: b.interpolate({ inputRange: [from, from + 0.07, from + 0.12], outputRange: [0.6, 1.06, 1], extrapolate: 'clamp' }) }],
});

function Chip({ icon, children, tint }: { icon: ReactNode; children: ReactNode; tint: 'today' | 'goldSoft' }) {
  return (
    <View style={styles.chip}>
      <View style={[styles.chipIcon, { backgroundColor: colors[tint] }]}>{icon}</View>
      {children}
    </View>
  );
}

function Page0({ beat, P }: { beat: Beat; P: Place }) {
  const t = useT();
  return (
    <Animated.View style={[styles.abs, P(0.52, 0.655), pop(beat, 0.62)]}>
      <Chip tint="today" icon={<Icon name="checkmark" size={13} tone="text" />}><Txt variant="smallStrong" fixed>{t('onb.m.done', { n: 4 })}</Txt></Chip>
    </Animated.View>
  );
}

function Page1({ beat, P }: { beat: Beat; P: Place }) {
  const t = useT();
  const n3 = at(beat, 0.82, 0.88, [1, 0]);
  const n4 = at(beat, 0.82, 0.88);
  return (
    <>
      <Animated.View style={[styles.abs, P(0.55, 0.21), pop(beat, 0.7, 3)]}>
        <Chip tint="today" icon={<Icon name="checkmark" size={13} tone="text" />}><Txt variant="smallStrong" fixed>{t('onb.m.snapped', { n: 4 })}</Txt></Chip>
      </Animated.View>
      <Animated.View style={[styles.abs, P(-0.2, 0.354), pop(beat, 0.04, -4)]}>
        <Chip tint="goldSoft" icon={<Icon name="flame" size={13} tone="gold" />}>
          <View>
            <Animated.View style={{ opacity: n3 }}><Txt variant="smallStrong" fixed>{t('onb.m.streak', { n: 3 })}</Txt></Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: n4 }]}><Txt variant="smallStrong" fixed>{t('onb.m.streak', { n: 4 })}</Txt></Animated.View>
          </View>
        </Chip>
      </Animated.View>
    </>
  );
}

// Three neighbours, not four (founder, 26 Dec 2026): two on the left and one on the right, staggered down the phone
// so no two sit at the same height and none covers the post's photo.
// `edge`: the nearest a left-hand tag may come to the screen's edge, so a wide phone never pushes it off screen;
// the two left tags sit at different depths, so the three read as a loose zig-zag, not a column.
const TAGS: Array<{ id: MascotId; name: 'meena' | 'divya' | 'ravi'; cheer: CheerReaction; fx: number; fy: number; rot: number; edge: number }> = [
  { id: 'woman-scarf', name: 'meena', cheer: 'mist', fx: -0.2, fy: 0.27, rot: -5, edge: 14 },
  { id: 'woman-curls', name: 'divya', cheer: 'sprout', fx: 0.67, fy: 0.42, rot: 4, edge: 0 },
  { id: 'man-cap', name: 'ravi', cheer: 'sunshine', fx: -0.12, fy: 0.6, rot: 3, edge: 30 },
];
/** The tag is about this wide; its cheer leaves from its right end. */
const TAG_EMOJI_X = 84;

function Page2({ beat, P, box }: { beat: Beat; P: Place; box: PhoneBox }) {
  const t = useT();
  // The cheer button, from the screen's design points to the screen (the frame's inset is 8.2 of 216).
  const s = (box.w - 2 * 8.2 * (box.w / 216)) / SCREEN_W;
  const inset = 8.2 * (box.w / 216);
  const btn = { x: box.left + inset + CHEER_BUTTON.x * s, y: box.top + inset + CHEER_BUTTON.y * s };
  return (
    <>
      {TAGS.map((g, k) => {
        const side = g.fx < 0.3 ? -1 : 1;
        const raw = P(g.fx, g.fy);
        const pos = { left: Math.max(g.edge, raw.left), top: raw.top };
        const from = 0.04 + k * 0.07;
        const enter = at(beat, from, from + 0.16);
        const land = CHEER_LANDS[k] ?? 0.76;
        const fly = at(beat, land - 0.1, land);
        const dx = btn.x - (pos.left + TAG_EMOJI_X);
        const dy = btn.y - (pos.top + 17);
        return (
          <View key={g.name} style={StyleSheet.absoluteFill}>
            <Animated.View style={[styles.abs, pos, {
              opacity: enter,
              transform: [
                { translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [side * 80, 0] }) },
                { rotate: enter.interpolate({ inputRange: [0, 1], outputRange: [`${g.rot + side * 14}deg`, `${g.rot}deg`] }) },
                { scale: enter.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.8, 1.04, 1] }) },
              ],
            }]}>
              <View style={styles.chip}>
                <View style={styles.tagFace}><MascotFace id={g.id} size={20} /></View>
                <Txt variant="smallStrong" fixed>{t(`onb.m.n.${g.name}` as MessageKey)}</Txt>
                <Text allowFontScaling={false} style={styles.emoji}>{CHEER_EMOJI[g.cheer]}</Text>
              </View>
            </Animated.View>
            {/* The cheer itself, flying in an arc from the tag to the post's cheer button. */}
            <Animated.View style={[styles.abs, { left: pos.left + TAG_EMOJI_X - 8, top: pos.top + 8 }, {
              opacity: fly.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
                { translateY: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, dy * 0.5 - 40, dy] }) },
                { scale: fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.3, 0.6] }) },
              ],
            }]}>
              <Text allowFontScaling={false} style={styles.emoji}>{CHEER_EMOJI[g.cheer]}</Text>
            </Animated.View>
          </View>
        );
      })}
    </>
  );
}

function Page3({ beat, P }: { beat: Beat; P: Place }) {
  const t = useT();
  const slide = at(beat, 0.3, 0.62);
  return (
    <Animated.View style={[styles.abs, P(0.57, 0.435), styles.cert, {
      opacity: slide,
      transform: [
        { translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] }) },
        { rotate: slide.interpolate({ inputRange: [0, 1], outputRange: ['4deg', '-8deg'] }) },
      ],
    }]}>
      <Txt variant="caption" fixed style={styles.certKicker}>{t('onb.m.cert')}</Txt>
      <Txt variant="h3" fixed style={styles.certName}>{t('onb.w.cheerName')}</Txt>
      <Txt variant="caption" fixed tone="textMuted">{t('onb.m.certSub')}</Txt>
      <View style={styles.certMedal}><Txt variant="caption" fixed style={styles.certMedalN}>1</Txt></View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingLeft: 7, paddingRight: 12, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.float },
  chipIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tagFace: { width: 22, height: 22, borderRadius: 11, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  emoji: { fontSize: 13, lineHeight: 18 },
  cert: { width: 142, height: 100, borderRadius: 9, padding: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.goldSoft, ...shadow.float },
  certKicker: { fontSize: 7.5, letterSpacing: 2, textTransform: 'uppercase', color: colors.goldInk, fontWeight: '700' },
  certName: { marginTop: 4, fontSize: 15 },
  certMedal: { position: 'absolute', right: 9, bottom: 9, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  certMedalN: { fontWeight: '800', color: colors.goldInk },
});
