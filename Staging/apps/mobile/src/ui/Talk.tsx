import { memo, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type PostKind, type TalkBadge, type TalkPost, type Verdict } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { ICON_GLYPHS } from './iconGlyphs';
import { Avatar } from './Home';
import { Pill, type PillTone } from './Pill';
import { Pop, useStill } from './Motion';

/**
 * Grow Talk building blocks (founder's picks 1, 4 and 9, 30 Dec 2026): the room's reference picture (normal next
 * to the problem), the checked summary, a post with its replies on a thread line, the expert's note with its
 * verdict stamp, and the myth card. Text arrives already in the app language; icons named by the server are
 * checked against the app's set and fall back to a plain one.
 */

/** An icon name the server sent, if the app has it; otherwise the fallback (content can add categories any day). */
export const safeIcon = (name: string, fallback: IconName = 'chat-outline'): IconName => (name in ICON_GLYPHS ? (name as IconName) : fallback);

/**
 * What normal looks like and what the problem looks like, as two soft tags under the short answer (founder's pick,
 * 30 Dec 2026: answer first). Long words wrap inside the tag; read as one line by a screen reader.
 */
export const SplitPicture = memo(function SplitPicture({ normal, problem, normalTag, problemTag }: { normal: string; problem: string; normalTag: string; problemTag: string }) {
  return (
    <View style={styles.looks} accessible accessibilityRole="image" accessibilityLabel={`${normalTag}: ${normal}. ${problemTag}: ${problem}.`} testID="talk-picture">
      <View style={[styles.look, styles.lookOk]}>
        <Icon name="seedling" size={14} tone="accentText" />
        <Txt variant="small" tone="accentText" style={styles.shrink}>{`${normalTag} · ${normal}`}</Txt>
      </View>
      <View style={[styles.look, styles.lookBad]}>
        <Icon name="alert-circle-outline" size={14} tone="warningText" />
        <Txt variant="small" tone="warningText" style={styles.shrink}>{`${problemTag} · ${problem}`}</Txt>
      </View>
    </View>
  );
});

/**
 * The short answer at the top of a room: a label, the expert-checked text set a step larger, and who checked it.
 * With no summary yet it says so in the same card, so the page keeps its shape.
 */
export function TalkSummary({ title, text, by, a11yBy }: { title: string; text: string | null; by: string; a11yBy?: string }) {
  return (
    <View style={styles.summary} accessible accessibilityLabel={[title, text ?? by, text ? a11yBy ?? by : ''].filter(Boolean).join('. ')} testID="talk-summary">
      <Txt variant="small" tone="textMuted">{title}</Txt>
      {text ? (
        <>
          <Txt variant="lead" selectable>{text}</Txt>
          <View style={styles.summaryBy}>
            <Icon name="verified" size={14} tone="accentText" />
            <Txt variant="small" tone="textMuted" style={styles.shrink}>{by}</Txt>
          </View>
        </>
      ) : (
        <Txt tone="textMuted">{by}</Txt>
      )}
    </View>
  );
}

const STAMP: Record<Verdict, { tone: PillTone; icon: IconName }> = {
  works: { tone: 'accent', icon: 'checkmark' },
  partly: { tone: 'warning', icon: 'help-outline' },
  myth: { tone: 'danger', icon: 'close' },
};

/** The verdict stamp: it pops in once when it first shows (still in Lite mode and with Reduce Motion). */
export function VerdictStamp({ verdict, label, pop }: { verdict: Verdict; label: string; pop?: boolean }) {
  const s = STAMP[verdict];
  const pill = <Pill label={label} tone={s.tone} icon={s.icon} />;
  return pop ? <Pop from={0.6}>{pill}</Pop> : pill;
}

/** The expert's note under a post (X's community notes, done as a checked verdict). */
export function ExpertNote({ title, verdict, verdictLabel, text, by }: { title: string; verdict: Verdict | null; verdictLabel: string; text: string; by: string }) {
  return (
    <View style={styles.note} accessible accessibilityLabel={[title, verdict ? verdictLabel : '', text, by].filter(Boolean).join('. ')} testID="talk-note">
      <View style={styles.noteHead}>
        <Icon name="verified" size={16} tone="accentText" />
        <Txt variant="smallStrong" tone="accentText" style={styles.flex}>{title}</Txt>
        {verdict ? <VerdictStamp verdict={verdict} label={verdictLabel} /> : null}
      </View>
      <Txt variant="small">{text}</Txt>
      <Txt variant="caption" tone="textMuted">{by}</Txt>
    </View>
  );
}


export interface TalkPostLabels {
  kind: (k: PostKind) => string;
  badge: (b: TalkBadge) => string;
  where: (p: TalkPost) => string;
  /** "20h ago": when it was written. */
  when: (p: TalkPost) => string;
  /** "2 replies", for the reply button's spoken label. */
  replies: (n: number) => string;
  helped: (p: TalkPost) => string;
  helpedA11y: (p: TalkPost) => string;
  reply: string;
  more: (n: number) => string;
  report: string;
  solved: string;
  markSolved: string;
  noteTitle: string;
  verdict: (v: Verdict) => string;
  noteBy: (p: TalkPost) => string;
}

/** The leaf "Helped me" button: fills and gives a small bounce when tapped on. */
export function HelpedButton({ on, label, a11y, disabled, onPress, testID }: { on: boolean; label: string; a11y: string; disabled: boolean; onPress: () => void; testID?: string }) {
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const s = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (still || !on) return;
    const a = Animated.sequence([
      Animated.timing(s, { toValue: 1.25, duration: 110, useNativeDriver: true }),
      Animated.spring(s, { toValue: 1, damping: 9, stiffness: 260, mass: 0.6, useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [on, still, s]);
  return (
    <Pressable
      onPress={() => { selectFeedback(lite); onPress(); }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: on, disabled }}
      accessibilityLabel={a11y}
      hitSlop={8}
      style={({ pressed }) => [styles.action, pressed && styles.pressed, disabled && styles.off]}
      testID={testID}
    >
      <Animated.View style={{ transform: [{ scale: s }] }}><Icon name={on ? 'leaf' : 'leaf-outline'} size={18} tone={on ? 'accentText' : 'textMuted'} /></Animated.View>
      <Txt variant="smallStrong" tone={on ? 'accentText' : 'textMuted'} fixed>{label}</Txt>
    </Pressable>
  );
}

function IconAction({ icon, label, count, onPress, testID }: { icon: IconName; label: string; count?: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={10} style={({ pressed }) => [styles.action, pressed && styles.pressed]} testID={testID}>
      <Icon name={icon} size={18} tone="textMuted" />
      {count ? <Txt variant="small" tone="textMuted" fixed>{count}</Txt> : null}
    </Pressable>
  );
}

/**
 * One post in the Threads layout (founder's pick, 30 Dec 2026): the name and when on one line, the context (city,
 * month, and the kind only when it matters: a question or Paati says) under it, then the words, any symptom chips
 * and the expert's note, then quiet icon actions. Only Expert and Mentor carry a badge; everyone else is a name.
 */
function PostBody({ post, labels, reply, onHelp, onReply, onReport, onSolve, canSolve }: {
  post: TalkPost; labels: TalkPostLabels; reply: boolean;
  onHelp: (p: TalkPost) => void; onReply?: (p: TalkPost) => void; onReport: (p: TalkPost) => void; onSolve?: (p: TalkPost) => void; canSolve: boolean;
}) {
  const expert = post.author.badge === 'expert';
  const loudKind = post.kind === 'question' || post.kind === 'paati';
  const context = [labels.where(post), loudKind ? labels.kind(post.kind) : ''].filter(Boolean).join(' · ');
  return (
    <View style={styles.body}>
      <View style={styles.who}>
        <Txt variant="bodyStrong" numberOfLines={1} style={styles.shrink}>{post.author.nickname}</Txt>
        {expert ? <Icon name="verified" size={16} tone="accentText" /> : null}
        {post.author.badge === 'mentor' ? <Txt variant="small" tone="textMuted" fixed>{labels.badge('mentor')}</Txt> : null}
        <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{`· ${labels.when(post)}`}</Txt>
        {post.solved ? <Pill label={labels.solved} tone="accent" icon="checkmark" /> : null}
      </View>
      <Txt variant="caption" tone="textMuted" numberOfLines={1}>
        {expert && post.author.org ? `${post.author.org}${context ? ` · ${context}` : ''}` : context}
      </Txt>
      <Txt selectable style={styles.words}>{post.text}</Txt>
      {post.symptoms.length ? (
        <View style={styles.symptoms}>{post.symptoms.map((s) => <Pill key={s.key} label={s.label} tone="neutral" />)}</View>
      ) : null}
      {post.note ? <ExpertNote title={labels.noteTitle} verdict={post.note.verdict} verdictLabel={post.note.verdict ? labels.verdict(post.note.verdict) : ''} text={post.note.text} by={labels.noteBy(post)} /> : null}
      <View style={styles.actions}>
        <HelpedButton on={post.myHelped} label={post.helped > 0 ? String(post.helped) : ''} a11y={labels.helpedA11y(post)} disabled={post.mine} onPress={() => onHelp(post)} testID={`talk-help-${post.id}`} />
        {!reply && onReply ? <IconAction icon="reply-outline" label={`${labels.reply}. ${labels.replies(post.replyCount)}`} count={post.replyCount ? String(post.replyCount) : undefined} onPress={() => onReply(post)} testID={`talk-reply-${post.id}`} /> : null}
        {reply && canSolve && !post.solved && onSolve ? <IconAction icon="checkmark-circle" label={labels.markSolved} onPress={() => onSolve(post)} /> : null}
        <View style={styles.flex} />
        {!post.mine ? <IconAction icon="flag-outline" label={labels.report} onPress={() => onReport(post)} testID={`talk-report-${post.id}`} /> : null}
      </View>
    </View>
  );
}

/**
 * A post and its replies, joined by a thin line from the author's face (Threads), with room to breathe: the words
 * line up under the name, replies sit one step in with smaller faces, and a line says how many more there are.
 */
export const TalkThread = memo(function TalkThread({ post, labels, onHelp, onReply, onReport, onSolve, footer }: {
  post: TalkPost; labels: TalkPostLabels;
  onHelp: (p: TalkPost) => void; onReply: (p: TalkPost) => void; onReport: (p: TalkPost) => void; onSolve: (p: TalkPost) => void; footer?: ReactNode;
}) {
  const asker = post.mine && post.kind === 'question';
  const more = Math.max(0, post.replyCount - post.replies.length);
  return (
    <View style={styles.thread} testID={`talk-post-${post.id}`}>
      <View style={styles.row}>
        <View style={styles.rail}>
          <Avatar name={post.author.nickname} size={36} />
          {post.replies.length ? <View style={styles.line} /> : null}
        </View>
        <PostBody post={post} labels={labels} reply={false} onHelp={onHelp} onReply={onReply} onReport={onReport} canSolve={false} />
      </View>
      {post.replies.map((r, i) => (
        <View key={r.id} style={styles.row} testID={`talk-post-${r.id}`}>
          <View style={styles.rail}>
            <Avatar name={r.author.nickname} size={28} />
            {i < post.replies.length - 1 ? <View style={styles.line} /> : null}
          </View>
          <PostBody post={r} labels={labels} reply onHelp={onHelp} onReport={onReport} onSolve={onSolve} canSolve={asker} />
        </View>
      ))}
      {more ? <Txt variant="small" tone="textMuted" style={styles.moreReplies}>{labels.more(more)}</Txt> : null}
      {footer}
    </View>
  );
});

/** A myth card: the claim, three guesses, then the verdict with the expert's note. */
export function MythCardView({ kicker, claim, guesses, answered, onGuess, busy, testID }: {
  kicker: string; claim: string;
  guesses: Array<{ verdict: Verdict; label: string }>;
  answered: { verdict: Verdict; verdictLabel: string; result: string; note: string; by: string; guess: Verdict } | null;
  onGuess: (v: Verdict) => void; busy: boolean; testID?: string;
}) {
  return (
    <View style={styles.myth} testID={testID}>
      <Txt variant="small" tone="textMuted">{kicker}</Txt>
      <Txt variant="h2">{claim}</Txt>
      {answered ? (
        <View style={styles.reveal} accessibilityLiveRegion="polite">
          <View style={styles.noteHead}>
            <VerdictStamp verdict={answered.verdict} label={answered.verdictLabel} pop />
            <Txt variant="smallStrong" style={styles.flex}>{answered.result}</Txt>
          </View>
          <Txt>{answered.note}</Txt>
          <Txt variant="small" tone="textMuted">{answered.by}</Txt>
        </View>
      ) : (
        <View style={styles.guesses} accessibilityRole="radiogroup">
          {guesses.map((g) => (
            <Pressable
              key={g.verdict}
              onPress={() => onGuess(g.verdict)}
              disabled={busy}
              accessibilityRole="radio"
              accessibilityState={{ checked: false, disabled: busy }}
              aria-checked={false}
              accessibilityLabel={g.label}
              style={({ pressed }) => [styles.guess, pressed && styles.guessPressed, busy && styles.off]}
              testID={`myth-guess-${g.verdict}`}
            >
              <Icon name={STAMP[g.verdict].icon} size={18} />
              <Txt variant="bodyStrong" numberOfLines={1}>{g.label}</Txt>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  off: { opacity: 0.45 },
  looks: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  look: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  lookOk: { backgroundColor: colors.accentSoft },
  lookBad: { backgroundColor: colors.warningSoft },
  summary: { gap: space.xs, paddingVertical: space.md + 2, paddingHorizontal: space.md + 2, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  summaryBy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  note: { gap: 4, padding: space.sm, borderRadius: radius.sm, borderCurve: 'continuous', backgroundColor: colors.accentSoft, marginTop: 2 },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  thread: { gap: space.md, paddingVertical: space.lg, paddingHorizontal: space.md + 2, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  row: { flexDirection: 'row', gap: space.sm + 2 },
  rail: { alignItems: 'center', width: 36 },
  line: { flex: 1, width: 2, marginTop: 6, marginBottom: -space.md + 4, borderRadius: 1, backgroundColor: colors.border },
  body: { flex: 1, minWidth: 0, gap: 2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 24 },
  words: { marginTop: space.xs, lineHeight: 24 },
  symptoms: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginTop: space.sm },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  moreReplies: { paddingLeft: 36 + space.sm + 2 },
  myth: { gap: space.sm, padding: space.lg, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface, minHeight: 260 },
  reveal: { gap: space.xs, paddingTop: space.xs },
  guesses: { gap: space.xs, marginTop: 'auto' },
  guess: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.well },
  guessPressed: { transform: [{ scale: 0.98 }] },
});
