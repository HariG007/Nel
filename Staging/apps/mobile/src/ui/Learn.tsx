import { memo, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { selectFeedback } from '../lib/haptics';
import { Avatar } from './Home';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const SESSION: SmoothSpec = { radius: radius.group, fill: colors.surface };

/**
 * Learning Hub (PRD 7.8): calm rows like the rest of the app. A photo (a leaf in Lite mode), what kind of item and
 * how long, the title, who made it with a verified tick. Ask a farmer is one quiet card; questions carry an upvote.
 */

export const LearnRow = memo(function LearnRow({ source, icon, kicker, meta, title, expert, verified, verifiedLabel, lang, saved, savedLabel, video, onPress, testID }: {
  source: ImageSourcePropType; icon: IconName; kicker: string; meta: string; title: string; expert: string; verified: boolean; verifiedLabel: string;
  lang?: string; saved?: boolean; savedLabel: string; video?: boolean; onPress: () => void; testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, kicker, expert, verified ? verifiedLabel : '', lang, saved ? savedLabel : ''].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.row, pressed && styles.dim]}
      testID={testID}
    >
      <View style={styles.thumb}>
        {lite ? <Icon name={icon} size={24} tone="accentText" /> : <Image source={source} style={styles.fill} resizeMode="cover" />}
        {video && !lite ? <View style={styles.play}><Icon name="play" size={14} tone="textOnPrimary" /></View> : null}
      </View>
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={2}>{title}</Txt>
        <View style={styles.by}>
          <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.shrink}>{lang ? `${meta} · ${lang}` : meta}</Txt>
          {saved ? <Icon name="bookmark" size={14} tone="accentText" /> : null}
        </View>
      </View>
    </Pressable>
  );
});

/**
 * An item's text as cards, one idea each (founder's pick F3, 30 Dec 2026): swipe across, dots show where you are.
 * Every card is as tall as the tallest, so the page never jumps. With a screen reader on, the cards stack as a
 * plain list instead, read in order. The dots move when a swipe settles, never on every frame.
 */
export function StepCards({ steps, stepLabel, testID }: { steps: string[]; stepLabel: (n: number, total: number) => string; testID?: string }) {
  const { width } = useWindowDimensions();
  const reader = useSystemFlag('screenReader');
  const lite = usePrefs((s) => s.lite);
  const [page, setPage] = useState(0);
  const total = steps.length;
  if (!total) return null;
  const cardW = Math.max(240, width - space.gutter * 2);
  if (reader || total === 1) {
    return (
      <View style={styles.stepsCol} testID={testID}>
        {steps.map((p, i) => (
          <View key={i} style={styles.step}>
            {total > 1 ? <Txt variant="caption" tone="textMuted">{stepLabel(i + 1, total)}</Txt> : null}
            <Txt>{p}</Txt>
          </View>
        ))}
      </View>
    );
  }
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(total - 1, Math.round(e.nativeEvent.contentOffset.x / (cardW + space.xs))));
    if (i !== page) { selectFeedback(lite); setPage(i); }
  };
  return (
    <View style={styles.stepsWrap} testID={testID}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + space.xs}
        decelerationRate="fast"
        disableIntervalMomentum
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
        contentContainerStyle={styles.stepsRow}
        style={styles.stepsBleed}
      >
        {steps.map((p, i) => (
          <View key={i} style={[styles.step, { width: cardW }]} accessible accessibilityLabel={`${stepLabel(i + 1, total)}. ${p}`}>
            <Txt variant="caption" tone="textMuted">{stepLabel(i + 1, total)}</Txt>
            <Txt>{p}</Txt>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {steps.map((_, i) => <View key={i} style={[styles.dotStep, i === page && styles.dotOn]} />)}
      </View>
    </View>
  );
}

/** Who made an item: avatar, name with the verified tick, role and city. */
export function ExpertLine({ name, role, verified, verifiedLabel }: { name: string; role: string; verified: boolean; verifiedLabel: string }) {
  return (
    <View style={styles.expert} accessible accessibilityLabel={[name, verified ? verifiedLabel : '', role].filter(Boolean).join('. ')}>
      <Avatar name={name} size={36} />
      <View style={styles.flex}>
        <View style={styles.by}>
          <Txt variant="smallStrong" numberOfLines={1} style={styles.shrink}>{name}</Txt>
          {verified ? <Icon name="verified" size={16} tone="accentText" /> : null}
        </View>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{role}</Txt>
      </View>
    </View>
  );
}

/** The media at the top of an item: its photo, a play button for videos (opens YouTube), and a small label. */
export function LearnMedia({ source, video, label, onPlay, playLabel }: {
  source: ImageSourcePropType; video: boolean; label?: string; onPlay?: () => void; playLabel: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const body = (
    <View style={styles.media}>
      {lite ? <View style={[styles.fill, styles.center]}><Icon name="leaf" size={36} tone="accentText" /></View> : <Image source={source} style={styles.fill} resizeMode="cover" />}
      {video ? <View style={styles.playBig}><Icon name="play" size={28} tone="textOnPrimary" /></View> : null}
      {label ? <View style={styles.mediaTag}><Txt variant="caption" tone="textOnPrimary" fixed numberOfLines={1}>{label}</Txt></View> : null}
    </View>
  );
  if (!video || !onPlay) return body;
  return <Pressable onPress={onPlay} accessibilityRole="button" accessibilityLabel={playLabel} style={({ pressed }) => pressed && styles.dim}>{body}</Pressable>;
}

/** This month's Ask a farmer: the session, its expert and when, with a quiet count of questions. */
export function SessionCard({ kicker, title, expert, when, status, live, onPress, testID }: {
  kicker: string; title: string; expert: string; when: string; status?: string; live?: boolean; onPress?: () => void; testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[kicker, title, expert, when, status].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.session, pressed && styles.dim]}
      testID={testID}
    >
      <SmoothFill {...SESSION} />
      <View style={[styles.sessionIcon, live && styles.sessionLive]}>
        <Icon name={live ? 'live' : 'school-outline'} size={20} tone={live ? 'textOnAccent' : 'accentText'} />
      </View>
      <View style={styles.flex}>
        <Txt variant="caption" tone={live ? 'accentText' : 'textMuted'} numberOfLines={1}>{kicker}</Txt>
        <Txt variant="bodyStrong" numberOfLines={2}>{title}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{`${expert} · ${when}`}</Txt>
        {status ? <Txt variant="smallStrong" tone="accentText" numberOfLines={1}>{status}</Txt> : null}
      </View>
      {onPress ? <Icon name="chevron-forward" size={18} tone="textFaint" /> : null}
    </Pressable>
  );
}

/** A question on the board: an upvote with its count, the question, who asked and its state. */
export const QuestionRow = memo(function QuestionRow({ text, meta, votes, voted, voteLabel, onVote, canVote, badge, onPress, flash, testID }: {
  text: string; meta: string; votes: number; voted: boolean; voteLabel: string; onVote: () => void; canVote: boolean;
  badge?: ReactNode; onPress?: () => void; flash?: boolean; testID?: string;
}) {
  return (
    <View style={[styles.question, flash && styles.flash]} testID={testID}>
      <Pressable
        onPress={onVote}
        disabled={!canVote}
        accessibilityRole="button"
        accessibilityState={{ selected: voted, disabled: !canVote }}
        aria-selected={voted}
        accessibilityLabel={`${voteLabel}: ${text}. ${votes}`}
        hitSlop={8}
        style={({ pressed }) => [styles.vote, voted ? styles.voteOn : styles.voteOff, !canVote && !voted && styles.voteIdle, pressed && styles.dim]}
      >
        <Icon name="arrow-up" size={16} tone={voted ? 'textOnAccent' : 'text'} />
        <Txt variant="smallStrong" tone={voted ? 'textOnAccent' : 'text'} fixed>{String(votes)}</Txt>
      </Pressable>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={`${text}. ${meta}`} style={styles.flex}>
        <Txt>{text}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{meta}</Txt>
        {badge}
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  shrink: { flexShrink: 1 },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  dim: { opacity: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: 84, height: 72, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', left: 6, bottom: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.photoGlass, alignItems: 'center', justifyContent: 'center' },
  stepsWrap: { gap: space.sm },
  stepsBleed: { marginHorizontal: -space.gutter, flexGrow: 0 },
  stepsRow: { gap: space.xs, paddingHorizontal: space.gutter, alignItems: 'stretch' },
  stepsCol: { gap: space.sm },
  step: { gap: space.xs, padding: space.lg, minHeight: 150, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.surface },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dotStep: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  dotOn: { width: 18, backgroundColor: colors.text },
  by: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  expert: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  media: { aspectRatio: 16 / 9, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  playBig: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.photoGlass, alignItems: 'center', justifyContent: 'center' },
  mediaTag: { position: 'absolute', left: 12, bottom: 12, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.photoGlass, maxWidth: '80%' },
  session: { ...smoothBox(SESSION), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  sessionIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  sessionLive: { backgroundColor: colors.accent },
  question: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.sm },
  flash: { backgroundColor: colors.accentSoft, borderRadius: radius.sm, marginHorizontal: -space.xs, paddingHorizontal: space.xs },
  vote: { width: 48, minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 0 },
  voteOn: { backgroundColor: colors.accent },
  voteOff: { backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  voteIdle: { opacity: 0.5 },
});
