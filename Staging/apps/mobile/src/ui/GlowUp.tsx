import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { useT } from '../lib/i18n';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { Txt } from './Text';
import { Icon } from './Icon';

export interface GlowFrame {
  day: number;
  source: ImageSourcePropType;
  /** The day's line (the plant's voice); shown over days without their own photo. */
  caption: string | null;
  /** A photo the grower took that day, not the plant's stand-in picture. */
  real: boolean;
}

/** How long each day stays on screen. */
const FRAME_MS = 900;

/**
 * The glow-up (PRD 5.4): the plant's days played in order like a short reel, with story-style progress bars and a
 * day chip. Tap to pause or play. Lite mode and Reduce Motion show Day 1 next to the last day instead of playing.
 */
export function GlowUp({ frames }: { frames: GlowFrame[] }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const still = lite || reduceMotion || frames.length < 2;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const n = frames.length;
  const first = frames[0];
  const last = frames[n - 1];

  useEffect(() => {
    if (still || !playing) return;
    const id = setInterval(() => setI((x) => (x + 1) % n), FRAME_MS);
    return () => clearInterval(id);
  }, [still, playing, n]);

  if (!first || !last) return null;
  const label = t('harvest.glow.label', { from: first.day, to: last.day });

  if (still) {
    return (
      <View style={styles.compare} accessible accessibilityRole="image" accessibilityLabel={label}>
        {(n > 1 ? [first, last] : [first]).map((f) => (
          <View key={f.day} style={styles.half}>
            {!lite ? <Image source={f.source} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
            <View style={styles.chip}><Txt variant="smallStrong" tone="onCamera" fixed>{t('harvest.glow.day', { n: f.day })}</Txt></View>
          </View>
        ))}
      </View>
    );
  }

  const f = frames[i] ?? first;
  return (
    <Pressable
      onPress={() => setPlaying((p) => !p)}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${playing ? t('harvest.glow.pause') : t('harvest.glow.play')}`}
      style={styles.reel}
    >
      <Image source={f.source} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      <View style={styles.bars} pointerEvents="none">
        {frames.map((x, k) => <View key={x.day} style={[styles.bar, k <= i && styles.barOn]} />)}
      </View>
      <View style={styles.foot} pointerEvents="none">
        <View style={styles.chipInline}><Txt variant="smallStrong" tone="onCamera" fixed>{t('harvest.glow.day', { n: f.day })}</Txt></View>
        {f.caption && !f.real ? <Txt variant="bodyStrong" tone="onCamera" numberOfLines={2}>{f.caption}</Txt> : null}
      </View>
      {!playing ? (
        <View style={styles.paused} pointerEvents="none"><Icon name="pause-circle-outline" size={44} tone="onCamera" /></View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  reel: { aspectRatio: 4 / 5, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.cameraBg },
  bars: { position: 'absolute', top: space.sm, left: space.sm, right: space.sm, flexDirection: 'row', gap: 3 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.onCameraMuted, opacity: 0.45 },
  barOn: { backgroundColor: colors.onCamera, opacity: 1 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.md, gap: space.xs, backgroundColor: colors.cameraScrim },
  chipInline: { alignSelf: 'flex-start' },
  paused: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  compare: { flexDirection: 'row', gap: space.xs, aspectRatio: 8 / 5 },
  half: { flex: 1, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.accentSoft },
  chip: { position: 'absolute', left: space.xs, bottom: space.xs, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 4 },
});
