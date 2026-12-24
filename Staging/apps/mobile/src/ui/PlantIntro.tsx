import { memo } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { DotGrid } from './DotGrid';
import { Icon, type IconName } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const H = 188;
const ART_H = 168;

/**
 * The top of Start a plant (founder, 24 Dec 2026): one soft card with the plant's own illustration standing on the
 * right, and on the left its kind, its name and a few facts as quiet chips ("About 30 days", "Herb"). Local art only,
 * so it shows at once, in Lite mode too, and costs no data.
 */
export const PlantIntro = memo(function PlantIntro({ art, artRatio, kicker, name, facts, testID }: {
  art: ImageSourcePropType;
  artRatio: number;
  /** A short line above the name ("Start a plant", "Opened by Sprout+"). */
  kicker?: string;
  name: string;
  facts: Array<{ icon: IconName; label: string }>;
  testID?: string;
}) {
  const artW = Math.min(ART_H * artRatio, 168);
  return (
    <View style={styles.card} testID={testID} accessible accessibilityRole="header" accessibilityLabel={[name, ...facts.map((f) => f.label)].join('. ')}>
      <SmoothFill {...CARD} />
      <View style={styles.wash} pointerEvents="none">
        <LinearGradient colors={[colors.accentSoft, colors.surface]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
        <DotGrid height={H} gap={12} />
      </View>
      <Image source={art} style={[styles.art, { width: artW, height: ART_H }]} resizeMode="contain" fadeDuration={0} accessibilityIgnoresInvertColors />
      <View style={[styles.text, { marginRight: artW * 0.78 }]}>
        {kicker ? <Txt variant="smallStrong" tone="accentText" numberOfLines={1}>{kicker}</Txt> : null}
        <Txt variant="h1" numberOfLines={3}>{name}</Txt>
        <View style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} style={styles.fact}>
              <Icon name={f.icon} size={13} tone="textMuted" />
              <Txt variant="caption" tone="textMuted" numberOfLines={1}>{f.label}</Txt>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), ...shadow.card, minHeight: H, overflow: 'hidden', justifyContent: 'center' },
  wash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  art: { position: 'absolute', right: 4, bottom: -6 },
  text: { padding: space.md + 2, gap: space.xs },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.xxs },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
