import { memo } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { Icon } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

/**
 * Five looks for the plant fact of the day (founder's options F1 to F5, 23 Dec 2026), to be tried on the device
 * before one is chosen. Same content in each: the fact, who it is about, the date, Share, and a "Draft" tag for a fact
 * the expert has not reviewed yet.
 *
 * F1 quote card · F2 "Did you know?" · F3 deep green story card · F4 sticky note · F5 editorial line (no card).
 */
export type FactLook = 'f1' | 'f2' | 'f3' | 'f4' | 'f5';

export interface FactStyleProps {
  look: FactLook;
  text: string;
  /** The plant it is about (its name and art), or none for a general tip. */
  plant?: { name: string; art: ImageSourcePropType; ratio: number } | null;
  general: string;
  /** "Fact of the day · 23 Dec", "Nel's note, 23 Dec", "Did you know?", "Today's plant fact" */
  byline: string;
  note: string;
  didYouKnow: string;
  today: string;
  draft?: string;
  shareLabel: string;
  onShare: () => void;
}

const WHITE: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const LIME: SmoothSpec = { radius: radius.lg, fill: colors.factLime };
const DEEP: SmoothSpec = { radius: radius.lg, fill: colors.factDeep };
const TILE: SmoothSpec = { radius: 12, fill: colors.accentSoft };

function Draft({ label, dark }: { label?: string; dark?: boolean }) {
  if (!label) return null;
  return (
    <View style={[styles.draft, dark && styles.draftDark]}>
      <Txt variant="caption" fixed tone={dark ? 'factDeepSoft' : 'textMuted'}>{label}</Txt>
    </View>
  );
}

function ShareRound({ label, onShare, tone = 'quiet' }: { label: string; onShare: () => void; tone?: 'quiet' | 'note' }) {
  return (
    <Pressable onPress={onShare} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.round, tone === 'note' && styles.roundNote, pressed && styles.pressed]}>
      <Icon name="share-outline" size={18} tone={tone === 'note' ? 'warningText' : 'text'} />
    </Pressable>
  );
}

export const FactStyle = memo(function FactStyle(p: FactStyleProps) {
  const share = `${p.shareLabel}: ${p.text}`;
  if (p.look === 'f1') {
    return (
      <View style={[styles.card, smoothBox(WHITE), styles.lift]} testID="fact-f1">
        <SmoothFill {...WHITE} />
        <View style={styles.headRow}>
          <Txt style={styles.quote} tone="factQuote" accessible={false}>{'\u201C'}</Txt>
          <Draft label={p.draft} />
        </View>
        <Txt variant="h3" style={styles.big}>{p.text}</Txt>
        <View style={styles.foot}>
          {p.plant ? (
            <View style={styles.tile}>
              <SmoothFill {...TILE} />
              <Image source={p.plant.art} style={{ height: 40, width: 40 * p.plant.ratio, marginBottom: -3 }} resizeMode="contain" accessibilityIgnoresInvertColors />
            </View>
          ) : (
            <View style={styles.tile}><SmoothFill {...TILE} /><Icon name="bulb-outline" size={18} tone="accentText" /></View>
          )}
          <View style={styles.flex}>
            <Txt variant="smallStrong" numberOfLines={1}>{p.plant ? p.plant.name : p.general}</Txt>
            <Txt variant="caption" tone="textMuted" numberOfLines={1}>{p.byline}</Txt>
          </View>
          <ShareRound label={share} onShare={p.onShare} />
        </View>
      </View>
    );
  }
  if (p.look === 'f2') {
    return (
      <View style={[styles.card, smoothBox(LIME), styles.clip]} testID="fact-f2">
        <SmoothFill {...LIME} />
        <View style={styles.bulb} pointerEvents="none"><Icon name="bulb-outline" size={112} tone="factLimeMark" /></View>
        <View style={styles.headRow}>
          <View style={styles.limeTag}><Txt variant="smallStrong" fixed tone="factLimeInk">{p.didYouKnow}</Txt></View>
          <Draft label={p.draft} />
        </View>
        <Txt variant="h3" style={styles.big}>{p.text}</Txt>
        <Pressable onPress={p.onShare} accessibilityRole="button" accessibilityLabel={share} style={({ pressed }) => [styles.pill, styles.pillDark, pressed && styles.pressed]}>
          <Icon name="share-outline" size={16} tone="textOnPrimary" />
          <Txt variant="smallStrong" tone="textOnPrimary">{p.shareLabel}</Txt>
        </Pressable>
      </View>
    );
  }
  if (p.look === 'f3') {
    return (
      <View style={[styles.card, smoothBox(DEEP), styles.clip, styles.deep]} testID="fact-f3">
        <SmoothFill {...DEEP} />
        {p.plant ? (
          <Image source={p.plant.art} style={[styles.peek, { height: 150, width: 150 * p.plant.ratio }]} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : null}
        <View style={styles.headRow}>
          <Txt variant="smallStrong" tone="factDeepSoft">{p.today}</Txt>
          <Draft label={p.draft} dark />
        </View>
        <Txt variant="h2" tone="textOnPrimary" style={p.plant ? styles.deepText : null}>{p.text}</Txt>
        <Pressable onPress={p.onShare} accessibilityRole="button" accessibilityLabel={share} style={({ pressed }) => [styles.pill, styles.pillLight, pressed && styles.pressed]}>
          <Icon name="share-outline" size={16} tone="text" />
          <Txt variant="smallStrong">{p.shareLabel}</Txt>
        </Pressable>
      </View>
    );
  }
  if (p.look === 'f4') {
    return (
      <View style={styles.noteWrap} testID="fact-f4">
        <View style={styles.note}>
          <View style={styles.tape} />
          <View style={styles.headRow}>
            <View style={styles.flex} />
            <Draft label={p.draft} />
          </View>
          <Txt variant="h3" style={styles.big}>{p.text}</Txt>
          <View style={styles.foot}>
            <Txt variant="small" tone="warningText" style={styles.flex} numberOfLines={1}>{p.note}</Txt>
            <ShareRound label={share} onShare={p.onShare} tone="note" />
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.editorial} testID="fact-f5">
      <View style={styles.headRow}>
        <Txt variant="caption" tone="textMuted" style={styles.flex} numberOfLines={1}>{p.byline}</Txt>
        <Draft label={p.draft} />
      </View>
      <Txt variant="h2">{p.text}</Txt>
      <Pressable onPress={p.onShare} hitSlop={8} accessibilityRole="button" accessibilityLabel={share} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
        <Icon name="share-outline" size={18} tone="text" />
        <Txt variant="smallStrong">{p.shareLabel}</Txt>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { padding: space.md + 2, gap: space.sm },
  lift: { ...shadow.card },
  clip: { overflow: 'hidden' },
  flex: { flex: 1, minWidth: 0 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 24 },
  quote: { fontSize: 64, lineHeight: 64, height: 36, marginTop: -6, flex: 1 },
  big: { fontSize: 19, lineHeight: 27 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  tile: { width: 38, height: 38, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  roundNote: { backgroundColor: colors.factTape },
  pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  draft: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong },
  draftDark: { borderColor: colors.factDeepSoft },
  bulb: { position: 'absolute', right: -22, bottom: -24 },
  limeTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.today, marginRight: 'auto' },
  pill: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 14, borderRadius: radius.pill, marginTop: space.xs },
  pillDark: { backgroundColor: colors.primary },
  pillLight: { backgroundColor: colors.surface },
  deep: { minHeight: 220 },
  deepText: { paddingRight: 74 },
  peek: { position: 'absolute', right: -16, bottom: -26 },
  noteWrap: { paddingTop: 10, paddingHorizontal: 6 },
  note: {
    backgroundColor: colors.factNote, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 6, borderBottomRightRadius: 22,
    padding: space.md + 4, paddingTop: space.lg, gap: space.sm, transform: [{ rotate: '-1.4deg' }], ...shadow.raised,
  },
  tape: { position: 'absolute', top: -10, alignSelf: 'center', width: 80, height: 22, backgroundColor: colors.factTape, transform: [{ rotate: '2deg' }] },
  editorial: { gap: space.sm, paddingVertical: space.xs },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 },
});
