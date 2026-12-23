import { Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const IMPACT: SmoothSpec = { radius: radius.group, fill: colors.surface };

/**
 * Feed extras (PRD 6.7, 6.9, 6.10). Flat like the Watch feed: no cards, no shadows; a small green dot marks what
 * kind of block it is. Each block sits between hairlines with the feed's own side padding.
 */

function Kicker({ icon, label, right }: { icon: IconName; label: string; right?: string }) {
  return (
    <View style={styles.kicker}>
      <View style={styles.dot}><Icon name={icon} size={14} tone="textOnAccent" /></View>
      <Txt variant="smallStrong" tone="textMuted" numberOfLines={1} style={styles.flex}>{label}</Txt>
      {right ? <View style={styles.tag}><Txt variant="caption" tone="textMuted" fixed>{right}</Txt></View> : null}
    </View>
  );
}

/** The plant fact of the day: one short line, shareable. `draft` labels a fact the expert has not reviewed yet. */
export function FactCard({ title, text, draft, shareLabel, onShare }: { title: string; text: string; draft?: string; shareLabel: string; onShare: () => void }) {
  return (
    <View style={styles.block}>
      <Kicker icon="bulb-outline" label={title} right={draft} />
      <Txt variant="bodyStrong">{text}</Txt>
      <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={`${shareLabel}: ${title}`} hitSlop={8} style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}>
        <Icon name="share-outline" size={18} tone="accentText" />
        <Txt variant="smallStrong" tone="accentText">{shareLabel}</Txt>
      </Pressable>
    </View>
  );
}

export interface StakeOption { key: string; label: string; pct?: string }

/**
 * A weather stake (PRD 6.9): the city's weather, the question, two picks. Shares show only after you pick, so the
 * crowd does not decide for you. `chosen` marks your pick; `winner` marks the outcome once it resolves.
 */
export function StakeCard({ icon, head, question, options, chosen, winner, disabled, note, result, onPick }: {
  icon: IconName; head: string; question: string; options: StakeOption[]; chosen: string | null; winner: string | null;
  disabled: boolean; note: string; result?: string; onPick: (key: string) => void;
}) {
  return (
    <View style={styles.block}>
      <Kicker icon={icon} label={head} />
      <Txt variant="h3">{question}</Txt>
      <ChoicePills options={options} chosen={chosen} winner={winner} disabled={disabled} onPick={onPick} />
      {result ? <Txt variant="smallStrong">{result}</Txt> : null}
      <Txt variant="small" tone="textMuted">{note}</Txt>
    </View>
  );
}

/**
 * Two to five answers as pills in one row (weather stakes). `chosen` fills black; `winner` gets a green ring and a
 * tick once known. Wraps on Large text.
 */
export function ChoicePills({ options, chosen, winner, disabled, onPick }: {
  options: StakeOption[]; chosen: string | null; winner: string | null; disabled: boolean; onPick: (key: string) => void;
}) {
  return (
    <View style={styles.options} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = chosen === o.key;
        const won = winner === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => onPick(o.key)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={o.pct ? `${o.label}, ${o.pct}` : o.label}
            accessibilityState={{ selected: on, disabled }}
            aria-checked={on}
            style={({ pressed }) => [styles.option, options.length > 2 && styles.optionSmall, on && styles.optionOn, won && styles.optionWon, { opacity: pressed ? 0.7 : disabled && !on && !won ? 0.55 : 1 }]}
          >
            {won ? <Icon name="checkmark-circle" size={18} tone={on ? 'textOnPrimary' : 'accentText'} /> : null}
            <Txt variant="bodyStrong" tone={on ? 'textOnPrimary' : 'text'} numberOfLines={1} style={styles.shrink}>{o.label}</Txt>
            {o.pct ? <Txt variant="small" tone={on ? 'textOnPrimary' : 'textMuted'} fixed>{o.pct}</Txt> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Three counters in one flat white card (no shadow): a small icon and the number on one line, a one- or two-word
 * label under it, each column centred with equal space and a hairline between. The first one is yours, in green.
 */
export function ImpactStrip({ items, label, note, inset = true }: {
  items: Array<{ value: string; label: string; icon?: IconName }>;
  label: string;
  note?: string;
  /** Side padding and space below, for the edge-to-edge feed; off inside a padded page. */
  inset?: boolean;
}) {
  return (
    <View style={[styles.impactGap, inset && styles.impactWrap]}>
      <View style={styles.impact} accessible accessibilityLabel={label}>
        <SmoothFill {...IMPACT} />
        {items.map((it, i) => (
          <View key={it.label} style={[styles.stat, i > 0 && styles.statRule]}>
            <View style={styles.statTop}>
              {it.icon ? <Icon name={it.icon} size={16} tone={i === 0 ? 'accentText' : 'textMuted'} /> : null}
              <Txt variant="h3" tone={i === 0 ? 'accentText' : 'text'} numberOfLines={1} style={styles.shrink}>{it.value}</Txt>
            </View>
            <Txt variant="caption" tone="textMuted" numberOfLines={2} align="center">{it.label}</Txt>
          </View>
        ))}
      </View>
      {note ? <Txt variant="small" tone="textMuted">{note}</Txt> : null}
    </View>
  );
}

/** A quiet invite row for the cold start (PRD 6.1): what you get, and one button. */
export function InviteRow({ title, body, button, onPress }: { title: string; body: string; button: string; onPress: () => void }) {
  return (
    <View style={styles.invite}>
      <View style={styles.dotLg}><Icon name="gift-outline" size={20} tone="textOnAccent" /></View>
      <View style={styles.flex}>
        <Txt variant="bodyStrong">{title}</Txt>
        <Txt variant="small" tone="textMuted">{body}</Txt>
      </View>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${button}: ${title}`} hitSlop={6} style={({ pressed }) => [styles.inviteBtn, { opacity: pressed ? 0.7 : 1 }]}>
        <Txt variant="smallStrong" tone="textOnPrimary">{button}</Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  block: { paddingHorizontal: space.gutter, paddingVertical: space.md, gap: space.sm },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  dotLg: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  tag: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: space.xs, paddingVertical: 2 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  option: {
    flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: space.sm,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  optionSmall: { flexBasis: '30%', paddingHorizontal: space.xs },
  optionOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionWon: { borderColor: colors.accent, borderWidth: 2 },
  impactGap: { gap: space.xs },
  impactWrap: { paddingHorizontal: space.gutter, paddingBottom: space.md },
  impact: { ...smoothBox(IMPACT), flexDirection: 'row', paddingVertical: space.sm + 2 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space.xs },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, maxWidth: '100%' },
  statRule: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  invite: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  inviteBtn: { minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
