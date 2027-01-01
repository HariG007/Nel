import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  clampMonth, getPlant, istDayKey, journalUse, shiftMonth, snapCalendar, snapMonths, snapReel, space,
  type JournalEntry, type SnapDay,
} from '@nel/shared';
import { useJournal } from '../src/state/journal';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { monthLabel, shortDay } from '../src/lib/dates';
import { selectFeedback } from '../src/lib/haptics';
import { sizeText } from '../src/features/journal/size';
import { SnapCalendar } from '../src/features/journal/SnapCalendar';
import { SnapViewer } from '../src/features/journal/SnapViewer';
import { SafetyBadge, SafetySheet } from '../src/features/journal/SnapSafety';
import { Chip, ChipScroll, EmptyState, LoadingState, Note, Screen } from '../src/ui';

/**
 * My snaps (founder, 1 Jan 2027; was My journal): every daily snap, kept on this phone, as a calendar. A month card
 * (Monday first) shows each snapped day's photo; tap a day to see it large and swipe through the days to watch the
 * plant grow, with Share to feed. A plant filter when there are several. The green "On this phone" badge in the
 * header opens what the page does and how the snaps are kept.
 *
 * Nothing here reaches the server. The calendar draws thumbnails from the app's private folder; a full photo loads
 * only in the viewer. The months and the grid come from tested rules (snapMonths, snapCalendar, snapReel).
 */
export default function SnapsScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const params = useLocalSearchParams<{ growId?: string }>();
  const { ready, index } = useJournal();
  useEffect(() => { void useJournal.getState().load(); }, []);
  const [grow, setGrow] = useState<string | null>(typeof params.growId === 'string' ? params.growId : null);
  const [open, setOpen] = useState<JournalEntry | null>(null);
  const [safety, setSafety] = useState(false);
  const today = istDayKey(new Date());

  const use = useMemo(() => journalUse(index), [index]);
  const grows = useMemo(() => {
    const seen = new Map<string, JournalEntry>();
    for (const e of index.entries) if (!seen.has(e.growId)) seen.set(e.growId, e);
    return [...seen.values()];
  }, [index]);
  const active = grow && grows.some((g) => g.growId === grow) ? grow : null;
  const range = useMemo(() => snapMonths(index.entries, today), [index, today]);
  // Opens on the month of the newest snap (this plant's, when filtered).
  const newest = (active ? index.entries.find((e) => e.growId === active) : index.entries[0])?.day.slice(0, 7) ?? range.last;
  const [picked, setPicked] = useState<string | null>(null);
  const month = clampMonth(picked ?? newest, range);
  const weeks = useMemo(() => snapCalendar(index.entries, month, today, active), [index, month, today, active]);
  const inMonth = useMemo(() => weeks.flat().reduce((n, d) => n + (d ? d.entries.length : 0), 0), [weeks]);
  const reel = useMemo(() => snapReel(index.entries, active), [index, active]);

  const plantName = useCallback((e: JournalEntry) => getPlant(e.plantId).name[locale], [locale]);
  const weekdays = useMemo(() => t('snaps.weekdays').split(',').map((s) => s.trim()).slice(0, 7), [t]);
  const dayLabel = useCallback((d: SnapDay) => {
    const date = shortDay(d.day, locale);
    const first = d.entries[0];
    if (!first) return t('snaps.day.none', { date });
    const one = t('jr.cellA11y', { plant: plantName(first), n: first.growDay, date });
    return d.entries.length > 1 ? t('snaps.day.more', { label: one, n: d.entries.length - 1 }) : one;
  }, [t, locale, plantName]);
  const pickDay = useCallback((e: JournalEntry) => { selectFeedback(lite); setOpen(e); }, [lite]);
  const go = (by: number) => { selectFeedback(lite); setPicked(shiftMonth(month, by)); };
  const filter = (id: string | null) => { selectFeedback(lite); setGrow(id); setPicked(null); };

  const snaps = use.photos === 1 ? t('jr.snapOne') : t('jr.snapMany', { n: use.photos });
  const warn = use.backup === 'near' ? t('jr.backupNear') : use.backup === 'full' ? t('jr.backupFull') : null;

  return (
    <>
      <Stack.Screen
        options={{
          title: t('journal.title'),
          headerRight: () => <SafetyBadge label={t('snaps.safe.badge')} a11y={t('snaps.safe.a11y')} onPress={() => setSafety(true)} />,
        }}
      />
      <Screen withTabBar={false} underHeader>
        {!ready ? <LoadingState rows={4} /> : index.entries.length === 0 ? (
          <EmptyState scene="tray" title={t('jr.emptyTitle')} body={t('jr.emptyBody')} action={{ label: t('jr.snap'), onPress: () => router.push('/camera') }} />
        ) : (
          <View style={styles.page}>
            {grows.length > 1 ? (
              <ChipScroll label={t('jr.plants')}>
                <Chip label={t('jr.allPlants')} selected={!active} onPress={() => filter(null)} />
                {grows.map((g) => <Chip key={g.growId} label={plantName(g)} selected={active === g.growId} onPress={() => filter(g.growId)} />)}
              </ChipScroll>
            ) : null}
            <SnapCalendar
              weeks={weeks}
              title={monthLabel(month, locale)}
              count={inMonth === 1 ? t('jr.snapOne') : t('jr.snapMany', { n: inMonth })}
              weekdays={weekdays}
              canPrev={month > range.first}
              canNext={month < range.last}
              onPrev={() => go(-1)}
              onNext={() => go(1)}
              onPick={pickDay}
              labels={{ prev: t('snaps.prev'), next: t('snaps.next'), day: dayLabel }}
            />
            {warn ? <Note icon="backup-outline">{warn}</Note> : null}
          </View>
        )}
      </Screen>
      <SnapViewer
        reel={reel}
        start={open}
        onClose={() => setOpen(null)}
        onShare={(e) => { setOpen(null); router.push({ pathname: '/post/[growId]', params: { growId: e.growId } }); }}
        titleOf={(e) => t('jr.viewTitle', { plant: plantName(e), n: e.growDay })}
        captionOf={(e) => `${shortDay(e.day, locale)}${e.counted === null ? ` · ${t('jr.waiting')}` : e.counted === false ? ` · ${t('jr.notCounted')}` : ''}`}
        ofLabel={(n, total) => t('snaps.of', { n, total })}
        missing={t('snaps.missing')}
        shareLabel={t('jr.share')}
      />
      <SafetySheet
        visible={safety}
        onClose={() => setSafety(false)}
        title={t('snaps.safe.title')}
        what={t('snaps.safe.what')}
        rows={[
          { icon: 'phone-outline', title: t('snaps.safe.saved'), body: t('snaps.safe.savedBody') },
          { icon: 'share-outline', title: t('snaps.safe.share'), body: t('snaps.safe.shareBody') },
          { icon: 'backup-done-outline', title: t('snaps.safe.backup'), body: t('snaps.safe.backupBody') },
          { icon: 'info-outline', title: t('snaps.safe.remove'), body: t('snaps.safe.removeBody') },
        ]}
        use={t('snaps.use', { snaps, size: sizeText(t, use.bytes) })}
        warn={warn}
        close={t('common.close')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
});
