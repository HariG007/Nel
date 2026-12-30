import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  COLLAGE_MAX, getPlant, journalFor, pickCollage, SHARE_CAPTION_MAX, space, swapCollage,
  type JournalEntry, type ShareInput,
} from '@nel/shared';
import { failureOf, useShareState, useShareToFeed } from '../../src/services';
import { useJournal } from '../../src/state/journal';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { photoUri, sharePhoto, thumbUri } from '../../src/lib/journalFs';
import { plantPhoto } from '../../src/lib/photos';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import {
  Button, CollageCard, EmptyState, ErrorState, JournalGrid, LoadingState, Note, NoteField, Pill, Screen, Sheet, Stepper, Txt,
} from '../../src/ui';

/**
 * Share to the feed (founder, 29 Dec 2026): one collage card of this plant's journal photos, the first and the
 * latest with the days between, swapped by tapping a photo. A milestone waiting for this plant is posted as that
 * milestone; otherwise this week's free share is used. Only the photos on the card leave the phone, each shrunk
 * to a small picture; the city shows, never the exact place.
 */
export default function ShareScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const params = useLocalSearchParams<{ growId: string }>();
  const growId = typeof params.growId === 'string' ? params.growId : '';
  const state = useShareState();
  const post = useShareToFeed();
  const { ready, index } = useJournal();
  useEffect(() => { void useJournal.getState().load(); }, []);

  const entries = useMemo(() => journalFor(index, growId).filter((e) => e.counted !== false), [index, growId]);
  const [count, setCount] = useState<number | null>(null);
  const [picked, setPicked] = useState<JournalEntry[] | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(`share:${growId}:${Date.now()}`).current;

  const max = Math.min(COLLAGE_MAX, entries.length);
  const n = Math.max(1, Math.min(count ?? max, max));
  const photos = picked && picked.length === n && picked.every((p) => entries.some((e) => e.id === p.id)) ? picked : pickCollage(entries, n);
  const s = state.data;
  const milestone = s?.milestones.find((m) => m.growId === growId) ?? null;
  const grow = s?.grows.find((g) => g.growId === growId) ?? null;
  const plantId = grow?.plantId ?? entries[0]?.plantId ?? null;
  const plant = plantId ? getPlant(plantId).name[locale] : '';
  const kind: ShareInput['kind'] | null = milestone ? 'milestone' : s && s.weeklyLeft > 0 ? 'weekly' : null;

  const submit = async () => {
    if (!kind || busy || photos.length === 0) return;
    setBusy(true);
    tapFeedback('light', lite);
    try {
      const small = [];
      for (const p of photos) {
        const src = photoUri(p.file, p.thumb);
        const out = src ? await sharePhoto(src) : null;
        if (!out) throw new Error('photo');
        small.push({ ...out, day: p.day });
      }
      const input: ShareInput = {
        growId, kind, milestoneId: milestone?.id ?? null, caption: caption.trim(),
        photos: small.map((x) => ({ day: x.day, bytes: x.bytes, width: x.width, height: x.height })),
      };
      await post.mutateAsync({ input, uris: small.map((x) => x.uri), key });
      tapFeedback('medium', lite);
      useToast.getState().show(t('sh.posted'), 'done');
      router.back();
    } catch (e) {
      useToast.getState().show(e instanceof Error && e.message === 'photo' ? t('sh.photoFailed') : failureOf(e).message, 'problem');
    } finally {
      setBusy(false);
    }
  };

  const title = milestone
    ? milestone.kind === 'streak' ? t('sh.title.streak', { n: milestone.value }) : milestone.kind === 'harvest' ? t('sh.title.harvest') : t('sh.title.level', { n: milestone.value })
    : t('sh.title.weekly');

  let body;
  if (state.isPending || !ready) body = <LoadingState rows={4} />;
  else if (state.isError && !s) body = <ErrorState failure={failureOf(state.error)} onRetry={() => { void state.refetch(); }} />;
  else if (entries.length === 0) body = <EmptyState scene="tray" title={t('sh.noPhotos')} body={t('sh.noPhotosBody')} action={{ label: t('jr.snap'), onPress: () => router.replace('/camera') }} />;
  else if (!kind) body = <EmptyState title={t('sh.usedTitle')} body={s?.nextWeeklyOn ? t('sh.usedBody', { date: shortDay(s.nextWeeklyOn, locale) }) : t('sh.usedBodyPlain')} />;
  else {
    const sources = photos.map((p) => { const u = thumbUri(p.thumb); return u ? { uri: u } : null; });
    body = (
      <>
        <View style={styles.head}>
          <Pill label={kind === 'milestone' ? t('sh.kind.milestone') : t('sh.kind.weekly')} tone={kind === 'milestone' ? 'accent' : 'neutral'} />
          <Txt variant="h2" accessibilityRole="header">{title}</Txt>
          <Txt variant="small" tone="textMuted">{plant}</Txt>
        </View>
        <CollageCard
          sources={sources}
          fallback={plantPhoto(plantId ?? 'mustard')}
          label={t('sh.photo')}
          onSlot={entries.length > photos.length ? (i) => { selectFeedback(lite); setSlot(i); } : undefined}
          testID="share-collage"
        />
        {max > 1 ? (
          <Stepper
            value={n}
            min={1}
            max={max}
            onChange={(v) => { selectFeedback(lite); setCount(v); setPicked(null); }}
            label={t('sh.count', { n })}
            decLabel={t('sh.fewer')}
            incLabel={t('sh.more')}
          />
        ) : null}
        <NoteField value={caption} onChangeText={setCaption} placeholder={t('sh.caption')} max={SHARE_CAPTION_MAX} testID="share-caption" />
        <Note icon="shield-checkmark">{photos.length === 1 ? t('sh.privacyOne') : t('sh.privacy', { n: photos.length })}</Note>
        <Button label={busy ? t('sh.posting') : t('sh.post')} icon="share-up-outline" full loading={busy} onPress={submit} />
      </>
    );
  }

  const swapOptions = slot === null ? [] : entries.filter((e) => !photos.some((p) => p.id === e.id) || photos[slot]?.id === e.id);
  return (
    <>
      <Stack.Screen options={{ title: t('sh.screen') }} />
      <Screen withTabBar={false} underHeader>{body}</Screen>
      <Sheet visible={slot !== null} onClose={() => setSlot(null)} title={t('sh.swapTitle')}>
        <JournalGrid
          cells={swapOptions.slice().reverse().map((e) => {
            const u = thumbUri(e.thumb);
            const on = slot !== null && photos[slot]?.id === e.id;
            return {
              key: e.id, source: u ? { uri: u } : null, badge: t('jr.day', { n: e.growDay }), selected: on,
              label: t('jr.cellA11y', { plant, n: e.growDay, date: shortDay(e.day, locale) }),
              onPress: () => {
                if (slot === null) return;
                selectFeedback(lite);
                setPicked(swapCollage(photos, slot, e));
                setSlot(null);
              },
              testID: `share-pick-${e.id}`,
            };
          })}
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs },
});

