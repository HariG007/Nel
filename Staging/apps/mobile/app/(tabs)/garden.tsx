import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { getPlant, istDayKey, istMinuteOfDay, space, type Grow, type GrowStatus } from '@nel/shared';
import { useGarden, useMe, failureOf } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { photos, plantPhoto } from '../../src/lib/photos';
import {
  Avatar, Card, EmptyState, ErrorState, GlassPill, LoadingState, MetaChip, Panel, PhotoHero, Pill, PlantRow, Row, Screen,
  Section, Segmented, StatTile, StreakBars, TaskCard, Txt, type PillTone,
} from '../../src/ui';

const STATUS: Record<GrowStatus, { label: string; tone: PillTone }> = {
  snap_today: { label: 'Snap today', tone: 'today' },
  done_today: { label: 'Done today', tone: 'accent' },
  at_risk: { label: 'Streak at risk', tone: 'warning' },
  ready_to_harvest: { label: 'Ready to harvest', tone: 'accent' },
  paused: { label: 'Paused', tone: 'neutral' },
  harvested: { label: 'Harvested', tone: 'dark' },
  failed: { label: 'Learning log', tone: 'danger' },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function greeting(now: Date): string {
  const m = istMinuteOfDay(now);
  if (m < 12 * 60) return 'Good morning';
  if (m < 17 * 60) return 'Good afternoon';
  return 'Good evening';
}

function dateLabel(now: Date): string {
  const [, mm, dd] = istDayKey(now).split('-');
  return `${Number(dd)} ${MONTHS[Number(mm) - 1] ?? ''}`;
}

const soon = (what: string) => () => useToast.getState().show(`${what} arrives in a later phase`);
const needsSnap = (g: Grow) => g.status === 'snap_today' || g.status === 'at_risk';

function tasksFor(garden: Grow[], name: (g: Grow) => string) {
  const out: Array<{ key: string; time: string; title: string; status: 'progress' | 'todo' | 'done'; onPress: () => void }> = [];
  for (const g of garden) {
    if (needsSnap(g)) out.push({ key: `${g.id}-snap`, time: 'By 11:59 PM', title: `Snap your ${name(g)}`, status: 'progress', onPress: () => router.push('/camera') });
    else if (g.status === 'done_today') out.push({ key: `${g.id}-done`, time: 'Today', title: `${name(g)} snap`, status: 'done', onPress: soon('The plant hub') });
  }
  for (const g of garden) out.push({ key: `${g.id}-care`, time: g.nextTask.match(/\d{1,2}(:\d{2})? ?(AM|PM)/i)?.[0] ?? 'Later', title: g.nextTask.replace(/ at \d.*$/, ''), status: 'todo', onPress: soon('Care reminders') });
  return out;
}

export default function GardenScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const garden = useGarden();
  const [range, setRange] = useState<'w' | 'm'>('w');
  const refresh = () => { me.refetch(); garden.refetch(); };
  const now = new Date();
  const plantName = (g: Grow) => getPlant(g.plantId).name[locale];

  return (
    <Screen
      onRefresh={refresh}
      refreshing={garden.isRefetching}
      hero={(top) => (
        <PhotoHero source={photos.hero} topInset={top}>
          <View style={styles.heroTop}>
            {me.data ? <GlassPill icon="location-outline" label={`${me.data.city}, India`} /> : <View />}
            {me.data ? (
              <Pressable onPress={() => router.navigate('/profile')} accessibilityRole="button" accessibilityLabel={t('tab.profile')}>
                <Avatar name={me.data.nickname} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.heroMid}>
            <Txt variant="body" tone="textOnPrimary">Hi, {greeting(now).toLowerCase()}{me.data ? `, ${me.data.nickname}` : ''}</Txt>
            {me.data ? (
            <View style={styles.heroNumberRow}>
              <View style={styles.heroNumber}>
                <Txt variant="hero" tone="textOnPrimary" style={styles.heroValue}>{me.data ? String(me.data.streak.current) : '–'}</Txt>
                <Txt variant="h3" tone="textOnPrimary" style={styles.heroUnit}>day streak</Txt>
              </View>
              <View style={styles.heroSide}>
                <Row gap={6}><Txt variant="small" tone="textOnPrimary">Best {me.data?.streak.longest ?? '–'}</Txt></Row>
                <Txt variant="small" tone="textOnPrimary">{dateLabel(now)}</Txt>
              </View>
            </View>
            ) : (
              <Txt variant="small" tone="textOnPrimary">{dateLabel(now)}</Txt>
            )}
          </View>
          {me.data ? (
            <Row gap={8} wrap>
              <GlassPill icon="snow-outline" label={`${me.data.streak.freezes} Freeze${me.data.streak.freezes === 1 ? '' : 's'}`} />
              <GlassPill icon="sparkles-outline" label={`${me.data.xp} XP`} />
            </Row>
          ) : <View />}
        </PhotoHero>
      )}
    >
      {garden.isPending ? <LoadingState /> : null}
      {garden.isError ? <Card><ErrorState failure={failureOf(garden.error)} onRetry={refresh} /></Card> : null}

      {garden.data && garden.data.length === 0 ? (
        <Card><EmptyState title={t('state.empty.garden.title')} body={t('state.empty.garden.body')} action={{ label: 'Start a plant', onPress: soon('Start a plant') }} /></Card>
      ) : null}

      {garden.data && garden.data.length > 0 ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tasks} style={styles.bleed}>
            {tasksFor(garden.data, plantName).map((task, i) => (
              <TaskCard key={task.key} time={task.time} title={task.title} status={task.status} active={i === 0 && task.status === 'progress'} onPress={task.onPress} />
            ))}
          </ScrollView>

          <Panel>
            <Row>
              <Txt variant="h3" style={styles.flex}>Your plants</Txt>
              <Pressable onPress={soon('Start a plant')} accessibilityRole="button" hitSlop={10}>
                <Txt variant="small" tone="accentText">Start a plant</Txt>
              </Pressable>
            </Row>
            {garden.data.map((g) => {
              const st = STATUS[g.status];
              return (
                <PlantRow
                  key={g.id}
                  source={plantPhoto(g.plantId)}
                  title={plantName(g)}
                  subtitle={t('common.dayOf', { n: g.day, total: g.totalDays })}
                  badge={<Pill label={st.label} tone={st.tone} />}
                  meta={<>
                    <MetaChip icon="calendar-outline" label={`${Math.max(0, g.totalDays - g.day)} days to harvest`} />
                    <MetaChip icon="flame-outline" label={`Streak ${g.day}`} />
                  </>}
                  onPress={needsSnap(g) ? () => router.push('/camera') : soon('The plant hub')}
                />
              );
            })}
          </Panel>

          <Section title="Streak score" action={<View style={styles.range}><Segmented value={range} onChange={setRange} options={[{ key: 'w', label: 'W' }, { key: 'm', label: 'M' }]} /></View>}>
            <Card>
              <Row>
                <Txt variant="h1">{range === 'w' ? '6' : '24'}</Txt>
                <Txt variant="unit" tone="textMuted">{range === 'w' ? 'of 7 days this week' : 'of 30 days'}</Txt>
              </Row>
              <StreakBars label="Check-in history, sample data" values={range === 'w' ? [2, 3, 4, 5, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 1, 2, 3, 4, 5, 6, 7]} />
              <Row><Txt variant="caption" tone="textMuted" style={styles.flex}>{range === 'w' ? '4 weeks ago' : '30 days ago'}</Txt><Txt variant="caption" tone="textMuted">Today</Txt></Row>
            </Card>
          </Section>

          <Row gap={12}>
            <StatTile label="Freezes" sub="Saves a missed day" value={String(me.data?.streak.freezes ?? 0)} unit="left" />
            <StatTile label="Credits" sub="No cash value" value={String(me.data?.credits ?? 0)} unit="cr" tone="tinted" />
          </Row>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroMid: { gap: 4 },
  heroNumberRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  heroNumber: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  heroValue: { fontSize: 88, lineHeight: 92 },
  heroUnit: { marginBottom: 14 },
  heroSide: { alignItems: 'flex-end', gap: 4, marginBottom: 12 },
  tasks: { gap: space.sm, paddingHorizontal: space.gutter, paddingVertical: space.xs },
  bleed: { marginHorizontal: -space.gutter },
  range: { width: 120 },
  flex: { flex: 1 },
});
