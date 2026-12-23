import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { Icon } from './Icon';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';
import { Txt } from './Text';

/**
 * Today's word on the streak (founder's pick S2, 24 Dec 2026): a calm white card with a ring that shows how much of
 * the IST day is left, the flame in its middle, a short title and the deadline under it. When today's snaps are done
 * the ring is full and shows a check; with nothing to do it is not a button.
 *
 * Use it wherever the app reminds a grower to keep a streak; the words come from the caller.
 */
export interface StreakNudgeProps {
  title: string;
  body: string;
  /** How much of today is left, 0 to 1 (the ring). Ignored when `safe`. */
  left: number;
  /** Today's snaps are done or nothing is due: a full ring and a check, not a button. */
  safe?: boolean;
  onPress?: () => void;
  testID?: string;
}

const CARD: SmoothSpec = { radius: radius.group, fill: colors.surface };
const RING = 40;
const STROKE = 3;
const R = (RING - STROKE) / 2;
const ROUND = 2 * Math.PI * R;

export const StreakNudge = memo(function StreakNudge({ title, body, left, safe = false, onPress, testID = 'streak-nudge' }: StreakNudgeProps) {
  const lite = usePrefs((s) => s.lite);
  const share = safe ? 1 : Math.max(0.02, Math.min(1, left));
  const press = onPress && !safe ? onPress : undefined;
  return (
    <Pressable
      onPress={press ? () => { tapFeedback('light', lite); press(); } : undefined}
      disabled={!press}
      accessibilityRole={press ? 'button' : 'text'}
      accessibilityLabel={`${title}. ${body}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      testID={testID}
    >
      <SmoothFill {...CARD} />
      <View style={styles.ring}>
        <Svg width={RING} height={RING}>
          <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.border} strokeWidth={STROKE} fill="none" />
          <Circle
            cx={RING / 2}
            cy={RING / 2}
            r={R}
            stroke={colors.accent}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${ROUND} ${ROUND}`}
            strokeDashoffset={ROUND * (1 - share)}
            transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
          />
        </Svg>
        <View style={styles.mark}><Icon name={safe ? 'checkmark' : 'flame'} size={17} tone="accentText" /></View>
      </View>
      <View style={styles.words}>
        <Txt variant="bodyStrong" numberOfLines={2}>{title}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{body}</Txt>
      </View>
      {press ? <Icon name="chevron-forward" size={20} tone="textMuted" /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    ...smoothBox(CARD), flexDirection: 'row', alignItems: 'center', gap: space.sm + 2,
    paddingHorizontal: space.md - 2, paddingVertical: space.sm + 2, minHeight: 64, ...shadow.card,
  },
  pressed: { transform: [{ scale: 0.985 }] },
  ring: { width: RING, height: RING },
  mark: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
});
