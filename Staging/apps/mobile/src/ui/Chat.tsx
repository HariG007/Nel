import { memo, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View, type ImageSourcePropType } from 'react-native';
import { bodyFontFor, color as colors, radius, space, touchTarget } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Avatar } from './Home';
import { Icon } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const PIN: SmoothSpec = { radius: radius.md, fill: colors.surface };

/**
 * Grower chat (PRD 7.13): compact bubbles for quick doubts, not long conversations. Mine are light green on the right
 * (founder, 31 Dec 2026), theirs white on the left; a quick question shows as its words with a small chip mark; an attached snap is the stored
 * check-in photo with its Day N. Rows highlight on press; nothing bounces.
 */

/** One chat in Messages: who, the plant and both days, the last line, when, and how many are unread. */
export const ChatRow = memo(function ChatRow({ name, sub, preview, time, unread, status, muted, mutedLabel, onPress, testID }: {
  name: string; sub: string; preview: string; time: string; unread: number; status?: string; muted?: boolean; mutedLabel: string;
  onPress: () => void; testID?: string;
}) {
  const on = unread > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, status, sub, preview, time, on ? String(unread) : '', muted ? mutedLabel : ''].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={testID}
    >
      <Avatar name={name} size={44} />
      <View style={styles.flex}>
        <View style={styles.rowHead}>
          <Txt variant={on ? 'bodyStrong' : 'body'} numberOfLines={1} style={styles.shrink}>{name}</Txt>
          {muted ? <Icon name="notifications-off" size={14} tone="textFaint" /> : null}
          <View style={styles.flex} />
          <Txt variant="caption" tone={on ? 'accentText' : 'textFaint'} numberOfLines={1}>{time}</Txt>
        </View>
        <Txt variant="caption" tone="textMuted" numberOfLines={1}>{sub}</Txt>
        <View style={styles.rowHead}>
          {status ? <View style={styles.status}><Txt variant="caption" tone="accentText" fixed numberOfLines={1}>{status}</Txt></View> : null}
          <Txt variant="small" tone={on ? 'text' : 'textMuted'} numberOfLines={1} style={styles.flex}>{preview}</Txt>
          {on ? <View style={styles.count}><Txt variant="caption" tone="textOnAccent" fixed>{unread > 9 ? '9+' : String(unread)}</Txt></View> : null}
        </View>
      </View>
    </Pressable>
  );
});

/** The plant both growers share, pinned at the top of a chat: its photo, name and both Day N counters. */
export function ChatPin({ source, plant, mine, theirs, tag, hidden }: {
  source: ImageSourcePropType; plant: string; mine: string; theirs: string; tag?: string; hidden?: boolean;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.pin} accessible accessibilityLabel={[plant, mine, theirs, tag].filter(Boolean).join('. ')}>
      <SmoothFill {...PIN} />
      <View style={styles.pinThumb}>
        {lite || hidden ? <Icon name="leaf" size={18} tone="accentText" /> : <Image source={source} style={styles.fill} resizeMode="cover" />}
      </View>
      <View style={styles.flex}>
        <Txt variant="smallStrong" numberOfLines={1}>{plant}</Txt>
        <View style={styles.pinDays}>
          <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.shrink}>{mine}</Txt>
          <View style={styles.pinDot} />
          <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.shrink}>{theirs}</Txt>
        </View>
      </View>
      {tag ? <View style={styles.tag}><Txt variant="caption" tone="warningText" fixed numberOfLines={1}>{tag}</Txt></View> : null}
    </View>
  );
}

/** A chat's title in the top bar (founder, 31 Dec 2026, Light bubbles): their initial, name, and plant · day · city. */
export function ChatTitle({ name, sub }: { name: string; sub: string }) {
  return (
    <View style={styles.title} accessible accessibilityRole="header" accessibilityLabel={`${name}. ${sub}`}>
      <Avatar name={name} size={34} />
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={1}>{name}</Txt>
        <Txt variant="caption" tone="textMuted" numberOfLines={1}>{sub}</Txt>
      </View>
    </View>
  );
}

/** Both Day N counters and the topic, quiet at the top of the thread (no card). */
export function ChatContext({ mine, theirs, tag }: { mine: string; theirs: string; tag?: string }) {
  return (
    <View style={styles.context} accessible accessibilityLabel={[mine, theirs, tag].filter(Boolean).join('. ')}>
      <Txt variant="caption" tone="textMuted" numberOfLines={1}>{mine}</Txt>
      <View style={styles.pinDot} />
      <Txt variant="caption" tone="textMuted" numberOfLines={1}>{theirs}</Txt>
      {tag ? <View style={styles.tag}><Txt variant="caption" tone="warningText" fixed numberOfLines={1}>{tag}</Txt></View> : null}
    </View>
  );
}

/** A day label between runs of messages. */
export function ChatDay({ label }: { label: string }) {
  return <Txt variant="caption" tone="textFaint" align="center" accessibilityRole="header" style={styles.day}>{label}</Txt>;
}

export interface BubbleProps {
  mine: boolean;
  text: string;
  /** The quick question's words, when the message is a chip. */
  chip?: string;
  snap?: { source: ImageSourcePropType | null; label: string } | null;
  time: string;
  /** "Contact details hidden" when masking changed the text. */
  masked?: string;
  /** Their replies: "That helped" to press, or the done state. */
  helped?: { done: boolean; label: string; doneLabel: string; onPress: () => void } | null;
  testID?: string;
}

export const ChatBubble = memo(function ChatBubble({ mine, text, chip, snap, time, masked, helped, testID }: BubbleProps) {
  const lite = usePrefs((s) => s.lite);
  const words = [chip, text].filter(Boolean).join(' ');
  return (
    <View style={[styles.bubbleRow, mine ? styles.right : styles.left]} testID={testID}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]} accessible accessibilityLabel={[words, snap?.label, masked, time].filter(Boolean).join('. ')}>
        {snap ? (
          <View style={styles.snap}>
            {snap.source && !lite ? <Image source={snap.source} style={styles.fill} resizeMode="cover" /> : <Icon name="leaf" size={22} tone="accentText" />}
            <View style={styles.snapTag}><Txt variant="caption" tone="textOnPrimary" fixed>{snap.label}</Txt></View>
          </View>
        ) : null}
        {chip ? (
          <View style={styles.chipLine}>
            <Icon name="help-outline" size={14} tone="accentText" />
            <Txt variant="bodyStrong" style={styles.shrink}>{chip}</Txt>
          </View>
        ) : null}
        {text ? <Txt>{text}</Txt> : null}
        <View style={styles.meta}>
          {masked ? <Icon name="eye-off-outline" size={12} tone="textMuted" /> : null}
          {masked ? <Txt variant="caption" tone="textMuted">{masked}</Txt> : null}
          <Txt variant="caption" tone={mine ? 'textMuted' : 'textFaint'}>{time}</Txt>
        </View>
      </View>
      {helped ? (
        helped.done ? (
          <View style={styles.helped} accessible accessibilityLabel={helped.doneLabel}>
            <Icon name="checkmark" size={14} tone="accentText" />
            <Txt variant="caption" tone="accentText">{helped.doneLabel}</Txt>
          </View>
        ) : (
          <Pressable onPress={helped.onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${helped.label}: ${words}`} style={({ pressed }) => [styles.helpBtn, pressed && styles.dim]}>
            <Icon name="thumbs-up-outline" size={14} tone="textMuted" />
            <Txt variant="caption" tone="textMuted">{helped.label}</Txt>
          </Pressable>
        )
      ) : null}
    </View>
  );
});

/**
 * The composer: quick-reply chips above a single field, a counter only near the limit, today's snap as a toggle and a
 * round send button. Sends on the button only (a phone's Enter makes a new line in Tamil and Kannada keyboards too).
 */
export function ChatComposer({ value, onChange, placeholder, max, chips, onChip, attach, send, disabled, note }: {
  value: string; onChange: (v: string) => void; placeholder: string; max: number;
  chips?: ReadonlyArray<{ key: string; label: string }>; onChip?: (key: string) => void;
  attach?: { on: boolean; label: string; onToggle: () => void } | null;
  send: { label: string; onPress: () => void; busy?: boolean };
  disabled?: boolean;
  /** Shown instead of the field (a request waiting, a closed chat). */
  note?: ReactNode;
}) {
  const locale = usePrefs((s) => s.locale);
  const large = usePrefs((s) => s.largeText);
  const n = [...value].length;
  const ready = !disabled && !send.busy && value.trim().length > 0 && n <= max;
  if (note) return <View style={styles.composer}>{note}</View>;
  return (
    <View style={styles.composer}>
      {chips?.length && onChip ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.chipBleed} contentContainerStyle={styles.chips} accessibilityRole="toolbar">
          {chips.map((c) => (
            <Pressable key={c.key} onPress={() => onChip(c.key)} disabled={disabled || send.busy} accessibilityRole="button" accessibilityLabel={c.label} style={({ pressed }) => [styles.quick, pressed && styles.pressed]}>
              <Txt variant="small" numberOfLines={1}>{c.label}</Txt>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.inputRow}>
        {attach ? (
          <Pressable
            onPress={attach.onToggle}
            accessibilityRole="switch"
            accessibilityState={{ checked: attach.on }}
            aria-checked={attach.on}
            accessibilityLabel={attach.label}
            hitSlop={6}
            style={[styles.round, attach.on ? styles.roundOn : styles.roundOff]}
          >
            <Icon name={attach.on ? 'camera' : 'camera-outline'} size={20} tone={attach.on ? 'textOnAccent' : 'text'} />
          </Pressable>
        ) : null}
        <View style={styles.field}>
          <TextInput
            value={value}
            onChangeText={(v) => onChange([...v].slice(0, max + 20).join(''))}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            editable={!disabled}
            multiline
            underlineColorAndroid="transparent"
            accessibilityLabel={placeholder}
            testID="chat-input"
            style={[styles.input, { fontFamily: bodyFontFor(locale), fontSize: large ? 19 : 16 }]}
          />
          {n > max - 30 ? <Txt variant="caption" tone={n > max ? 'danger' : 'textFaint'} style={styles.counter}>{`${n}/${max}`}</Txt> : null}
        </View>
        <Pressable
          onPress={send.onPress}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityLabel={send.label}
          accessibilityState={{ disabled: !ready, busy: !!send.busy }}
          hitSlop={6}
          style={({ pressed }) => [styles.round, styles.send, !ready && styles.sendOff, pressed && styles.dim]}
          testID="chat-send"
        >
          <Icon name="arrow-up" size={20} tone="textOnAccent" />
        </Pressable>
      </View>
    </View>
  );
}

const FIELD_MIN = 44;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  pressed: { backgroundColor: colors.surfaceMuted },
  dim: { opacity: 0.72 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  status: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  count: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pin: { ...smoothBox(PIN), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.xs },
  pinThumb: { width: 40, height: 40, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  pinDays: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pinDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.textFaint },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.warningSoft, maxWidth: 140 },
  day: { paddingVertical: space.xs, letterSpacing: 0.2 },
  title: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  context: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  bubbleRow: { gap: 4, maxWidth: '82%' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { paddingHorizontal: 14, paddingVertical: 9, gap: 4, borderRadius: 20, borderCurve: 'continuous' },
  mine: { backgroundColor: colors.accentSoft, borderBottomRightRadius: 6 },
  theirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 6 },
  chipLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  snap: { width: 168, height: 120, borderRadius: 14, overflow: 'hidden', marginTop: 2, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  snapTag: { position: 'absolute', left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.photoGlass },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4 },
  helped: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  helpBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, minHeight: 24 },
  composer: { gap: space.xs },
  chipBleed: { marginHorizontal: -space.gutter, flexGrow: 0 },
  chips: { flexDirection: 'row', gap: 6, paddingHorizontal: space.gutter },
  quick: {
    paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border, backgroundColor: colors.surface,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  field: {
    flex: 1, minHeight: FIELD_MIN, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 22, borderCurve: 'continuous',
    backgroundColor: colors.surface, paddingRight: 12,
  },
  input: { flex: 1, minHeight: FIELD_MIN, maxHeight: 120, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, color: colors.text, outlineWidth: 0 },
  counter: { paddingBottom: 13 },
  round: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: colors.accent },
  roundOff: { backgroundColor: colors.surface },
  send: { backgroundColor: colors.accent },
  sendOff: { opacity: 0.3 },
});
