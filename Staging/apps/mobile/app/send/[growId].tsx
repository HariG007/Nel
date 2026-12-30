import { useMemo, useRef, useState } from 'react';
import { Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { createURL } from 'expo-linking';
import {
  color as colors, getPlant, orderTargets, sentSummary, SNAP_NOTE_CHIPS, SNAP_NOTE_MAX, SNAP_PER_SEND, space,
  type MessageKey, type SnapTarget, type SnapToSend,
} from '@nel/shared';
import { failureOf, useSendSnap, useSnapTargets } from '../../src/services';
import { useSnapSends } from '../../src/state/snapSends';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { useLocalPhoto } from '../../src/features/journal/local';
import { selectFeedback, tapFeedback } from '../../src/lib/haptics';
import {
  Button, Chip, EmptyState, ErrorState, LoadingState, NoteField, PersonPick, PickedStack, RecentPick, RoundButton, Screen, SearchField, Txt,
} from '../../src/ui';

/**
 * S61 Send your snap (PRD 7.14): the counted snap at the top, then your followers to pick from (recent first, then
 * A to Z, searchable), an optional short note, and Send to N. Only followers can be picked; location never travels.
 * Anyone else is reached with Share outside Nel. One key per visit, so a retry never sends twice.
 */
export default function SendSnapScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ growId: string; day?: string }>();
  const growId = typeof params.growId === 'string' ? params.growId : '';
  const day = typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : null;
  const targets = useSnapTargets(growId, day);
  const d = targets.data;

  return (
    <>
      <Stack.Screen
        options={{
          title: t('sn.title'),
          headerRight: d ? () => <RoundButton icon="share-outline" label={t('sn.outside')} onPress={() => shareOutside(t, d.snap)} testID="send-outside" /> : undefined,
        }}
      />
      {targets.isPending ? (
        <Screen withTabBar={false} underHeader><LoadingState rows={6} /></Screen>
      ) : targets.isError && !d ? (
        <Screen withTabBar={false} underHeader><ErrorState failure={failureOf(targets.error)} onRetry={() => targets.refetch()} /></Screen>
      ) : d ? (
        <Picker snap={d.snap} people={d.people} dailyLeft={d.dailyLeft} />
      ) : null}
    </>
  );
}

type T = ReturnType<typeof useT>;

/** Everyone else: the plant page link through the phone's share sheet, with no place in it (PRD 7.10). */
function shareOutside(t: T, snap: SnapToSend) {
  const plant = getPlant(snap.plantId).name.en;
  Share.share({ message: t('sn.shareText', { plant, n: snap.day, link: createURL(`/grow/${snap.growId}`) }) }).catch(() => undefined);
}

function Picker({ snap, people, dailyLeft }: { snap: SnapToSend; people: SnapTarget[]; dailyLeft: number }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const send = useSendSnap();
  const add = useSnapSends((s) => s.add);
  // The snap comes from the journal on this phone; it is uploaded small only when it is sent (29 Dec 2026).
  const local = useLocalPhoto(snap.growId, { day: snap.takenOn, small: true });
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const key = useRef(`snap:${snap.growId}:${snap.takenOn}:${Date.now()}`);
  const cap = Math.min(SNAP_PER_SEND, dailyLeft);
  const { recent, all } = useMemo(() => orderTargets(people, query), [people, query]);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const plant = getPlant(snap.plantId).name[locale];

  const toggle = (id: string) => {
    if (picked.includes(id)) { selectFeedback(lite); setPicked(picked.filter((x) => x !== id)); return; }
    if (picked.length >= cap) {
      tapFeedback('medium', lite);
      useToast.getState().show(dailyLeft < SNAP_PER_SEND && picked.length >= dailyLeft ? t('sn.daily') : t('sn.max', { count: SNAP_PER_SEND }));
      return;
    }
    selectFeedback(lite);
    setPicked([...picked, id]);
  };

  const submit = () => {
    if (!picked.length || send.isPending) return;
    tapFeedback('light', lite);
    send.mutate({ growId: snap.growId, takenOn: snap.takenOn, to: picked, note, key: key.current }, {
      onSuccess: (r) => {
        const names = r.delivered.map((p) => p.nickname);
        const s = sentSummary(names);
        add(snap.growId, snap.takenOn, names.length);
        tapFeedback('medium', lite);
        useToast.getState().show(
          s.kind === 'one' ? t('sn.done.one', { a: s.a })
          : s.kind === 'two' ? t('sn.done.two', { a: s.a, b: s.b })
          : s.kind === 'many' ? t('sn.done.many', { a: s.a, b: s.b, count: s.more })
          : t('sn.done.none'),
        );
        router.back();
      },
      onError: (err) => {
        const f = failureOf(err);
        // The same key is kept, so trying again cannot send twice.
        useToast.getState().show(f.kind === 'offline' || f.kind === 'network' ? t('sn.offline') : f.code === 'snap_daily_limit' ? t('sn.daily') : f.kind === 'suspended' ? f.message : t('sn.failed'), 'problem');
      },
    });
  };

  const pickedNames = picked.map((id) => byId.get(id)?.nickname ?? '').filter(Boolean);
  const footer = (
    <View style={styles.footer}>
      {picked.length ? (
        <>
          {!note ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
              {SNAP_NOTE_CHIPS.map((c) => <Chip key={c} label={t(`sn.chip.${c}` as MessageKey)} onPress={() => { selectFeedback(lite); setNote(t(`sn.chip.${c}` as MessageKey)); }} />)}
            </ScrollView>
          ) : null}
          <NoteField value={note} onChangeText={setNote} placeholder={t('sn.note')} max={SNAP_NOTE_MAX} testID="send-note" />
        </>
      ) : null}
      <View style={styles.sendRow}>
        <PickedStack names={pickedNames} label={pickedNames.join(', ')} />
        <View style={styles.flex}>
          <Button
            label={!picked.length ? t('sn.pick') : picked.length === 1 ? t('sn.ctaOne') : t('sn.cta', { count: picked.length })}
            icon={picked.length ? 'send-outline' : undefined}
            onPress={submit}
            disabled={!picked.length}
            loading={send.isPending}
            full
            size="lg"
          />
        </View>
      </View>
    </View>
  );

  return (
    <Screen withTabBar={false} underHeader footer={people.length ? footer : undefined} footerSolid>
      <View style={styles.snap} accessible accessibilityLabel={t('sn.photoA11y', { plant, n: snap.day })}>
        <Image source={local ? { uri: local } : snap.photoUrl ? { uri: snap.photoUrl } : plantPhoto(snap.plantId)} style={styles.thumb} resizeMode="cover" />
        <View style={styles.flex}>
          <Txt variant="bodyStrong" numberOfLines={1}>{`${plant} · ${t('common.day', { n: snap.day })}`}</Txt>
          <Txt variant="small" tone="textFaint">{t('sn.privacy')}</Txt>
        </View>
      </View>

      {!people.length ? (
        <EmptyState title={t('sn.empty.title')} body={t('sn.empty.body')} action={{ label: t('sn.outside'), onPress: () => shareOutside(t, snap) }} />
      ) : (
        <>
          <SearchField value={query} onChangeText={setQuery} placeholder={t('sn.search')} clearLabel={t('sn.clear')} testID="send-search" />
          {recent.length ? (
            <View style={styles.block}>
              <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header">{t('sn.recent')}</Txt>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recents}>
                {recent.map((p) => <RecentPick key={p.id} name={p.nickname} picked={picked.includes(p.id)} sent={p.sent} sentLabel={t('sn.sentTag')} onPress={() => toggle(p.id)} />)}
              </ScrollView>
            </View>
          ) : null}
          <View style={styles.block}>
            <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header">{t('sn.all')}</Txt>
            {all.length ? (
              <View style={styles.card}>
                {all.map((p, i) => (
                  <PersonPick key={p.id} name={p.nickname} city={p.city} picked={picked.includes(p.id)} sent={p.sent} sentLabel={t('sn.sentTag')} first={i === 0} onPress={() => toggle(p.id)} />
                ))}
              </View>
            ) : (
              <Txt tone="textMuted" align="center" style={styles.none} accessibilityLiveRegion="polite">{t('sn.none', { q: query.trim() })}</Txt>
            )}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  snap: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  thumb: { width: 56, height: 56, borderRadius: 14, backgroundColor: colors.accentSoft },
  block: { gap: space.xs },
  recents: { gap: space.xs, paddingVertical: 2 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', overflow: 'hidden' },
  none: { paddingVertical: space.lg },
  footer: { gap: space.sm },
  chips: { gap: space.xs },
  sendRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
