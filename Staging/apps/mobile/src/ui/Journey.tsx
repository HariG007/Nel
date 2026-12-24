import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { Icon } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };

export type JourneyTone = 'start' | 'daily' | 'watch' | 'end';
export interface JourneyStep { key: string; tone: JourneyTone; kicker: string; title: string; body?: string; here?: string }

/**
 * A plant's journey from Day 1 to harvest (Start a plant, founder's pick V4, 24 Dec 2026): one card, a dot for each
 * stage on a fine line, a small caps kicker ("DAY 1", "EVERY DAY", "WATCH FOR", "DAY 21 TO 28"), the step and one
 * line. `here` marks where an already-growing plant is ("You are here · Day 6"). Static: nothing animates.
 */
export const Journey = memo(function Journey({ steps, label }: { steps: JourneyStep[]; label: string }) {
  return (
    <View style={styles.card} accessibilityLabel={label} testID="journey">
      <SmoothFill {...CARD} />
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <View key={s.key} style={styles.step} accessible accessibilityLabel={[s.kicker, s.title, s.body, s.here].filter(Boolean).join('. ')}>
            <View style={styles.rail}>
              <View style={[styles.dot, DOT[s.tone]]} />
              {last ? null : <View style={styles.line} />}
            </View>
            <View style={[styles.text, !last && styles.gap]}>
              <Txt variant="caption" tone={s.tone === 'start' ? 'accentText' : s.tone === 'watch' ? 'warningText' : 'textMuted'} style={styles.kicker}>{s.kicker}</Txt>
              <Txt variant="bodyStrong">{s.title}</Txt>
              {s.body ? <Txt variant="small" tone="textMuted">{s.body}</Txt> : null}
              {s.here ? (
                <View style={styles.here} testID="journey-here">
                  <Icon name="seedling" size={12} tone="accentText" />
                  <Txt variant="caption" tone="accentText" fixed>{s.here}</Txt>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
});

const DOT = StyleSheet.create({
  start: { backgroundColor: colors.accent },
  daily: { borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.surface },
  watch: { borderWidth: 2, borderColor: colors.warning, backgroundColor: colors.surface },
  end: { backgroundColor: colors.text },
});

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm },
  step: { flexDirection: 'row', gap: space.sm },
  rail: { width: 12, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 3 },
  line: { flex: 1, width: 2, borderRadius: 1, backgroundColor: colors.border, marginVertical: 4 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  gap: { paddingBottom: space.md },
  kicker: { letterSpacing: 0.4, textTransform: 'uppercase' },
  here: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 6, height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
});
