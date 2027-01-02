import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  matchLabels, normalizeSearch, PLANTS, SEARCH_MIN_CHARS, searchPlants, space, symptomsFor, typicalDays,
  type CatalogEntry, type GrowerHit, type MessageKey, type Plant, type Symptom,
} from '@nel/shared';
import { failureOf, useCatalog, useGarden, useSearchGrowers, useSetFollow } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useRecentSearches } from '../src/state/search';
import { useT } from '../src/lib/i18n';
import { placeLabel } from '../src/lib/place';
import { plantPhoto } from '../src/lib/photos';
import { PLANT_CATEGORY } from '../src/lib/plantCategory';
import { LockedPlantSheet } from '../src/features/unlock/LockedPlantSheet';
import { Chip, EmptyState, GrowerSuggestion, ListRow, LoadingState, Note, Screen, SearchField, Section, Txt } from '../src/ui';
import { openStepFromError, useStepGate } from '../src/features/steps/StepGate';

const DEBOUNCE_MS = 250;
/** Every symptom the Plant Doctor knows, for the Problems section. */
const ALL_SYMPTOMS: Symptom[] = ['fuzz', 'yellow', 'leggy', 'wilting', 'not_sprouting', 'smell', 'slimy', 'bugs', 'holes', 'lines', 'stem', 'brown_tips', 'flowering', 'hulls'];

/**
 * Search (Part 34): one field for plants (in English, Tamil, Kannada or typed in English letters), problems (the
 * Plant Doctor's symptoms, for your own plants) and growers (by nickname only; city and distance band, never
 * finer). Plants and problems are searched on the phone, so they work offline; growers need a connection.
 * Recent searches stay on this phone.
 */
export default function SearchScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const { q: initial } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(initial ?? '');
  const [q, setQ] = useState(initial ?? '');
  const [sheet, setSheet] = useState<CatalogEntry | null>(null);
  const recent = useRecentSearches((s) => s.recent);
  const remember = useRecentSearches((s) => s.remember);
  const clearRecent = useRecentSearches((s) => s.clear);
  const catalog = useCatalog();
  const garden = useGarden();
  const growers = useSearchGrowers(q);
  const follow = useSetFollow();

  // Type freely; the search runs once the typing pauses.
  useEffect(() => {
    const id = setTimeout(() => setQ(query), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [query]);

  const n = normalizeSearch(q);
  const active = n.length > 0;
  const grows = garden.data ?? [];
  const entries = catalog.data?.entries ?? [];
  const plants = useMemo(() => (active ? searchPlants(PLANTS, q) : []), [q, active]);
  // Problems only help someone with a plant growing; each opens the Doctor for the first plant that has it.
  const problems = useMemo(() => {
    if (n.length < SEARCH_MIN_CHARS || grows.length === 0) return [];
    const labels = ALL_SYMPTOMS.map((s) => [s, t(`doctor.sym.${s}` as MessageKey)] as const);
    return matchLabels(labels, q)
      .map((s) => ({ symptom: s, grow: grows.find((g) => symptomsFor(g.plantId, g.day).includes(s)) }))
      .filter((x): x is { symptom: Symptom; grow: (typeof grows)[number] } => !!x.grow)
      .slice(0, 4);
  }, [q, n, grows, t]);
  const people: GrowerHit[] = n.length >= SEARCH_MIN_CHARS ? growers.data ?? [] : [];
  const growersFailed = n.length >= SEARCH_MIN_CHARS && growers.isError ? failureOf(growers.error) : null;
  const growersLoading = n.length >= SEARCH_MIN_CHARS && growers.isFetching && !growers.data;
  const nothing = active && plants.length === 0 && problems.length === 0 && people.length === 0 && !growersLoading && !growersFailed;

  const keep = () => remember(query);
  const openPlant = (p: Plant) => {
    keep();
    const mine = grows.find((g) => g.plantId === p.id);
    if (mine) { router.push({ pathname: '/plant/[id]', params: { id: mine.id } }); return; }
    const e = entries.find((x) => x.plant.id === p.id);
    if (e?.state === 'locked') { setSheet(e); return; }
    router.push({ pathname: '/start/[plant]', params: { plant: p.id } });
  };
  const plantLine = (p: Plant) => {
    const mine = grows.find((g) => g.plantId === p.id);
    if (mine) return t('search.growing', { day: mine.day, total: mine.totalDays });
    const e = entries.find((x) => x.plant.id === p.id);
    const kind = `${t('home.next.days', { count: typicalDays(p) })} · ${t(PLANT_CATEGORY[p.id])}`;
    return e?.state === 'locked' ? `${t('search.locked')} · ${kind}` : kind;
  };
  const gate = useStepGate();
  const toggleFollow = (g: GrowerHit) => {
    if (g.follow === 'none' && !gate('follow')) return;
    follow.mutate({ id: g.id, on: g.follow === 'none' }, { onError: (e) => { if (!openStepFromError(e)) toast(failureOf(e).message, 'problem'); } });
  };
  const live = sheet ? entries.find((e) => e.plant.id === sheet.plant.id && e.state === 'locked') ?? null : null;

  return (
    <>
      <Stack.Screen options={{ title: t('search.title') }} />
      <Screen withTabBar={false} underHeader>
        <SearchField
          value={query}
          onChangeText={setQuery}
          onSubmit={keep}
          autoFocus={!initial}
          placeholder={t('home.search')}
          clearLabel={t('sn.clear')}
          testID="search-field"
        />

        {!active ? (
          <>
            {recent.length ? (
              <Section
                title={t('search.recent')}
                action={(
                  <Pressable onPress={clearRecent} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('search.clearRecent')}>
                    <Txt variant="smallStrong" tone="accentText">{t('search.clearRecent')}</Txt>
                  </Pressable>
                )}
              >
                <View style={styles.chips}>
                  {recent.map((r) => <Chip key={r} label={r} icon="time-outline" selected={false} onPress={() => setQuery(r)} />)}
                </View>
              </Section>
            ) : null}
            <Section title={t('search.try')}>
              <View style={styles.chips}>
                {PLANTS.filter((p) => p.tier === 0).slice(0, 6).map((p) => (
                  <Chip key={p.id} label={p.name[locale]} selected={false} onPress={() => setQuery(p.name[locale])} />
                ))}
              </View>
              <Txt variant="small" tone="textMuted">{t('search.hint')}</Txt>
            </Section>
          </>
        ) : nothing ? (
          <EmptyState icon="search-outline" title={t('search.none', { q: query.trim() })} body={t('search.noneBody')} />
        ) : (
          <>
            {plants.length ? (
              <Section title={t('search.plants')}>
                <View style={styles.list}>
                  {plants.slice(0, 8).map((p) => (
                    <ListRow key={p.id} source={plantPhoto(p.id)} heading={p.name[locale]} body={plantLine(p)} onPress={() => openPlant(p)} />
                  ))}
                </View>
              </Section>
            ) : null}

            {problems.length ? (
              <Section title={t('search.problems')}>
                <View style={styles.list}>
                  {problems.map(({ symptom, grow }) => (
                    <ListRow
                      key={symptom}
                      source={plantPhoto(grow.plantId)}
                      heading={t(`doctor.sym.${symptom}` as MessageKey)}
                      body={t('search.askDoctor', { plant: PLANTS.find((p) => p.id === grow.plantId)?.name[locale] ?? '' })}
                      onPress={() => { keep(); router.push({ pathname: '/doctor/[id]', params: { id: grow.id, symptom } }); }}
                    />
                  ))}
                </View>
              </Section>
            ) : null}

            {n.length >= SEARCH_MIN_CHARS ? (
              <Section title={t('search.growers')}>
                {growersLoading ? (
                  <LoadingState rows={2} />
                ) : growersFailed ? (
                  <Note icon={growersFailed.kind === 'offline' ? 'cloud-offline-outline' : 'info-outline'}>
                    {growersFailed.kind === 'offline' ? t('search.offline') : growersFailed.message}
                  </Note>
                ) : people.length === 0 ? (
                  <Txt variant="small" tone="textMuted">{t('search.noGrowers')}</Txt>
                ) : (
                  <View style={styles.list}>
                    {people.map((g) => (
                      <GrowerSuggestion
                        key={g.id}
                        name={g.nickname}
                        place={g.city ? placeLabel(t, g.city, g.band) : t('search.noArea')}
                        detail={g.plant ? t('search.growerPlant', { plant: PLANTS.find((p) => p.id === g.plant?.plantId)?.name[locale] ?? '', day: g.plant.day, total: g.plant.totalDays }) : t('search.growerResting')}
                        state={g.follow}
                        labels={{ follow: t('sugg.follow'), following: t('sugg.following'), requested: t('sugg.requested') }}
                        onFollow={() => toggleFollow(g)}
                        onOpen={() => { keep(); router.push({ pathname: '/grower/[id]', params: { id: g.id } }); }}
                      />
                    ))}
                  </View>
                )}
              </Section>
            ) : null}
          </>
        )}
      </Screen>
      <LockedPlantSheet entry={live} credits={catalog.data?.credits ?? 0} onClose={() => setSheet(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  list: { gap: space.xs },
});
