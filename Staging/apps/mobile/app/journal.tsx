import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getPlant, journalMonths, journalUse, space, type JournalEntry } from '@nel/shared';
import { useJournal } from '../src/state/journal';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { monthLabel, shortDay } from '../src/lib/dates';
import { photoUri, thumbUri } from '../src/lib/journalFs';
import { plantPhoto } from '../src/lib/photos';
import { selectFeedback } from '../src/lib/haptics';
import { sizeText } from '../src/features/journal/size';
import {
  Button, Card, Chip, ChipScroll, EmptyState, JournalGrid, LoadingState, Note, PlantPhoto, Screen, Section, Sheet, Txt, type JournalCell,
} from '../src/ui';

/**
 * My journal (founder, 29 Dec 2026): every daily snap, kept on this phone. A line on what it takes and how it is
 * backed up, a plant filter, then the snaps by month, newest first. A snap opens large, with Share to feed.
 * Nothing here reaches the server; a photo leaves the phone only when the grower shares it.
 */
export default function JournalScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const params = useLocalSearchParams<{ growId?: string }>();
  const { ready, index } = useJournal();
  const [grow, setGrow] = useState<string | null>(typeof params.growId === 'string' ? params.growId : null);
  const [open, setOpen] = useState<JournalEntry | null>(null);
  useEffect(() => { void useJournal.getState().load(); }, []);

  const use = useMemo(() => journalUse(index), [index]);
  const grows = useMemo(() => {
    const seen = new Map<string, JournalEntry>();
    for (const e of index.entries) if (!seen.has(e.growId)) seen.set(e.growId, e);
    return [...seen.values()];
  }, [index]);
  const active = grow && grows.some((g) => g.growId === grow) ? grow : null;
  const list = useMemo(() => (active ? index.entries.filter((e) => e.growId === active) : index.entries), [index, active]);
  const months = useMemo(() => journalMonths(list), [list]);

  const cell = (e: JournalEntry): JournalCell => {
    const plant = getPlant(e.plantId).name[locale];
    const uri = thumbUri(e.thumb);
    return {
      key: e.id,
      source: uri ? { uri } : null,
      badge: t('jr.day', { n: e.growDay }),
      label: `${t('jr.cellA11y', { plant, n: e.growDay, date: shortDay(e.day, locale) })}${e.counted === null ? `. ${t('jr.waiting')}` : e.counted === false ? `. ${t('jr.notCounted')}` : ''}`,
      muted: e.counted !== true,
      onPress: () => { selectFeedback(lite); setOpen(e); },
      testID: `journal-${e.id}`,
    };
  };

  const full = open ? photoUri(open.file, open.thumb) : null;
  const openPlant = open ? getPlant(open.plantId).name[locale] : '';

  return (
    <>
      <Stack.Screen options={{ title: t('journal.title') }} />
      <Screen withTabBar={false} underHeader>
        {!ready ? <LoadingState rows={4} /> : index.entries.length === 0 ? (
          <EmptyState scene="tray" title={t('jr.emptyTitle')} body={t('jr.emptyBody')} action={{ label: t('jr.snap'), onPress: () => router.push('/camera') }} />
        ) : (
          <>
            <Card>
              <View style={styles.summary} testID="journal-summary">
                <Txt variant="bodyStrong">{t('jr.summary', { snaps: use.photos === 1 ? t('jr.snapOne') : t('jr.snapMany', { n: use.photos }), plants: use.plants === 1 ? t('jr.plantOne') : t('jr.plantMany', { n: use.plants }), size: sizeText(t, use.bytes) })}</Txt>
                <Txt variant="small" tone="textMuted">{t('jr.lead')}</Txt>
              </View>
            </Card>
            <Note icon={use.backup === 'ok' ? 'backup-done-outline' : 'backup-outline'}>
              {use.backup === 'ok' ? t('jr.backupOk') : use.backup === 'near' ? t('jr.backupNear') : t('jr.backupFull')}
            </Note>
            {grows.length > 1 ? (
              <ChipScroll label={t('jr.plants')}>
                <Chip label={t('jr.allPlants')} selected={!active} onPress={() => { selectFeedback(lite); setGrow(null); }} />
                {grows.map((g) => (
                  <Chip key={g.growId} label={getPlant(g.plantId).name[locale]} selected={active === g.growId} onPress={() => { selectFeedback(lite); setGrow(g.growId); }} />
                ))}
              </ChipScroll>
            ) : null}
            {months.map((m) => (
              <Section key={m.month} title={monthLabel(m.month, locale)}>
                <JournalGrid cells={m.entries.map(cell)} />
              </Section>
            ))}
          </>
        )}
      </Screen>
      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open ? t('jr.viewTitle', { plant: openPlant, n: open.growDay }) : ''}>
        {open ? (
          <View style={styles.view} testID="journal-view">
            <PlantPhoto source={full ? { uri: full } : plantPhoto(open.plantId)} height={340} label={t('jr.cellA11y', { plant: openPlant, n: open.growDay, date: shortDay(open.day, locale) })} />
            <Txt variant="small" tone="textMuted">{shortDay(open.day, locale)}{open.counted === null ? ` · ${t('jr.waiting')}` : open.counted === false ? ` · ${t('jr.notCounted')}` : ''}</Txt>
            {!full ? <Note icon="info-outline">{t('jr.missing')}</Note> : null}
            <Button
              label={t('jr.share')}
              icon="share-up-outline"
              full
              onPress={() => { const id = open.growId; setOpen(null); router.push({ pathname: '/post/[growId]', params: { growId: id } }); }}
            />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  summary: { gap: space.xs },
  view: { gap: space.sm },
});
