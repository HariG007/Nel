import { memo } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const TILE: SmoothSpec = { radius: 18, fill: colors.accentSoft };
const TILE_W = 64, TILE_H = 70;

/**
 * The top of Start a plant (founder's pick V4, 24 Dec 2026): one slim card with the plant's own illustration in a
 * soft tile, its name, and one line ("Herb · harvest in about 25 days"). `kicker` adds a small line above the name
 * ("Open with Sprout+"). Local art only, so it shows at once, in Lite mode too.
 */
export const PlantIntro = memo(function PlantIntro({ art, artRatio, kicker, name, line, testID }: {
  art: ImageSourcePropType; artRatio: number; kicker?: string; name: string; line: string; testID?: string;
}) {
  const artH = Math.min(TILE_H - 6, (TILE_W - 4) / artRatio);
  return (
    <View style={styles.card} testID={testID} accessible accessibilityRole="header" accessibilityLabel={[kicker, name, line].filter(Boolean).join('. ')}>
      <SmoothFill {...CARD} />
      <View style={styles.tile}>
        <SmoothFill {...TILE} />
        <Image source={art} style={{ width: artH * artRatio, height: artH, marginBottom: -4 }} resizeMode="contain" fadeDuration={0} accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.text}>
        {kicker ? <Txt variant="caption" tone="accentText" numberOfLines={1}>{kicker}</Txt> : null}
        <Txt variant="h2" numberOfLines={2}>{name}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{line}</Txt>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), ...shadow.card, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, paddingRight: space.md },
  tile: { width: TILE_W, height: TILE_H, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 18 },
  text: { flex: 1, minWidth: 0, gap: 2 },
});
