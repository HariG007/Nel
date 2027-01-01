import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type MessageKey, type SemanticColor, type Stage } from '@nel/shared';
import { AvatarStack, Card, Chip, Icon, Row, Txt, type IconName } from '../../ui';
import { useT } from '../../lib/i18n';

/** How a result reads: green when it counted, amber while waiting, red for a retake, grey when nothing changed. */
export type ResultTone = 'ok' | 'wait' | 'bad' | 'quiet';

const TONE: Record<ResultTone, { fill: SemanticColor; ink: SemanticColor }> = {
  ok: { fill: 'accentSoft', ink: 'accentText' },
  wait: { fill: 'warningSoft', ink: 'warningText' },
  bad: { fill: 'dangerSoft', ink: 'danger' },
  quiet: { fill: 'well', ink: 'text' },
};

/**
 * The snap, large, with what happened on a light badge (top left) and, when it counted, the Send bar along the
 * bottom: who it can go to and one Send button (PRD 7.14). Nicknames only, never a place.
 */
export function SnapPhoto({ uri, badge, send }: {
  uri: string | null;
  badge: { tone: ResultTone; icon: IconName; text: string } | null;
  send: { people: readonly string[]; sent: number; loading: boolean; onPress: () => void } | null;
}) {
  const t = useT();
  return (
    <View style={styles.photo} accessible={false}>
      {uri ? (
        <Image source={{ uri }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors accessibilityLabel={t('res.yourSnap')} />
      ) : (
        <View style={[styles.fill, styles.center]} accessible accessibilityLabel={t('res.yourSnap')}><Icon name="camera-outline" size={36} tone="accentText" /></View>
      )}
      {badge ? (
        <View style={styles.badge} testID="result-badge">
          <Icon name={badge.icon} size={16} tone={TONE[badge.tone].ink} />
          <Txt variant="smallStrong" tone={TONE[badge.tone].ink}>{badge.text}</Txt>
        </View>
      ) : null}
      {send ? <SendBar {...send} /> : null}
    </View>
  );
}

function SendBar({ people, sent, loading, onPress }: { people: readonly string[]; sent: number; loading: boolean; onPress: () => void }) {
  const t = useT();
  const title = sent ? (sent === 1 ? t('sn.sentCountOne') : t('sn.sentCount', { count: sent })) : t('res.send.title');
  const [a, b] = people;
  const who = loading ? t('res.send.loading')
    : !a ? t('res.send.none')
    : !b ? a
    : people.length === 2 ? t('res.send.two', { a, b })
    : t('res.send.many', { a, b, n: people.length - 2 });
  return (
    <View style={styles.bar}>
      {people.length ? <AvatarStack names={people.slice(0, 2)} size={28} /> : <View style={styles.barIcon}><Icon name="people-outline" size={18} tone="accentText" /></View>}
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{who}</Txt>
      </View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={sent ? `${title}. ${t('sn.sendA11y')}` : t('sn.sendA11y')}
        hitSlop={6}
        testID="send-snap"
        style={({ pressed }) => [styles.send, pressed && styles.pressed]}
      >
        <Icon name="send-outline" size={18} tone="textOnPrimary" />
        <Txt variant="bodyStrong" tone="textOnPrimary">{sent ? t('res.send.again') : t('sn.send')}</Txt>
      </Pressable>
    </View>
  );
}

/**
 * What the snap did, as one card: a soft round icon in the state's colour (top left, beside the first line), the
 * heading and one line, then what was earned and any quiet link under the text column.
 */
export function OutcomeCard({ tone, icon, title, body, earned, link, testID }: {
  tone: ResultTone;
  icon: IconName;
  title: string;
  body?: string;
  earned?: ReadonlyArray<{ icon: IconName; text: string }>;
  link?: { icon: IconName; label: string; onPress: () => void };
  testID?: string;
}) {
  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.head} testID={testID}>
        <View style={[styles.tile, { backgroundColor: colors[TONE[tone].fill] }]}><Icon name={icon} size={26} tone={TONE[tone].ink} /></View>
        <View style={[styles.flex, styles.text]}>
          <Txt variant="h2" accessibilityRole="header">{title}</Txt>
          {body ? <Txt tone="textMuted">{body}</Txt> : null}
        </View>
      </View>
      {earned && earned.length ? (
        <>
          <View style={styles.rule} />
          <View style={styles.earned} accessible accessibilityLabel={earned.map((e) => e.text).join(', ')}>
            {earned.map((e) => (
              <View key={e.text} style={styles.earnedItem}>
                <Icon name={e.icon} size={18} tone="accentText" />
                <Txt variant="smallStrong">{e.text}</Txt>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {link ? (
        <Pressable onPress={link.onPress} accessibilityRole="button" accessibilityLabel={link.label} hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <Icon name={link.icon} size={18} tone="accentText" />
          <Txt variant="smallStrong" tone="accentText">{link.label}</Txt>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** A plain card for a tip or a note under the result (the icon top left, like the result card). */
export function ResultNote({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.noteRow}>
        <Icon name={icon} size={20} tone="accentText" />
        <Txt style={styles.flex}>{children}</Txt>
      </View>
    </Card>
  );
}

/** The optional stage tap, in its own card. */
export function StageCard({ taps, picked, onPick, hint }: { taps: readonly Stage[]; picked: Stage | null; onPick: (s: Stage) => void; hint: string | null }) {
  const t = useT();
  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.stageHead}>
        <Txt variant="bodyStrong" accessibilityRole="header" style={styles.flex}>{t('res.stage.title')}</Txt>
        <Txt variant="caption" tone="textFaint">{t('res.stage.optional')}</Txt>
      </View>
      <Row wrap gap={space.xs}>
        {taps.map((s) => <Chip key={s} label={t(`stage.${s}` as MessageKey)} selected={picked === s} onPress={() => onPick(s)} />)}
      </Row>
      {hint ? <Txt variant="small" tone="textFaint">{hint}</Txt> : null}
    </Card>
  );
}

const TILE = 52;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  photo: { aspectRatio: 6 / 5, borderRadius: radius.group, overflow: 'hidden', backgroundColor: colors.accentSoft },
  badge: {
    position: 'absolute', left: space.sm, top: space.sm, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingVertical: 7, paddingLeft: 10, paddingRight: space.sm, borderRadius: radius.pill, backgroundColor: colors.glassVeilNoBlur,
  },
  bar: {
    position: 'absolute', left: space.sm, right: space.sm, bottom: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingVertical: 10, paddingLeft: space.sm, paddingRight: 10, borderRadius: radius.md + 4, backgroundColor: colors.glassVeilNoBlur,
  },
  barIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  send: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.primary },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  card: { padding: 18, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  tile: { width: TILE, height: TILE, borderRadius: TILE / 2, alignItems: 'center', justifyContent: 'center' },
  text: { gap: 2, paddingTop: 2 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginTop: space.xxs },
  // Earned items and the link line up with the text, not the icon.
  earned: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md + 4, rowGap: space.xs, paddingLeft: TILE + 14 },
  earnedItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: TILE + 14, minHeight: 32, alignSelf: 'flex-start' },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  stageHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
