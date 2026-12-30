import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { color as colors, space, videoMode, youtubeId, youtubeLinks, type LearnItem, type MessageKey } from '@nel/shared';
import { failureOf, useLearnItem, useQnaBoard, useSaveLearn } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { useConnection } from '../../src/lib/network';
import { selectFeedback } from '../../src/lib/haptics';
import { ReportSheet } from '../../src/features/profile/ReportSheet';
import { kicker, langLine, learnPhoto, isVideo } from '../../src/features/learn/learnText';
import { EmptyState, ErrorState, ExpertLine, LearnMedia, LoadingState, Note, RoundButton, Screen, Txt } from '../../src/ui';

/**
 * One Learning Hub item (PRD 7.8): the media, title, who made it (verified experts carry the tick), the language and
 * subtitles, and the short text. Videos open on YouTube (embedded links only from YouTube); in Lite mode the photo
 * is not loaded and the button is a plain link, so nothing plays or downloads until the person chooses. Save sits in
 * the header; Report sits at the end.
 */
export default function LearnItemScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useLearnItem(id);
  const save = useSaveLearn();
  const lite = usePrefs((s) => s.lite);
  const it = item.data;
  const toggle = () => {
    if (!it) return;
    selectFeedback(lite);
    save.mutate({ id: it.id, on: !it.saved }, {
      onSuccess: (x) => useToast.getState().show(x.saved ? t('lh.savedToast') : t('lh.unsavedToast'), 'done'),
      onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
    });
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));
  return (
    <>
      <Stack.Screen
        options={{
          title: t('lh.title'),
          headerRight: it
            ? () => <RoundButton icon={it.saved ? 'bookmark' : 'bookmark-outline'} label={it.saved ? t('lh.unsave') : t('lh.save')} onPress={toggle} testID="learn-save" />
            : undefined,
        }}
      />
      <Screen withTabBar={false} underHeader onRefresh={() => item.refetch()} refreshing={item.isRefetching}>
        {item.isPending ? (
          <LoadingState rows={4} />
        ) : item.isError ? (
          failureOf(item.error).kind === 'not_found'
            ? <EmptyState title={failureOf(item.error).message} body="" action={{ label: t('sprouts.back'), onPress: back }} />
            : <ErrorState failure={failureOf(item.error)} onRetry={() => item.refetch()} />
        ) : it ? (
          <Item it={it} />
        ) : null}
      </Screen>
    </>
  );
}

function Item({ it }: { it: LearnItem }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const offline = usePrefs((s) => s.scenario === 'offline');
  const connection = useConnection();
  const qna = useQnaBoard();
  const [reporting, setReporting] = useState(false);
  const video = isVideo(it);
  const yt = youtubeId(it.videoUrl);
  const mode = videoMode({ lite, online: !offline && connection !== 'offline' });
  const links = yt ? youtubeLinks(yt, locale) : null;
  const play = () => { if (links) Linking.openURL(links.watch).catch(() => useToast.getState().show(t('lh.cannotOpen'), 'problem')); };
  const lang = langLine(it, locale, t);
  const question = it.answers ? qna.data?.questions.find((q) => q.id === it.answers) : undefined;

  return (
    <View style={styles.page}>
      <LearnMedia
        source={learnPhoto(it)}
        video={video}
        label={video ? (yt ? kicker(it, t) : t('lh.sampleVideo')) : undefined}
        onPlay={yt && mode !== 'offline' ? play : undefined}
        playLabel={t('lh.watch', { title: it.title })}
      />
      {video && yt && mode === 'offline' ? <Note icon="wifi-off-outline">{t('lh.offlineVideo')}</Note> : null}
      {video && yt && mode === 'link' ? <Note icon="data-saver">{t('lh.liteVideo')}</Note> : null}

      <View style={styles.head}>
        <Txt variant="caption" tone="textMuted">{`${kicker(it, t)}${it.pinned ? ` · ${t('lh.pinned')}` : ''}`}</Txt>
        <Txt variant="h2" accessibilityRole="header">{it.title}</Txt>
        <Txt tone="textMuted">{it.summary}</Txt>
      </View>

      <ExpertLine
        name={it.expert.name}
        role={[it.expert.role, it.expert.city].filter(Boolean).join(' · ')}
        verified={it.expert.verified}
        verifiedLabel={t('lh.verified')}
      />
      {lang ? <Txt variant="small" tone="textMuted">{lang}</Txt> : null}

      {question ? (
        <View style={styles.q}>
          <Txt variant="caption" tone="accentText">{t('lh.answers')}</Txt>
          <Txt variant="bodyStrong">{`“${question.text}”`}</Txt>
          <Txt variant="small" tone="textMuted">{t('lh.askedBy', { name: question.askedBy })}</Txt>
        </View>
      ) : null}

      <View style={styles.body}>
        {it.body.map((p, i) => (
          <View key={i} style={styles.para}>
            <View style={styles.num}><Txt variant="smallStrong" tone="accentText" fixed>{i + 1}</Txt></View>
            <Txt style={styles.flex}>{p}</Txt>
          </View>
        ))}
      </View>

      <Txt variant="small" tone="textMuted">{t('lh.draft')}</Txt>
      <Pressable onPress={() => setReporting(true)} accessibilityRole="button" accessibilityLabel={t('lh.report')} hitSlop={10} style={styles.report}>
        <Txt variant="smallStrong" tone="textMuted">{t('lh.report')}</Txt>
      </Pressable>
      <ReportSheet visible={reporting} target={{ id: it.id, name: it.title }} onClose={() => setReporting(false)} onBlock={() => undefined} hideBlock />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  head: { gap: 4 },
  flex: { flex: 1 },
  body: { gap: space.sm },
  para: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  q: { gap: 2, paddingLeft: space.sm, borderLeftWidth: 2, borderLeftColor: colors.accent },
  report: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
