import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { askStep, color as colors, radius, space, type AskState } from '@nel/shared';
import { Avatar } from './Home';
import { Icon } from './Icon';
import { Txt } from './Text';

/**
 * Ask a farmer v1 parts (founder's picks, 30 Dec 2026): the farmers' faces (E2), the three dots that say where a
 * question is (W1), and an answered question for everyone (L3 cards with L2's "your plant" tag). Text arrives in
 * the app language; these only lay it out.
 */

/** Up to three faces, each tucked under the next, with a white ring so they read as separate people. */
export function AvatarStack({ names, size = 36 }: { names: readonly string[]; size?: number }) {
  const shown = names.slice(0, 3);
  return (
    <View style={styles.stack} accessible={false} importantForAccessibility="no-hide-descendants">
      {shown.map((n, i) => (
        <View key={`${n}-${i}`} style={i ? { marginLeft: -Math.round(size * 0.3) } : undefined}>
          <Avatar name={n} size={size} />
        </View>
      ))}
    </View>
  );
}

/**
 * Asked › A farmer is looking › Answered. Done steps are green, the current one amber and in full text, the rest
 * muted; the promised day sits on the line under them. Read as one line by a screen reader.
 */
export function AskSteps({ state, labels, by }: { state: AskState; labels: [asked: string, looking: string, answered: string]; by: string }) {
  const step = askStep(state);
  const a11y = step === 2 ? labels[2] : `${labels[step]}. ${by}`;
  return (
    <View style={styles.stepsWrap} accessible accessibilityLabel={a11y} testID="ask-steps">
    <View style={styles.steps}>
      {labels.map((l, i) => {
        const done = i < step || step === 2;
        const now = i === step && step !== 2;
        return (
          <View key={l} style={styles.step}>
            {i ? <Txt variant="small" tone="textMuted" fixed>›</Txt> : null}
            <View style={[styles.dot, done ? styles.dotDone : now ? styles.dotNow : styles.dotOff]} />
            <Txt variant={now ? 'smallStrong' : 'small'} tone={done ? 'accentText' : now ? 'text' : 'textMuted'} numberOfLines={1}>
              {l}
            </Txt>
          </View>
        );
      })}
    </View>
    {step !== 2 ? <Txt variant="small" tone="textMuted">{by}</Txt> : null}
    </View>
  );
}

export interface AnsweredCardLabels { mine: string; meToo: (n: number) => string; meTooA11y: (on: boolean, n: number) => string; more: string; less: string }

/**
 * An answered question: the plant tag (green when it is one of yours), the question, then the farmer's face and
 * answer (two lines, the whole of it on tap), and Me too with its count. Me too tells farmers what is common.
 */
export const AnsweredCard = memo(function AnsweredCard({ question, plant, mine, farmer, answer, meToo, myMeToo, labels, onMeToo, flash, testID }: {
  question: string; plant: string | null; mine: boolean; farmer: string; answer: string; meToo: number; myMeToo: boolean;
  labels: AnsweredCardLabels; onMeToo: () => void; flash?: boolean; testID?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.card, flash && styles.flash]} testID={testID}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[plant ? (mine ? `${plant}, ${labels.mine}` : plant) : '', question, `${farmer}: ${answer}`].filter(Boolean).join('. ')}
        accessibilityHint={open ? labels.less : labels.more}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
      >
        {plant ? <Txt variant="small" tone={mine ? 'accentText' : 'textMuted'} numberOfLines={1}>{mine ? `${plant} · ${labels.mine}` : plant}</Txt> : null}
        <Txt variant="bodyStrong">{question}</Txt>
        <View style={styles.reply}>
          <Avatar name={farmer} size={24} />
          <Txt variant="small" tone="textMuted" numberOfLines={open ? undefined : 2} style={styles.flex}>{answer}</Txt>
        </View>
      </Pressable>
      <View style={styles.cardFoot}>
        <Pressable
          onPress={onMeToo}
          accessibilityRole="button"
          accessibilityState={{ selected: myMeToo }}
          accessibilityLabel={labels.meTooA11y(myMeToo, meToo)}
          hitSlop={8}
          style={({ pressed }) => [styles.meToo, myMeToo && styles.meTooOn, pressed && styles.pressed]}
          testID={testID ? `${testID}-metoo` : undefined}
        >
          <Icon name={myMeToo ? 'checkmark' : 'add'} size={14} tone={myMeToo ? 'accentText' : 'text'} />
          <Txt variant="small" tone={myMeToo ? 'accentText' : 'text'} fixed>{labels.meToo(meToo)}</Txt>
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stepsWrap: { gap: 4 },
  steps: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6, rowGap: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotDone: { backgroundColor: colors.accentText },
  dotNow: { backgroundColor: colors.warningText },
  dotOff: { backgroundColor: colors.border },
  card: { borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface, paddingHorizontal: space.md + 2, paddingTop: space.md, paddingBottom: space.sm },
  flash: { backgroundColor: colors.accentSoft },
  cardBody: { gap: 4 },
  reply: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs, marginTop: space.xs },
  cardFoot: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.xs },
  meToo: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  meTooOn: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
});
