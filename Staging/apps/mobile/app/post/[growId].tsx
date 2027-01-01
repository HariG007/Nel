import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  checkShareCaption, collagePresets, getPlant, journalFor, presetCollage, presetOf, SHARE_CAPTION_MAX, space, toggleCollage,
  type CollagePreset, type JournalEntry, type MessageKey, type ShareInput,
} from '@nel/shared';
import { failureOf, useShareState, useShareToFeed } from '../../src/services';
import { useJournal } from '../../src/state/journal';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { photoUri, sharePhoto, thumbUri } from '../../src/lib/journalFs';
import { plantPhoto } from '../../src/lib/photos';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import { PickSheet, type PickRow } from '../../src/features/share/PickSheet';
import { EmptyState, ErrorState, Icon, LoadingState, Pill, PrintFan, Screen, Segmented, ShareComposer, Txt, type PrintCard } from '../../src/ui';

type Pick = CollagePreset | 'own';

/**
 * Share to the feed (founder, 31 Dec 2026, variant 11A): this plant's journal photos as prints fanned on the page,
 * a switch for the ready sets (first and latest, highlights, every day), "Choose days" for a list with a checkbox
 * a day, and the line and Post pinned at the bottom. The post shows its photos oldest first. A milestone waiting for
 * this plant is posted as that milestone; otherwise this week's free share is used. Only the photos in the post
 * leave the phone, each made small; watchers see the city, never the place. The line is checked like any public
 * text (no links, contacts or markup) here and on the server.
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

  // Only days whose photo is really on this phone can be shared (a restore, a new phone or a cleared journal can keep
  // a day's record without its photo): never a stand-in picture, never a post that would fail.
  const counted = useMemo(() => journalFor(index, growId).filter((e) => e.counted !== false), [index, growId]);
  const entries = useMemo(() => counted.filter((e) => photoUri(e.file, e.thumb) !== null), [counted]);
  const presets = useMemo(() => collagePresets(entries), [entries]);
  const [own, setOwn] = useState<JournalEntry[] | null>(null);
  const [preset, setPreset] = useState<CollagePreset | null>(null);
  const [sheet, setSheet] = useState(false);
  const [warn, setWarn] = useState<'max' | 'min' | null>(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(`share:${growId}:${Date.now()}`).current;

  // What is in the post: your own pick while every photo in it is still in the journal, else the chosen set, else
  // highlights (or the first set there is), else the one photo.
  const start: CollagePreset | null = presets.includes('highlights') ? 'highlights' : presets[0] ?? null;
  const ownLive = own && own.length > 0 && own.every((p) => entries.some((e) => e.id === p.id)) ? own : null;
  const chosen = preset && presets.includes(preset) ? preset : start;
  const photos = ownLive ?? (chosen ? presetCollage(entries, chosen) : entries.slice(-1));
  const pick: Pick = presetOf(photos, entries) ?? 'own';

  const s = state.data;
  const milestone = s?.milestones.find((m) => m.growId === growId) ?? null;
  const grow = s?.grows.find((g) => g.growId === growId) ?? null;
  const plantId = grow?.plantId ?? entries[0]?.plantId ?? null;
  const plant = plantId ? getPlant(plantId).name[locale] : '';
  const kind: ShareInput['kind'] | null = milestone ? 'milestone' : s && s.weeklyLeft > 0 ? 'weekly' : null;
  const line = checkShareCaption(caption);
  const lineError = line.ok ? null : t(`sh.line.${line.reason}` as MessageKey, { n: SHARE_CAPTION_MAX });

  const fallback = plantPhoto(plantId ?? 'mustard');
  const sourceOf = useCallback((e: JournalEntry) => { const u = thumbUri(e.thumb) ?? photoUri(e.file, e.thumb); return u ? { uri: u } : fallback; }, [fallback]);
  const cards: PrintCard[] = photos.map((p) => ({ key: p.id, source: sourceOf(p), day: t('jr.day', { n: p.growDay }) }));
  const dayList = (() => {
    const d = photos.map((p) => t('jr.day', { n: p.growDay }));
    if (d.length <= 1) return d[0] ?? '';
    if (d.length === 2) return t('sh.daysTwo', { a: d[0]!, b: d[1]! });
    if (d.length === 3) return t('sh.daysThree', { a: d[0]!, b: d[1]!, c: d[2]! });
    return t('sh.daysMany', { n: d.length, a: d[0]!, b: d[d.length - 1]! });
  })();

  const choosePreset = (k: Pick) => {
    if (k === 'own') { setSheet(true); return; }
    setOwn(null);
    setPreset(k);
  };
  const toggle = (id: string) => {
    const e = entries.find((x) => x.id === id);
    if (!e) return;
    const r = toggleCollage(photos, e, entries);
    if (!r.ok) { setWarn(r.reason); tapFeedback('light', lite); return; }
    selectFeedback(lite);
    setWarn(null);
    setOwn(r.picked);
  };

  const submit = async () => {
    if (!kind || busy || photos.length === 0 || !line.ok) return;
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
        growId, kind, milestoneId: milestone?.id ?? null, caption: line.text,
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

  const rows: PickRow[] = useMemo(() => entries.slice().reverse().map((e) => {
    const on = photos.some((p) => p.id === e.id);
    const date = shortDay(e.day, locale);
    return {
      id: e.id, source: sourceOf(e), title: t('jr.day', { n: e.growDay }), sub: date, on,
      a11y: `${t('jr.day', { n: e.growDay })}, ${date}${on ? `, ${t('sh.inPost')}` : ''}`,
    };
  }), [entries, photos, locale, t, sourceOf]);

  let body;
  let footer;
  if (state.isPending || !ready) body = <LoadingState rows={4} />;
  else if (state.isError && !s) body = <ErrorState failure={failureOf(state.error)} onRetry={() => { void state.refetch(); }} />;
  else if (entries.length === 0) {
    // Nothing to share yet: snap first (founder, 1 Jan 2027). Days recorded without their photo say so.
    body = (
      <EmptyState
        scene="tray"
        title={counted.length ? t('sh.missingTitle') : t('sh.noPhotos')}
        body={counted.length ? t('sh.missingBody') : t('sh.noPhotosBody')}
        action={{ label: t('jr.snap'), onPress: () => router.replace('/camera') }}
      />
    );
  }
  else if (!kind) body = <EmptyState title={t('sh.usedTitle')} body={s?.nextWeeklyOn ? t('sh.usedBody', { date: shortDay(s.nextWeeklyOn, locale) }) : t('sh.usedBodyPlain')} />;
  else {
    const options = presets.map((k) => ({ key: k as Pick, label: t(`sh.preset.${k === 'every' && entries.length > 7 ? 'spread' : k}` as MessageKey) }));
    body = (
      <View style={styles.page}>
        <View style={styles.head}>
          <Pill label={kind === 'milestone' ? t('sh.kind.milestone') : t('sh.kind.weekly')} tone={kind === 'milestone' ? 'accent' : 'neutral'} />
          {entries.length > 1 ? <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.flex} align="right">{t('sh.ofDays', { n: photos.length, total: entries.length })}</Txt> : null}
        </View>
        <View>
          <Txt variant="h3" accessibilityRole="header">{title}</Txt>
          <Txt variant="small" tone="textMuted">{plant}</Txt>
        </View>
        <PrintFan
          cards={photos.length > 3 ? [photos[0]!, photos[Math.floor((photos.length - 1) / 2)]!, photos[photos.length - 1]!].map((p) => cards.find((c) => c.key === p.id)!) : cards}
          more={Math.max(0, photos.length - 3)}
          onPress={() => setSheet(true)}
          label={t('sh.fanA11y', { list: dayList })}
          hint={t('sh.fanHint')}
          testID="share-collage"
        />
        {options.length >= 2 ? <Segmented options={options} value={pick} onChange={choosePreset} /> : null}
        {entries.length > 1 ? (
        <View style={styles.pickLine}>
          <Txt variant="small" tone="textMuted" style={styles.flex} numberOfLines={2}>{dayList}</Txt>
          {entries.length > 1 ? (
            <Pressable onPress={() => setSheet(true)} accessibilityRole="button" accessibilityLabel={t('sh.choose')} hitSlop={8} testID="share-choose" style={({ pressed }) => [styles.choose, pressed && styles.pressed]}>
              <Txt variant="smallStrong" tone="accentText">{t('sh.choose')}</Txt>
              <Icon name="chevron-forward" size={14} tone="accentText" />
            </Pressable>
          ) : null}
        </View>
        ) : null}
        <View style={styles.privacy}>
          <Icon name="shield-checkmark" size={14} tone="textFaint" />
          <Txt variant="caption" tone="textFaint" style={styles.flex}>{photos.length === 1 ? t('sh.privacyOne') : t('sh.privacy', { n: photos.length })}</Txt>
        </View>
      </View>
    );
    footer = (
      <ShareComposer
        value={caption}
        onChange={setCaption}
        placeholder={t('sh.captionLong')}
        label={t('sh.caption')}
        max={SHARE_CAPTION_MAX}
        meta={kind === 'milestone' ? t('sh.metaMilestone') : t('sh.metaWeekly', { n: s?.weeklyLeft ?? 0 })}
        error={lineError}
        post={{ label: busy ? t('sh.posting') : t('sh.post'), onPress: submit, busy, disabled: !line.ok || photos.length === 0 }}
      />
    );
  }

  const screen = <Screen withTabBar={false} underHeader footer={footer}>{body}</Screen>;
  return (
    <>
      <Stack.Screen options={{ title: t('sh.screen') }} />
      {Platform.OS === 'ios' ? <KeyboardAvoidingView style={styles.flex} behavior="padding">{screen}</KeyboardAvoidingView> : screen}
      <PickSheet visible={sheet} rows={rows} count={photos.length} warn={warn} onToggle={toggle} onClose={() => { setSheet(false); setWarn(null); }} />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pickLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  choose: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 },
  pressed: { opacity: 0.7 },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
});
