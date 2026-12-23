import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import {
  checkFeedback, color as colors, FEEDBACK_MAX, FEEDBACK_PLACES, FEEDBACK_TOPICS, keepScreenshot, radius, space,
  type FeedbackInput, type FeedbackShot, type FeedbackKind, type FeedbackPlace, type FeedbackTopic,
} from '@nel/shared';
import { failureOf, useSendFeedback } from '../src/services';
import { usePrefs } from '../src/state/prefs';
import { useOutbox } from '../src/state/outbox';
import { useT } from '../src/lib/i18n';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import { feedbackContext } from '../src/features/account/leave';
import { useKnownMe } from '../src/features/account/knownMe';
import { Button, Chip, FlowScreen, FlowSection, Icon, Note, Reveal, Row, Scene, Segmented, TextField, Txt, type IconName } from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';

const SHOT: SmoothSpec = { radius: radius.md, fill: colors.surface };

const TOPIC_ICON: Record<FeedbackTopic, IconName> = {
  growing: 'camera-outline', watching: 'eye-outline', ranks: 'leaderboard-outline', new: 'sparkles-outline',
  broke: 'bug-outline', snap: 'image-outline', info: 'info-outline', rules: 'shield-outline', other: 'chat-outline',
};

type Phase = { kind: 'write' } | { kind: 'sent'; queued: boolean };

/**
 * Suggest a feature or report a problem (PRD 28a), opened from Profile. A topic is the only thing asked for; the
 * comment is optional. What goes with the message (who sent it, app version, phone, language) is said plainly
 * on the page. Offline, the message waits on the phone and goes when the app is back online. A paused account
 * can still send one.
 */
export default function FeedbackScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ kind?: string; from?: string }>();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const [kind, setKind] = useState<FeedbackKind>(params.kind === 'problem' ? 'problem' : 'idea');
  const [topic, setTopic] = useState<FeedbackTopic | null>(null);
  const [place, setPlace] = useState<FeedbackPlace | null>(null);
  const [comment, setComment] = useState('');
  const [shot, setShot] = useState<FeedbackShot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'write' });
  const send = useSendFeedback();
  const { me } = useKnownMe();
  const sending = useRef(false);

  const length = [...comment].length;
  const over = length > FEEDBACK_MAX;
  const input: FeedbackInput = { kind, topic, place: kind === 'problem' ? place : null, comment, screenshot: keepScreenshot(kind, shot) };

  const pickShot = async () => {
    selectFeedback(lite);
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: false });
      const a = r.canceled ? null : r.assets?.[0];
      if (a) setShot(keepScreenshot('problem', { uri: a.uri, width: a.width, height: a.height }));
    } catch { /* the picker closed or is not available: nothing attached */ }
  };
  const ready = checkFeedback(input).ok;

  const pickKind = (k: FeedbackKind) => {
    if (k === kind) return;
    selectFeedback(lite);
    setKind(k);
    setTopic(null);
    setPlace(null);
    setProblem(null);
  };

  const submit = async () => {
    const check = checkFeedback(input);
    if (!check.ok || sending.current) return;
    sending.current = true;
    setProblem(null);
    tapFeedback('light', lite);
    const context = feedbackContext(me, locale, typeof params.from === 'string' ? params.from : '/profile');
    const clean = { ...input, comment: check.comment };
    try {
      await send.mutateAsync({ input: clean, context });
      setPhase({ kind: 'sent', queued: false });
    } catch (e) {
      const f = failureOf(e);
      if (f.kind === 'offline' || f.kind === 'network') {
        useOutbox.getState().add(clean, context);
        setPhase({ kind: 'sent', queued: true });
      } else if (f.code === 'feedback_daily') {
        setProblem(t('fb.limit'));
      } else {
        setProblem(t('fb.failed'));
      }
    } finally {
      sending.current = false;
    }
  };

  if (phase.kind === 'sent') {
    return (
      <FlowScreen
        title={t('fb.sent.title', { name: me.nickname || t('fb.friend') })}
        body={phase.queued ? t('fb.queued') : t('fb.sent.body')}
        top={<View style={styles.scene}><Scene kind="sprout" width={168} /></View>}
        footer={<Button label={t('fb.done')} onPress={() => router.back()} full size="lg" />}
      />
    );
  }

  return (
    <FlowScreen
      onBack={() => router.back()}
      backLabel={t('common.back')}
      title={t(`fb.kind.${kind}`)}
      body={t(`fb.lead.${kind}`)}
      top={
        <Segmented
          options={[{ key: 'idea', label: t('fb.tab.idea') }, { key: 'problem', label: t('fb.tab.problem') }]}
          value={kind}
          onChange={pickKind}
        />
      }
      footer={
        <>
          {problem ? (
            <View style={styles.problem} accessibilityLiveRegion="polite">
              <Icon name="alert-circle-outline" size={16} tone="danger" />
              <Txt variant="small" tone="danger" style={styles.flex}>{problem}</Txt>
            </View>
          ) : !ready && !over ? (
            <Txt variant="small" tone="textMuted" align="center">{t('fb.pickTopic')}</Txt>
          ) : null}
          <Button label={t('fb.send')} onPress={submit} full size="lg" disabled={!ready} loading={send.isPending} accessibilityLabel={t('fb.send')} />
        </>
      }
    >
      <FlowSection title={t(`fb.topicLabel.${kind}`)}>
        <Row wrap gap={8}>
          {(FEEDBACK_TOPICS[kind] as readonly FeedbackTopic[]).map((k) => (
            <Chip
              key={k}
              label={t(`fb.topic.${k}`)}
              icon={TOPIC_ICON[k]}
              selected={topic === k}
              onPress={() => { selectFeedback(lite); setTopic(topic === k ? null : k); setProblem(null); }}
            />
          ))}
        </Row>
      </FlowSection>

      {kind === 'problem' ? (
        <Reveal key="place">
          <FlowSection title={t('fb.placeLabel')}>
            <Row wrap gap={8}>
              {FEEDBACK_PLACES.map((k) => (
                <Chip key={k} label={t(`fb.place.${k}`)} selected={place === k} onPress={() => { selectFeedback(lite); setPlace(place === k ? null : k); }} />
              ))}
            </Row>
          </FlowSection>
        </Reveal>
      ) : null}

      <TextField
        label={t('fb.comment.label')}
        value={comment}
        onChangeText={(v) => { setComment(v); if (problem) setProblem(null); }}
        placeholder={t(`fb.comment.${kind}`)}
        multiline
        maxLength={FEEDBACK_MAX + 200}
        counter={length > FEEDBACK_MAX * 0.8 ? t('fb.count', { count: grouped(length) }) : undefined}
        over={over}
        error={over ? t('fb.tooLong') : null}
        testID="feedback-comment"
      />

      {kind === 'problem' ? (
        shot ? (
          <View style={styles.shot} accessible accessibilityLabel={t('fb.shotAttached')}>
            <SmoothFill {...SHOT} />
            <Image source={{ uri: shot.uri }} style={[styles.thumb, { aspectRatio: shot.width / shot.height }]} resizeMode="cover" />
            <View style={styles.flex}>
              <Txt variant="bodyStrong">{t('fb.shotAttached')}</Txt>
              <Txt variant="small" tone="textMuted">{t('fb.shotSub')}</Txt>
            </View>
            <Pressable onPress={() => { selectFeedback(lite); setShot(null); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('fb.shotRemove')} style={styles.remove}>
              <Icon name="close" size={18} tone="textMuted" />
            </Pressable>
          </View>
        ) : (
          <Button label={t('fb.shot')} icon="image-outline" variant="secondary" onPress={pickShot} full />
        )
      ) : null}

      <Note icon="shield-checkmark">{t('fb.context')}</Note>
    </FlowScreen>
  );
}

/** 1234 → "1,234" without Intl (not every Android engine has it). */
function grouped(n: number): string {
  return n >= 1000 ? `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}` : String(n);
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scene: { alignItems: 'center', paddingTop: space.lg },
  problem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  shot: { ...smoothBox(SHOT), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
  thumb: { height: 64, maxWidth: 64, borderRadius: 8, backgroundColor: colors.surfaceMuted },
  remove: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
