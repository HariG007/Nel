import { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  color as colors, feedingCard, getPlant, istDayKey, radius, space,
  type CareTask, type DayEntry, type FertiliserChoice, type GrowDetail, type InsightTopic, type MessageKey,
} from '@nel/shared';
import { failureOf, useGrow, useMarkCare, useMarkFed, useMarkPotted, usePlantInsights, useSetFertiliser } from '../../src/services';
import { INSIGHT_ICON, INSIGHT_TITLE, insightLines } from '../../src/features/insights/lines';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { shortDay } from '../../src/lib/dates';
import {
  Banner, Button, ChoiceRow, DayStrip, DetailRows, EmptyState, ErrorState, FlowSection, Icon, InsightCard, InsightGrid, InsightSkeleton,
  LoadingState, NavRows, Note, Pill, Row, Screen, Txt,
  type DayDot, type IconName,
} from '../../src/ui';

const soon = (what: string) => () => useToast.getState().show(`${what} arrives in a later phase`);

const DOT: Record<DayEntry['outcome'], DayDot> = {
  pass: 'pass', soft_pass: 'soft', review: 'review', rejected: 'missed', queued: 'review', missed: 'missed', frozen: 'frozen',
  paused: 'paused', upcoming: 'upcoming', today: 'today', not_tracked: 'not_tracked',
};

const CARE_ICON: Record<CareTask, IconName> = {
  mist: 'water-outline', cover: 'lock-closed-outline', uncover: 'lock-open-outline', light: 'sunny-outline', rinse: 'water',
  water_change: 'refresh', water: 'water-outline', pinch: 'content-cut', harvest_check: 'scissors-outline',
};

/**
 * S21: one plant (PRD 4.4, 11). Today's snap and care, the day-by-day timeline, the Feeding card and the
 * plant's actions. Care ticks and feeding never touch the streak.
 */
export default function PlantHub() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const grow = useGrow(id ?? '');
  const locale = usePrefs((s) => s.locale);
  const name = grow.data ? getPlant(grow.data.plantId).name[locale] : '';

  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <Screen withTabBar={false} underHeader>
        {grow.isPending ? (
          <LoadingState rows={4} />
        ) : grow.isError ? (
          failureOf(grow.error).kind === 'not_found' ? (
            <EmptyState icon="leaf-outline" title={t('hub.gone.title')} body={t('hub.gone.body')} action={{ label: t('queue.back'), onPress: () => router.replace('/garden') }} />
          ) : (
            <ErrorState failure={failureOf(grow.error)} onRetry={() => grow.refetch()} />
          )
        ) : (
          <Hub g={grow.data} />
        )}
      </Screen>
    </>
  );
}

function Hub({ g }: { g: GrowDetail }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const plant = getPlant(g.plantId);
  const name = plant.name[locale];
  const today = istDayKey(new Date());
  const markCare = useMarkCare();
  const [picked, setPicked] = useState<number>(() => (g.days.find((d) => d.outcome === 'today') ?? g.days[Math.min(g.day, g.days.length) - 1] ?? g.days[0])?.day ?? 1);
  const day = g.days.find((d) => d.day === picked);
  const ended = g.status === 'harvested' || g.status === 'failed';
  const due = g.status === 'snap_today' || g.status === 'at_risk';
  const stripDays = useMemo(() => g.days.map((d) => ({ day: d.day, dot: DOT[d.outcome] })), [g.days]);
  const lastPhoto = [...g.days].reverse().find((d) => d.photoUrl)?.photoUrl ?? g.photoUrl;

  const statusPill =
    g.status === 'at_risk' ? { label: t('garden.badge.atRisk'), tone: 'warning' as const, icon: 'flame' as const }
    : g.status === 'done_today' ? { label: t('home.doneToday'), tone: 'accent' as const, icon: 'checkmark' as const }
    : g.status === 'paused' ? { label: t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? today, locale) }), tone: 'neutral' as const, icon: 'airplane' as const }
    : g.status === 'harvested' ? { label: t('hub.harvested'), tone: 'accent' as const, icon: 'scissors-outline' as const }
    : g.status === 'failed' ? { label: t('hub.failed'), tone: 'neutral' as const, icon: 'book-outline' as const }
    : g.optionalToday ? { label: t('garden.badge.optional'), tone: 'neutral' as const, icon: undefined }
    : { label: t('home.snapToday'), tone: 'accent' as const, icon: 'camera' as const };

  const toggle = (task: CareTask, done: boolean) => {
    markCare.mutate({ growId: g.id, task, done }, { onError: (e) => toast(failureOf(e).message) });
  };

  return (
    <View style={styles.page}>
      <View style={styles.photo} accessible accessibilityLabel={`${name}. ${t('home.dayOf', { n: g.day, total: g.totalDays })}`}>
        {!lite ? (
          <Image source={lastPhoto ? { uri: lastPhoto } : plantPhoto(g.plantId)} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center]}><Icon name="seedling" size={40} tone="accentText" /></View>
        )}
        <View style={styles.photoFoot}>
          <Txt variant="smallStrong" tone="onCamera">{t('home.dayOf', { n: g.day, total: g.totalDays })} · {t(`stage.${g.stage}` as MessageKey)}</Txt>
        </View>
      </View>

      <Row wrap gap={space.xs}>
        <Pill label={statusPill.label} tone={statusPill.tone} icon={statusPill.icon} />
        {g.harvestReady && !ended ? <Pill label={t('garden.line.ready')} tone="today" icon="scissors-outline" /> : null}
        {g.watchers > 0 ? <Pill label={t('hub.watchers', { n: g.watchers })} icon="eye-outline" /> : null}
      </Row>

      {g.needsHelp && due ? (
        <Banner
          icon="medkit-outline"
          title={t('garden.badge.help')}
          body={t('garden.line.help', { n: g.missedDays, days: 7 })}
          onPress={() => router.push({ pathname: '/doctor/[id]', params: { id: g.id } })}
          actionLabel={t('hub.doctor')}
        />
      ) : null}
      {g.status === 'paused' ? <Note icon="airplane">{t('garden.line.paused')}</Note> : null}
      {due ? (
        <Button label={t('garden.snapNow')} icon="camera" size="lg" full onPress={() => router.push({ pathname: '/camera', params: { growId: g.id } })} />
      ) : null}

      {!ended ? (
        <FlowSection title={t('hub.care.title')}>
          <View style={styles.care}>
            {g.careToday.map((c) => (
              <ChoiceRow
                key={c.task}
                role="checkbox"
                label={t(`care.${c.task}` as MessageKey)}
                sub={c.times > 1 ? t('hub.care.times', { n: c.times }) : undefined}
                selected={c.done}
                left={<Icon name={CARE_ICON[c.task]} size={20} tone="accentText" />}
                onPress={() => toggle(c.task, !c.done)}
              />
            ))}
          </View>
          <Txt variant="small" tone="textMuted">{t('hub.care.note')}</Txt>
        </FlowSection>
      ) : null}

      <InsightStrip g={g} name={name} />

      <FlowSection title={t('hub.days.title')}>
        <DayStrip
          days={stripDays}
          selected={picked}
          onSelect={setPicked}
          labelFor={(d, dot) => `${t('common.day', { n: d })}: ${t(`hub.dot.${dot}` as MessageKey)}`}
        />
        {day ? <DayDetail d={day} name={name} /> : null}
      </FlowSection>

      {!ended ? <Feeding g={g} /> : null}

      <FlowSection title={t('hub.more')}>
        <NavRows
          items={[
            { icon: 'medkit-outline', label: t('hub.doctor'), sub: t('hub.doctor.sub'), onPress: () => router.push({ pathname: '/doctor/[id]', params: { id: g.id } }) },
            {
              icon: 'scissors-outline', label: t('hub.harvest'),
              sub: g.harvestReady ? t('hub.harvest.open') : t('hub.harvest.opens', { n: plant.cycle.min }),
              onPress: soon('Harvest'), disabled: !g.harvestReady || ended,
            },
            { icon: 'location-outline', label: t('hub.move'), sub: t('hub.move.sub', { n: Math.max(0, 2 - g.movesUsed) }), onPress: soon('Move my plant'), disabled: ended },
            { icon: 'airplane', label: t('hub.pause'), sub: t('hub.pause.sub'), onPress: soon('Pause and freezes'), disabled: ended },
            { icon: 'book-outline', label: t('hub.failed.action'), sub: t('hub.failed.sub'), onPress: soon('Crop failed'), disabled: ended, tone: 'danger' },
          ]}
        />
      </FlowSection>
    </View>
  );
}

/**
 * Plant insights (PRD 4.5, S58): up to four cards under today's care. A topic without data has no card;
 * offline, the last saved values stand in and their sheet says when they were saved.
 */
function InsightStrip({ g, name }: { g: GrowDetail; name: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const ins = usePlantInsights(g.id);
  const open = (topic: InsightTopic) => router.push({ pathname: '/insight/[id]', params: { id: g.id, topic } });
  if (ins.isError) return null;
  return (
    <FlowSection title={t('ins.title')}>
      {ins.isPending || !ins.data ? (
        <InsightSkeleton />
      ) : (
        <InsightGrid>
          {insightLines(ins.data, t, name, locale).map(({ topic, line }) => (
            <InsightCard
              key={topic}
              icon={INSIGHT_ICON[topic]}
              title={t(INSIGHT_TITLE[topic])}
              line={line}
              onPress={() => open(topic)}
              a11yLabel={t('ins.open', { title: t(INSIGHT_TITLE[topic]), line })}
            />
          ))}
        </InsightGrid>
      )}
      {ins.savedAt ? <Txt variant="small" tone="warningText">{t('ins.saved', { date: shortDay(istDayKey(new Date(ins.savedAt)), locale) })}</Txt> : null}
    </FlowSection>
  );
}

/** The picked day: its snap, the plant's voice that day, and the stage the grower tapped. */
function DayDetail({ d, name }: { d: DayEntry; name: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.dayCard} accessible accessibilityLabel={`${t('common.day', { n: d.day })}, ${shortDay(d.date, locale)}. ${t(`hub.dot.${DOT[d.outcome]}` as MessageKey)}. ${d.caption ?? ''}`}>
      {d.photoUrl && !lite ? <Image source={{ uri: d.photoUrl }} style={styles.dayPhoto} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      <View style={styles.flex}>
        <Txt variant="bodyStrong">{`${t('common.day', { n: d.day })} · ${shortDay(d.date, locale)}`}</Txt>
        <Txt variant="small" tone="textMuted">{t(`hub.dot.${DOT[d.outcome]}` as MessageKey)}{d.stage ? ` · ${t(`stage.${d.stage}` as MessageKey)}` : ''}</Txt>
        {d.caption ? <Txt variant="small">{`“${d.caption}” ${name}`}</Txt> : null}
      </View>
    </View>
  );
}

/** Feeding (PRD 4.4): not needed, in water, set by the expert, choose, or the plan for the choice. */
function Feeding({ g }: { g: GrowDetail }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const plant = getPlant(g.plantId);
  const state = feedingCard(g.plantId, g.feeding.choice, g.feeding.potted);
  const [switching, setSwitching] = useState(false);
  const setFert = useSetFertiliser();
  const fed = useMarkFed();
  const potted = useMarkPotted();
  const onErr = (e: unknown) => toast(failureOf(e).message);

  const choose = (c: FertiliserChoice) => setFert.mutate({ growId: g.id, choice: c }, {
    onSuccess: () => { setSwitching(false); toast(t('hub.feed.saved')); },
    onError: onErr,
  });

  if (state === 'not_needed') {
    return (
      <FlowSection title={t('hub.feed.title')}>
        <Note icon="leaf-outline">{`${t('fert.none')}. ${t(plant.id === 'moong' ? 'fert.why.sprouts' : 'fert.why.microgreens')}`}</Note>
      </FlowSection>
    );
  }
  if (state === 'expert') {
    return <FlowSection title={t('hub.feed.title')}><Note icon="shield-checkmark">{t('fert.why.expert')}</Note></FlowSection>;
  }
  if (state === 'in_water') {
    return (
      <FlowSection title={t('hub.feed.title')}>
        <Note icon="water-outline">{t('fert.why.regrow')}</Note>
        <Button label={t('hub.feed.potted')} variant="secondary" icon="plant-outline" loading={potted.isPending} onPress={() => potted.mutate({ growId: g.id }, { onError: onErr })} />
      </FlowSection>
    );
  }
  if (state === 'choose' || switching) {
    return (
      <FlowSection title={t('fert.title')}>
        <View style={styles.care}>
          {(['natural', 'artificial', 'later'] as const).map((c) => (
            <ChoiceRow key={c} label={t(`fert.${c}` as MessageKey)} sub={t(`fert.${c}Body` as MessageKey)} selected={g.feeding.choice === c} onPress={() => choose(c)} />
          ))}
        </View>
        <Txt variant="small" tone="textMuted">{t('hub.feed.neverStreak')}</Txt>
        {switching ? <Button label={t('common.cancel')} variant="ghost" onPress={() => setSwitching(false)} /> : null}
      </FlowSection>
    );
  }
  const natural = g.feeding.choice === 'natural';
  return (
    <FlowSection title={t('hub.feed.plan', { option: t(natural ? 'fert.natural' : 'fert.artificial') })} action={<Pill label={t('hub.feed.draft')} tone="warning" />}>
      <DetailRows
        items={[
          { icon: 'compost', label: t('hub.feed.what'), text: t(natural ? 'hub.feed.what.natural' : 'hub.feed.what.artificial') },
          { icon: 'calendar-outline', label: t('hub.feed.when'), text: t('hub.feed.when.body', { plant: plant.name[locale] }) },
          { icon: 'alert-circle-outline', label: t('hub.feed.signs'), text: t('hub.feed.signs.body') },
          { icon: 'shield-checkmark', label: t('hub.feed.safety'), text: t(natural ? 'hub.feed.safety.natural' : 'hub.feed.safety.artificial') },
          { icon: 'checkmark-circle', label: t('hub.feed.last'), text: g.feeding.lastFedOn ? shortDay(g.feeding.lastFedOn, locale) : t('hub.feed.never') },
        ]}
      />
      <Row gap={space.xs}>
        <Button label={t('hub.feed.markFed')} icon="checkmark" loading={fed.isPending} onPress={() => fed.mutate({ growId: g.id }, { onSuccess: () => toast(t('hub.feed.fedToast')), onError: onErr })} />
        <Button label={t('hub.feed.switch')} variant="secondary" onPress={() => setSwitching(true)} />
      </Row>
      <Button label={t('ins.feed.link')} icon="compost" variant="ghost" onPress={() => router.push({ pathname: '/insight/[id]', params: { id: g.id, topic: 'feeding' } })} />
      <Txt variant="small" tone="textMuted">{t('hub.feed.neverStreak')}</Txt>
    </FlowSection>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg },
  flex: { flex: 1, gap: 2 },
  center: { alignItems: 'center', justifyContent: 'center' },
  photo: { aspectRatio: 16 / 10, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.accentSoft },
  photoFoot: { position: 'absolute', left: space.sm, bottom: space.sm, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 },
  care: { gap: space.xs },
  dayCard: { flexDirection: 'row', gap: space.sm, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, padding: space.sm },
  dayPhoto: { width: 64, height: 64, borderRadius: radius.sm },
});
