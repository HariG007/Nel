import { memo, useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  color as colors, getPlant, INSIGHT_RANGES, istDayKey, radius, scoreBand, scoreParts, space,
  type AttentionItem, type CareGroup, type InsightRange, type MessageKey, type MyInsights, type MyWeek, type PlantId, type ScorePart,
} from '@nel/shared';
import { failureOf, useMyInsights } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { dateNum, dayLong, shortDay, weekdayLong, weekdayMid } from '../src/lib/dates';
import { plantArt, plantTile } from '../src/lib/photos';
import { shareScreenshot } from '../src/lib/screenshot';
import {
  BarChart, CareRing, Chip, ChipScroll, DeltaChip, EmptyState, ErrorState, Icon, Legend, LegendItem, LoadingState, PanelNote, PlantInsightRow,
  RoundButton, Screen, Segmented, TickGauge, Txt, VizCard, WeekStrip, type IconName, type RingPart, type StripDay,
} from '../src/ui';

type T = ReturnType<typeof useT>;
type Locale = ReturnType<typeof usePrefs.getState>['locale'];

/** The IST day the page was worked out for; a bad timestamp from the server falls back to now. */
const todayOf = (asOf: string) => { const at = Date.parse(asOf); return istDayKey(new Date(Number.isFinite(at) ? at : Date.now())); };

const plantName = (id: PlantId, locale: Locale) => getPlant(id).name[locale].replace(/ microgreens$/i, '');

/**
 * S57 My insights (PRD 22.8.3; founder 31 Dec 2026: variants 7 + 8 with 9's score row). One question per card, top
 * to bottom: how am I doing (the garden score and its three parts), what needs me now, how is this week going (the
 * days, care done so far), how healthy were this week's snaps, and when is each plant ready. Every number is worked
 * out in @nel/shared on IST days; the screen only draws it. The camera button shares a picture of the page.
 * Only the grower's own data, never a location finer than the city.
 */
export default function MyInsightsScreen() {
  const t = useT();
  const [range, setRange] = useState<InsightRange>('30d');
  const q = useMyInsights(range);
  const page = useRef<ComponentRef<typeof View> | null>(null);
  const [shooting, setShooting] = useState(false);

  const shoot = useCallback(async () => {
    if (shooting) return;
    setShooting(true);
    try {
      const out = await shareScreenshot(page.current, t('mi.shotTitle'));
      if (out === 'unsupported') useToast.getState().show(t('mi.shotWeb'));
      else if (out === 'failed') useToast.getState().show(t('mi.shotFail'), 'problem');
    } finally {
      setShooting(false);
    }
  }, [shooting, t]);

  const header = (
    <Stack.Screen
      options={{
        title: t('mi.title'),
        headerRight: () => <RoundButton icon="camera-outline" label={t('mi.shot')} onPress={shoot} disabled={shooting || !q.data} testID="mi-shot" />,
      }}
    />
  );

  if (q.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={5} /></Screen></>;
  if (q.isError && !q.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(q.error)} onRetry={() => q.refetch()} /></Screen></>;
  }
  const d = q.data;

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader onRefresh={() => q.refetch()} refreshing={q.isRefetching && !q.isPlaceholderData}>
        <Segmented
          options={INSIGHT_RANGES.map((k) => ({ key: k, label: t(`mi.range.${k}` as MessageKey) }))}
          value={range}
          onChange={setRange}
        />
        {/* What the screenshot holds: the cards on the page colour, so the picture never has a see-through background. */}
        <View ref={page} collapsable={false} style={[styles.stack, styles.page, q.isPlaceholderData && styles.loadingNext]}>
          <ScoreCard t={t} d={d} />
          <AttentionCard t={t} items={d.attention} />
          <WeekCards t={t} week={d.week} />
          <PlantsCard t={t} plants={d.plants} today={todayOf(d.asOf)} />
          <View style={styles.footLine}>
            <Icon name="shield-checkmark" size={14} tone="textFaint" />
            <Txt variant="caption" tone="textFaint">{t('mi.private')}</Txt>
          </View>
        </View>
      </Screen>
    </>
  );
}

// ── How am I doing ────────────────────────────────────────────────────────────────────────────────────────

const PART_COLOR: Record<ScorePart, string> = { consistency: colors.accent, health: colors.chartDeep, morning: colors.today };

const ScoreCard = memo(function ScoreCard({ t, d }: { t: T; d: MyInsights }) {
  const s = d.score;
  const parts = useMemo(() => scoreParts(s), [s]);
  const segments = useMemo(() => parts.map((p) => ({ points: p.points, color: PART_COLOR[p.key] })), [parts]);
  const diff = s.prev === null ? null : s.value - s.prev;
  const vs = diff === null ? t('mi.vsNone') : t(`mi.vs.${d.range}` as MessageKey);
  const unit = ` ${(Math.abs(diff ?? 0) === 1 ? t('mi.pt', { n: '' }) : t('mi.pts', { n: '' })).trim()}`;
  const list = parts.map((p) => `${t(`mi.part.${p.key}` as MessageKey)} ${p.points}`).join(' + ');
  return (
    <VizCard icon="insights" title={t('mi.score')} meta={t(`mi.range.${d.range}` as MessageKey)} testID="mi-score">
      <View style={styles.scoreRow}>
        <View style={styles.flex}>
          <View style={styles.scoreNum}>
            <Txt variant="price" style={styles.num}>{String(s.value)}</Txt>
            <Txt variant="smallStrong" tone="accentText">{t(`mi.band.${scoreBand(s.value)}` as MessageKey)}</Txt>
          </View>
          <DeltaChip pct={diff} vs={vs} unit={unit} />
        </View>
        <TickGauge compact value={s.value} segments={segments} label={t('mi.scoreA11y', { n: s.value })} sub={t('mi.scoreParts', { score: s.value, list })} />
      </View>
      <Legend>
        {parts.map((p) => <LegendItem key={p.key} color={PART_COLOR[p.key]} label={t(`mi.part.${p.key}` as MessageKey)} value={String(p.value)} />)}
      </Legend>
    </VizCard>
  );
});

// ── What needs me now ─────────────────────────────────────────────────────────────────────────────────────

const ATT_ICON: Record<AttentionItem['kind'], { icon: IconName; tone: 'danger' | 'warningText' | 'accentText' }> = {
  at_risk: { icon: 'flame-outline', tone: 'danger' },
  harvest_ready: { icon: 'content-cut', tone: 'accentText' },
  low_health: { icon: 'sunny-outline', tone: 'warningText' },
  needs_help: { icon: 'medkit-outline', tone: 'warningText' },
  missed: { icon: 'water-outline', tone: 'warningText' },
};

function goTo(a: AttentionItem) {
  // Every item names one of your grows; without one there is nothing to open, so the Garden shows them all.
  if (!a.growId) return router.navigate('/garden');
  if (a.kind === 'at_risk' || a.kind === 'low_health') return router.push({ pathname: '/camera', params: { growId: a.growId } });
  return router.push({ pathname: '/plant/[id]', params: { id: a.growId } });
}

const AttentionCard = memo(function AttentionCard({ t, items }: { t: T; items: readonly AttentionItem[] }) {
  const locale = usePrefs((s) => s.locale);
  return (
    <VizCard icon="alert-circle-outline" title={t('mi.attention')} testID="mi-attention">
      {items.length ? (
        <View style={styles.attList}>
          {items.map((a, i) => {
            const plant = plantName(a.plantId, locale);
            const title = a.kind === 'missed'
              ? (a.n === 1 ? t('mi.att.missedOne', { plant }) : t('mi.att.missed', { plant, n: a.n }))
              : t(`mi.att.${a.kind}` as MessageKey, { plant });
            const sub = t(`mi.att.${a.kind}Sub` as MessageKey);
            const look = ATT_ICON[a.kind] ?? ATT_ICON.needs_help;
            return (
              <Pressable
                key={`${a.kind}-${a.plantId}-${a.growId ?? i}`}
                onPress={() => goTo(a)}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${sub}`}
                style={({ pressed }) => [styles.att, i > 0 && styles.attRule, pressed && styles.pressed]}
              >
                <View style={[styles.attIcon, look.tone === 'danger' ? styles.attDanger : look.tone === 'accentText' ? styles.attGood : styles.attWarn]}>
                  <Icon name={look.icon} size={16} tone={look.tone} />
                </View>
                <View style={styles.flex}>
                  <Txt variant="smallStrong" numberOfLines={2}>{title}</Txt>
                  <Txt variant="caption" tone="textMuted" numberOfLines={2}>{sub}</Txt>
                </View>
                <Icon name="chevron-forward" size={16} tone="textFaint" />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <PanelNote icon="checkmark-circle" text={t('mi.allClear')} />
      )}
    </VizCard>
  );
});

// ── This week ─────────────────────────────────────────────────────────────────────────────────────────────

const GROUP_COLOR: Record<CareGroup, string> = { snap: colors.accent, water: colors.chartDeep, light: colors.today, harvest: colors.tileSand };
const STATUS_TONE = { on_track: 'accentText', slipping: 'warningText', behind: 'danger', starting: 'textMuted' } as const;

/** The week strip and care ring, then snap health by day; picking a day in either moves the other. */
const WeekCards = memo(function WeekCards({ t, week }: { t: T; week: MyWeek | null }) {
  const locale = usePrefs((s) => s.locale);
  const weekKey = week?.days[0]?.day ?? '';
  const todayIndex = week ? Math.max(0, week.days.findIndex((x) => x.isToday)) : 0;
  // A pick belongs to its week: a new week (or new data) starts on today, or the best day when today has no snap yet.
  const [pick, setPick] = useState<{ week: string; i: number } | null>(null);
  const fallback = week && week.days[todayIndex]?.health === null && week.best !== null ? week.best : todayIndex;
  const sel = pick && pick.week === weekKey && week && week.days[pick.i] && week.days[pick.i]!.mark !== 'future' ? pick.i : fallback;
  const onSelect = useCallback((i: number) => setPick({ week: weekKey, i }), [weekKey]);

  const strip = useMemo<StripDay[]>(() => (week?.days ?? []).map((x) => {
    const bits = [dayLong(x.day, locale)];
    if (x.isToday) bits.push(t('mi.day.today'));
    if (x.mark === 'counted') bits.push(t('mi.day.snapped'));
    else if (x.mark === 'missed') bits.push(t('mi.day.missed'));
    else if (x.mark === 'paused') bits.push(t('mi.day.paused'));
    else if (x.mark === 'frozen') bits.push(t('mi.day.frozen'));
    else if (x.mark === 'future') bits.push(t('mi.day.future'));
    return { weekday: weekdayMid(x.day, locale), date: dateNum(x.day), isToday: x.isToday, future: x.mark === 'future', snapped: x.mark === 'counted', label: bits.join(', ') };
  }), [week, locale, t]);

  const parts = useMemo<RingPart[]>(() => (week?.groups ?? []).map((g) => ({
    key: g.key, label: t(`mi.care.${g.key}` as MessageKey), done: g.done, due: g.due, color: GROUP_COLOR[g.key],
  })), [week, t]);

  if (!week) {
    return <VizCard icon="calendar-outline" title={t('mi.week')}><PanelNote icon="seedling-outline" text={t('mi.weekNone')} /></VizCard>;
  }
  const names = week.days.map((x) => weekdayMid(x.day, locale));
  const values = week.days.map((x) => (x.mark === 'future' ? null : x.health));
  const tip = (i: number) => (values[i] === null || values[i] === undefined ? t('mi.dayNone', { day: names[i] ?? '' }) : t('mi.dayTip', { day: names[i] ?? '', n: values[i]! }));
  const list = parts.map((p) => `${p.label} ${p.done}/${p.due}`).join(', ');
  return (
    <>
      <VizCard icon="calendar-outline" title={t('mi.week')} testID="mi-week">
        <WeekStrip days={strip} selected={sel} onSelect={onSelect} testID="mi-day" />
        {week.due > 0 ? (
          <>
            <View style={[styles.tag, styles[`tag_${week.status}`]]}>
              <Txt variant="caption" tone={STATUS_TONE[week.status]}>{t(`mi.status.${week.status}` as MessageKey)}</Txt>
            </View>
            <CareRing parts={parts} center={`${week.done}/${week.due}`} sub={t('mi.careDone')} label={t('mi.ringA11y', { done: week.done, due: week.due, list })} />
          </>
        ) : <PanelNote icon="seedling-outline" text={t('mi.weekNone')} />}
      </VizCard>
      <VizCard icon="sunny-outline" title={t('mi.healthByDay')} meta={week.avg !== null ? t('mi.avg', { n: week.avg }) : undefined} testID="mi-health-week">
        <BarChart
          values={values}
          labels={week.days.map((x) => weekdayMid(x.day, locale).slice(0, locale === 'en' ? 1 : 3))}
          tip={tip}
          selected={sel}
          onSelect={onSelect}
          label={t('mi.healthWeekA11y', { list: week.days.map((_, i) => tip(i)).join(', ') })}
        />
        <Txt variant="caption" tone="textMuted">
          {week.best !== null ? t('mi.bestDay', { day: weekdayLong(week.days[week.best]!.day, locale) }) : t('mi.bestNone')}
        </Txt>
      </VizCard>
    </>
  );
});

// ── My plants ─────────────────────────────────────────────────────────────────────────────────────────────

type PlantRow = MyInsights['plants'][number];

function whenText(t: T, p: PlantRow, locale: Locale, today: string): { text: string; tone: 'accentText' | 'danger' | 'textMuted' } {
  if (p.status === 'at_risk') return { text: t('mi.atRisk'), tone: 'danger' };
  if (p.status === 'ready') return { text: t('mi.readyNow'), tone: 'accentText' };
  if (!p.ready) return { text: '', tone: 'textMuted' };
  const { from, to } = p.ready;
  // Past the guide's window both ends are today: by the guide it is ready now.
  if (to <= today) return { text: t('mi.readyNow'), tone: 'accentText' };
  if (from === to) return { text: t('mi.readyOn', { date: shortDay(from, locale) }), tone: 'accentText' };
  return { text: t('mi.readyBetween', { from: shortDay(from, locale), to: shortDay(to, locale) }), tone: 'accentText' };
}

const PlantsCard = memo(function PlantsCard({ t, plants, today }: { t: T; plants: readonly PlantRow[]; today: string }) {
  const locale = usePrefs((s) => s.locale);
  const [only, setOnly] = useState<string | null>(null);
  const keyOf = (p: PlantRow, i: number) => p.growId ?? `${p.plantId}-${i}`;
  // A picked plant that is no longer there (harvested) falls back to all.
  const shown = only && plants.some((p, i) => keyOf(p, i) === only) ? plants.filter((p, i) => keyOf(p, i) === only) : plants;
  if (!plants.length) {
    return <EmptyState compact icon="seedling" title={t('mi.plantsNone')} body={t('mi.plantsEmpty')} action={{ label: t('mi.startPlant'), onPress: () => router.push('/grow-next') }} />;
  }
  return (
    <View style={styles.stack} testID="mi-plants">
      <Txt variant="h3" style={styles.sectionHead}>{t('mi.myPlants')}</Txt>
      {plants.length > 1 ? (
        <ChipScroll label={t('mi.plantsLabel')}>
          <Chip label={t('mi.allPlants')} selected={!only || shown === plants} onPress={() => setOnly(null)} testID="mi-plant-all" />
          {plants.map((p, i) => (
            <Chip key={keyOf(p, i)} label={plantName(p.plantId, locale)} selected={only === keyOf(p, i)} onPress={() => setOnly(keyOf(p, i))} testID={`mi-plant-${p.plantId}`} />
          ))}
        </ChipScroll>
      ) : null}
      <VizCard title={plants.length > 1 && shown !== plants ? plantName(shown[0]!.plantId, locale) : t('mi.plants')}>
        {shown.map((p, i) => {
          const name = plantName(p.plantId, locale);
          const when = whenText(t, p, locale, today);
          const day = Math.max(0, Math.min(p.day, p.total));
          const meta = p.health === null ? t('mi.plantMetaNone', { day, total: p.total }) : t('mi.plantMeta', { day, total: p.total, n: p.health });
          return (
            <View key={keyOf(p, i)} style={i > 0 ? styles.attRule : undefined}>
              <PlantInsightRow
                art={plantArt(p.plantId, 'thumb')}
                tile={plantTile(p.plantId)}
                name={name}
                when={when.text}
                whenTone={when.tone}
                day={day}
                total={p.total}
                meta={meta}
                onPress={p.growId ? () => router.push({ pathname: '/plant/[id]', params: { id: p.growId! } }) : undefined}
                label={`${name}. ${when.text}. ${meta}`}
                testID={`mi-plant-row-${p.plantId}`}
              />
            </View>
          );
        })}
      </VizCard>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  stack: { gap: space.sm },
  page: { backgroundColor: colors.bg, paddingBottom: space.sm },
  loadingNext: { opacity: 0.6 },
  pressed: { opacity: 0.7 },
  sectionHead: { paddingHorizontal: 2, paddingTop: space.sm },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  scoreNum: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
  attList: { marginTop: -4 },
  att: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingVertical: 6 },
  attRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  attIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  attDanger: { backgroundColor: colors.dangerSoft },
  attWarn: { backgroundColor: colors.warningSoft },
  attGood: { backgroundColor: colors.accentSoft },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill },
  tag_on_track: { backgroundColor: colors.accentSoft },
  tag_slipping: { backgroundColor: colors.warningSoft },
  tag_behind: { backgroundColor: colors.dangerSoft },
  tag_starting: { backgroundColor: colors.surfaceMuted },
  footLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: space.sm },
});
