import { memo } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

/**
 * The plant fact of the day (PRD 6.7) as a quote card (founder's pick "F1", 24 Dec 2026): a big soft quote mark, the
 * line as the hero, and a byline with what it is about (the plant, or the kind of line: a tip, a thought, why it
 * matters) and the date. One round Share button.
 */
export const FactCard = memo(function FactCard({ text, about, byline, shareLabel, onShare, testID }: {
  text: string;
  /** The plant it is about, or the kind of line with its icon. */
  about: { name: string; art?: { source: ImageSourcePropType; ratio: number }; icon?: IconName };
  /** "Fact of the day · 24 Dec" */
  byline: string;
  shareLabel: string;
  onShare: () => void;
  testID?: string;
}) {
  return (
    <View style={styles.card} testID={testID ?? 'fact-card'}>
      <SmoothFill {...CARD} />
      <Txt style={styles.quote} tone="factQuote" accessible={false}>{'\u201C'}</Txt>
      <Txt variant="h3" style={styles.big}>{text}</Txt>
      <View style={styles.foot}>
        <View style={styles.tile}>
          <SmoothFill {...TILE} />
          {about.art ? (
            <Image source={about.art.source} style={{ height: 40, width: 40 * about.art.ratio, marginBottom: -3 }} resizeMode="contain" accessibilityIgnoresInvertColors />
          ) : (
            <Icon name={about.icon ?? 'bulb-outline'} size={18} tone="accentText" />
          )}
        </View>
        <View style={styles.flex}>
          <Txt variant="smallStrong" numberOfLines={1}>{about.name}</Txt>
          <Txt variant="caption" tone="textMuted" numberOfLines={1}>{byline}</Txt>
        </View>
        <Pressable onPress={onShare} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${shareLabel}: ${text}`} style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
          <Icon name="share-outline" size={18} tone="text" />
        </Pressable>
      </View>
    </View>
  );
});

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const TILE: SmoothSpec = { radius: 12, fill: colors.accentSoft };

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), padding: space.md + 2, gap: space.sm, ...shadow.card },
  flex: { flex: 1, minWidth: 0 },
  quote: { fontSize: 64, lineHeight: 64, height: 36, marginTop: -6 },
  big: { fontSize: 19, lineHeight: 27 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  tile: { width: 38, height: 38, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.95 }] },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
});
