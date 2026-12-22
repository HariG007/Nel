import { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, percents, radius, space, type IdeaStatus } from '@nel/shared';
import { useStill } from './Motion';
import { Icon } from './Icon';
import { RoundButton } from './Shell';
import { Txt } from './Text';

export interface PollCardOption { id: string; label: string; votes: number | null }

/**
 * A poll (S34) on a quiet card: a small caption (when it closes), the question, and the answers as soft rows. Tap an
 * answer to vote; the results then fill in behind each answer (your pick marked), with the total. Polls that might
 * lead to a build add Notify me, the honest line that a vote does not promise a launch, and how far the city is from
 * the threshold. One card, no more than it needs.
 */
export const PollCard = memo(function PollCard({
  caption, question, options, myVote, showResults, busy, total, notify, footnote, threshold, tag, onVote, onDismiss, dismissLabel, testID,
}: {
  caption: string;
  question: string;
  options: readonly PollCardOption[];
  myVote: string | null;
  showResults: boolean;
  busy: string | null;
  total: string | null;
  notify?: { on: boolean; label: string; onLabel: string; onToggle: () => void } | null;
  footnote?: string | null;
  threshold?: string | null;
  tag?: string | null;
  onVote: (optionId: string) => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  testID?: string;
}) {
  const pct = percents(options.map((o) => o.votes ?? 0));
  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.head}>
        <Icon name="checklist-outline" size={14} tone="accentText" />
        <Txt variant="caption" tone="textMuted" style={styles.flex} numberOfLines={2}>{caption}</Txt>
        {tag ? <View style={styles.tag}><Txt variant="caption" tone="accentText">{tag}</Txt></View> : null}
        {onDismiss ? <View style={styles.dismiss}><RoundButton icon="close" label={dismissLabel ?? ''} onPress={onDismiss} /></View> : null}
      </View>
      <Txt variant="h3" accessibilityRole="header">{question}</Txt>
      <View style={styles.options} accessibilityRole={showResults ? undefined : 'radiogroup'}>
        {options.map((o, i) => showResults
          ? <ResultRow key={o.id} label={o.label} pct={pct[i] ?? 0} mine={myVote === o.id} index={i} />
          : (
            <Pressable
              key={o.id}
              onPress={() => onVote(o.id)}
              disabled={!!busy}
              accessibilityRole="radio"
              accessibilityState={{ checked: busy === o.id, disabled: !!busy }}
              aria-checked={busy === o.id}
              accessibilityLabel={o.label}
              style={({ pressed }) => [styles.option, (pressed || busy === o.id) && styles.optionOn]}
            >
              <Txt style={styles.flex}>{o.label}</Txt>
              <View style={[styles.radio, busy === o.id && styles.radioOn]} />
            </Pressable>
          ))}
      </View>
      {total || notify ? (
        <View style={styles.foot}>
          {total ? <Txt variant="small" tone="textMuted" style={styles.flex}>{total}</Txt> : <View style={styles.flex} />}
          {notify ? (
            <Pressable
              onPress={notify.onToggle}
              accessibilityRole="switch"
              accessibilityState={{ checked: notify.on }}
              aria-checked={notify.on}
              accessibilityLabel={notify.label}
              hitSlop={6}
              style={({ pressed }) => [styles.notify, notify.on && styles.notifyOn, pressed && styles.pressed]}
              testID={testID ? `${testID}-notify` : undefined}
            >
              <Icon name={notify.on ? 'checkmark' : 'bell-outline'} size={14} tone={notify.on ? 'accentText' : 'text'} />
              <Txt variant="smallStrong" tone={notify.on ? 'accentText' : 'text'}>{notify.on ? notify.onLabel : notify.label}</Txt>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {threshold ? <Txt variant="caption" tone="textMuted">{threshold}</Txt> : null}
      {footnote ? <Txt variant="caption" tone="textFaint">{footnote}</Txt> : null}
    </View>
  );
});

/** One answer with its share: the bar fills in once (a little apart for each row); still in Lite mode. */
function ResultRow({ label, pct, mine, index }: { label: string; pct: number; mine: boolean; index: number }) {
  const still = useStill();
  const fill = useRef(new Animated.Value(still ? pct / 100 : 0)).current;
  useEffect(() => {
    if (still) { fill.setValue(pct / 100); return; }
    Animated.timing(fill, { toValue: pct / 100, duration: 520, delay: 60 * index, easing: Easing.bezier(0.23, 1, 0.32, 1), useNativeDriver: true }).start();
  }, [pct, still, fill, index]);
  return (
    <View style={styles.result} accessible accessibilityLabel={`${label}, ${pct}%${mine ? ', ✓' : ''}`}>
      <Animated.View style={[StyleSheet.absoluteFill, mine ? styles.barMine : styles.bar, { transformOrigin: 'left', transform: [{ scaleX: fill }] }]} />
      {mine ? <Icon name="checkmark-circle" size={16} tone="accentText" /> : null}
      <Txt variant={mine ? 'bodyStrong' : 'body'} style={styles.flex} numberOfLines={2}>{label}</Txt>
      <Txt variant="smallStrong" tone={mine ? 'accentText' : 'textMuted'}>{`${pct}%`}</Txt>
    </View>
  );
}

const STATUS_TONE: Record<IdeaStatus, { bg: string; fg: 'accentText' | 'text' | 'textMuted' }> = {
  building: { bg: colors.accentSoft, fg: 'accentText' },
  planned: { bg: colors.surfaceMuted, fg: 'text' },
  considering: { bg: colors.surfaceMuted, fg: 'textMuted' },
  shipped: { bg: colors.surfaceMuted, fg: 'textMuted' },
};

/** One idea on the board: what it is, where it stands, and an upvote with its count (one per account). */
export const IdeaRow = memo(function IdeaRow({ title, body, status, statusLabel, votes, mine, canVote, first, onToggle, voteLabel }: {
  title: string; body: string; status: IdeaStatus; statusLabel: string; votes: number; mine: boolean; canVote: boolean; first: boolean;
  onToggle: () => void; voteLabel: string;
}) {
  const tone = STATUS_TONE[status];
  return (
    <View style={[styles.idea, !first && styles.rule]}>
      <View style={styles.flex}>
        <View style={styles.ideaHead}>
          <Txt variant="bodyStrong" numberOfLines={2} style={styles.shrink}>{title}</Txt>
          <View style={[styles.status, { backgroundColor: tone.bg }]}><Txt variant="caption" tone={tone.fg}>{statusLabel}</Txt></View>
        </View>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{body}</Txt>
      </View>
      <Pressable
        onPress={onToggle}
        disabled={!canVote}
        accessibilityRole="button"
        accessibilityState={{ selected: mine, disabled: !canVote }}
        aria-pressed={mine}
        accessibilityLabel={`${voteLabel}, ${votes}`}
        hitSlop={6}
        style={({ pressed }) => [styles.upvote, mine && styles.upvoteOn, !canVote && styles.upvoteOff, pressed && styles.pressed]}
      >
        <Icon name="chevron-up" size={16} tone={mine ? 'accentText' : 'text'} />
        <Txt variant="smallStrong" tone={mine ? 'accentText' : 'text'}>{String(votes)}</Txt>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  dismiss: { marginVertical: -12, marginRight: -8 },
  options: { gap: 8 },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.surfaceMuted,
  },
  optionOn: { borderColor: colors.accent },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.borderStrong },
  radioOn: { borderColor: colors.accent, borderWidth: 5 },
  result: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.surfaceMuted, overflow: 'hidden',
  },
  bar: { backgroundColor: colors.border },
  barMine: { backgroundColor: colors.accentSoft },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  notify: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: 12,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
  },
  notifyOn: { borderColor: colors.accentSoft, backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.8 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 14, paddingVertical: 12 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  ideaHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  status: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: radius.pill },
  upvote: {
    width: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 0,
    borderRadius: 12, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.border,
  },
  upvoteOn: { borderColor: colors.accentSoft, backgroundColor: colors.accentSoft },
  upvoteOff: { opacity: 0.5 },
});
