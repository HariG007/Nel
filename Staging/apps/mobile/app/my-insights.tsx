import { useState, type ReactNode } from 'react';
import { cityLabel } from '../src/lib/place';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  BALANCE_TARGET, CHEER_REACTIONS, change, color as colors, getPlant, HEALTH_LOW, INSIGHT_RANGES, istDayKey, percents, radius, space, weekdayOf,
  type AttentionItem, type Feeding, type FeedingCompare, type InsightRange, type MessageKey, type MyInsights, type PlantId,
} from '@nel/shared';
import { failureOf, useMyInsights } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs } from '../src/state/prefs';
import { hourSpan, monthShort, shortDay } from '../src/lib/dates';
import {
  BarChart, Button, DayGrid, DayLegend, DeltaChip, DotColumns, DotLine, DotPlot, DualLine, ErrorState, formatCredits, Icon, KpiCard, KpiGrid,
  Legend, LegendItem, LoadingState, MiniBars, MiniLine, MirrorBars, PaceBar, PanelNote, PanelRule, ProgressRow, Radar, Screen, Segmented,
  SegmentBar, ShareBar, Spark, TickGauge, Txt, VizCard, type IconName,
} from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';

const PART: SmoothSpec = { radius: radius.md, fill: colors.surfaceMuted };
const SAMPLE: SmoothSpec = { radius: radius.md, fill: colors.notePill, stroke: colors.notePillEdge, strokeWidth: StyleSheet.hairlineWidth };

type T = ReturnType<typeof useT>;
type Locale = ReturnType<typeof usePrefs.getState>['locale'];

const plantName = (id: PlantId, locale: Locale) => getPlant(id).name[locale].replace(/ microgreens$/i, '');

/**
 * S57 My insights (PRD 22.8.3): Nel's analytics home, all of it Sprout+. It opens on the garden score and what needs
 * the grower now, then the headline numbers for the chosen range (7, 30 or 90 days), then one card per question:
 * how steady, when, how healthy the snaps, how balanced, how the plants are coming on, how fast harvests finish,
 * feeding and weather patterns, rank, credits, and who is watching. Every chart can be tapped to read a value.
 * Without Sprout+ the page is a clearly marked sample with one way forward. Only the grower's own data, never a
 * location finer than the city.
 */
export default function MyInsightsScreen() {
  const t = useT();
  const [range, setRange] = useState<InsightRange>('30d');
  const q = useMyInsights(range);
  const header = <Stack.Screen options={{ title: t('mi.title') }} />;

  if (q.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={6} /></Screen></>;
  if (q.isError && !q.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(q.error)} onRetry={() => q.refetch()} /></Screen></>;
  }
  const d = q.data;
  const preview = d.mode === 'preview';
  const vs = t(`mi.vs.${d.range}` as MessageKey);

  return (
    <>
      {header}
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={() => q.refetch()}
        refreshing={q.isRefetching && !q.isPlaceholderData}
        footer={preview ? <Button label={t('mi.cta')} icon="sparkles" size="lg" full onPress={() => router.push('/plus')} /> : undefined}
      >
        {preview ? (
          <View style={styles.sample} testID="mi-sample">
            <SmoothFill {...SAMPLE} />
            <View style={styles.sampleTag}>
              <Icon name="lock-closed-outline" size={12} tone="textMuted" />
              <Txt variant="caption" tone="textMuted">{t('mi.sample')}</Txt>
            </View>
            <Txt variant="small" tone="textMuted" style={styles.flex}>{d.lapsed ? t('mi.lapsedBody') : t('mi.sampleBody')}</Txt>
          </View>
        ) : null}

        <Segmented
          options={INSIGHT_RANGES.map((k) => ({ key: k, label: t(`mi.range.${k}` as MessageKey) }))}
          value={range}
          onChange={setRange}
        />

        <View style={[styles.stack, q.isPlaceholderData && styles.loadingNext]}>
          <ScoreCard t={t} d={d} vs={vs} />
          <AttentionCard t={t} d={d} />
          <Kpis t={t} d={d} vs={vs} />
          <StreakCard t={t} d={d} />
          <RhythmCard t={t} d={d} />
          <HealthCard t={t} d={d} />
          <BalanceCard t={t} d={d} />
          <PlantsCard t={t} d={d} />
          <HarvestCard t={t} d={d} />
          <FeedingCard t={t} f={d.feeding} />
          {d.weather ? <WeatherCard t={t} w={d.weather} /> : null}
          <RankCard t={t} d={d} />
          <CreditsCard t={t} d={d} />
          <WatchersCard t={t} d={d} />
        </View>

        <View style={styles.foot}>
          <View style={styles.footLine}>
            <Icon name="shield-checkmark" size={14} tone="textFaint" />
            <Txt variant="caption" tone="textFaint">{t('mi.private')}</Txt>
          </View>
          {preview ? null : <Button label={t('mi.export')} variant="ghost" icon="download-outline" onPress={() => router.push('/privacy')} />}
        </View>
      </Screen>
    </>
  );
}

/** One big number with its unit, and an optional note at the right. */
function ValueRow({ value, unit, side }: { value: string; unit?: string; side?: ReactNode }) {
  return (
    <View style={styles.valueRow}>
      <View style={styles.value}>
        <Txt variant="h1" style={styles.num}>{value}</Txt>
        {unit ? <Txt variant="unit" tone="textMuted">{unit}</Txt> : null}
      </View>
      {side}
    </View>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────────────────────────────────────

const PARTS = [['consistency', colors.accent], ['health', colors.chartDeep], ['morning', colors.today]] as const;

function ScoreCard({ t, d, vs }: { t: T; d: MyInsights; vs: string }) {
  const s = d.score;
  const diff = s.prev === null ? null : s.value - s.prev;
  return (
    <VizCard icon="insights" title={t('mi.score')} meta={t(`mi.range.${d.range}` as MessageKey)} testID="mi-score">
      <TickGauge value={s.value} label={t('mi.scoreA11y', { n: s.value })} sub={t('mi.outOf')}>
        <DeltaChip pct={diff} vs={diff === null ? t('mi.vsNone') : vs} unit={` ${(Math.abs(diff ?? 0) === 1 ? t('mi.pt', { n: '' }) : t('mi.pts', { n: '' })).trim()}`} />
      </TickGauge>
      <View style={styles.parts}>
        {PARTS.map(([k, c]) => (
          <View key={k} style={styles.part} accessible accessibilityLabel={`${t(`mi.part.${k}` as MessageKey)} ${s[k]}`}>
            <SmoothFill {...PART} />
            <View style={styles.partHead}>
              <View style={[styles.partDot, { backgroundColor: c }]} />
              <Txt variant="h3" style={styles.num}>{String(s[k])}</Txt>
            </View>
            <Txt variant="caption" tone="textMuted" numberOfLines={1}>{t(`mi.part.${k}` as MessageKey)}</Txt>
          </View>
        ))}
      </View>
    </VizCard>
  );
}

const ATT_ICON: Record<AttentionItem['kind'], { icon: IconName; tone: 'danger' | 'warningText' | 'accentText' }> = {
  at_risk: { icon: 'flame-outline', tone: 'danger' },
  harvest_ready: { icon: 'content-cut', tone: 'accentText' },
  low_health: { icon: 'sunny-outline', tone: 'warningText' },
  needs_help: { icon: 'medkit-outline', tone: 'warningText' },
  missed: { icon: 'water-outline', tone: 'warningText' },
};

function AttentionCard({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const items = d.attention;
  const go = (a: AttentionItem) => {
    if (d.mode === 'preview' || !a.growId) return router.push('/plus');
    if (a.kind === 'at_risk' || a.kind === 'low_health') return router.push({ pathname: '/camera', params: { growId: a.growId } });
    return router.push({ pathname: '/plant/[id]', params: { id: a.growId } });
  };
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
            const look = ATT_ICON[a.kind];
            return (
              <Pressable
                key={`${a.kind}-${a.plantId}-${i}`}
                onPress={() => go(a)}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${sub}`}
                style={({ pressed }) => [styles.att, i > 0 && styles.attRule, pressed && { opacity: 0.7 }]}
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
}

function Kpis({ t, d, vs }: { t: T; d: MyInsights; vs: string }) {
  const k = d.kpis;
  const chip = (now: number, prev: number | null) => <DeltaChip pct={change(now, prev)} vs={prev === null ? t('mi.vsNone') : vs} />;
  return (
    <KpiGrid>
      <KpiCard icon="camera-outline" label={t('mi.kpi.checkIns')} value={String(k.checkIns.value)} delta={chip(k.checkIns.value, k.checkIns.prev)} testID="mi-kpi-checkins">
        <DotColumns values={k.checkIns.series} rows={Math.min(7, Math.max(1, ...k.checkIns.series))} height={30} label={t('mi.kpi.checkIns')} />
      </KpiCard>
      <KpiCard icon="sparkles-outline" label={t('mi.kpi.health')} value={String(k.health.value)} unit={t('mi.kpi.of100')} delta={chip(k.health.value, k.health.prev)}>
        <MiniLine values={k.health.series} label={t('mi.kpi.health')} />
      </KpiCard>
      <KpiCard icon="heart-outline" label={t('mi.kpi.cheers')} value={k.cheers.value.toLocaleString('en-IN')} delta={chip(k.cheers.value, k.cheers.prev)}>
        <MiniBars values={k.cheers.series} label={t('mi.kpi.cheers')} />
      </KpiCard>
      <KpiCard icon="wallet-outline" label={t('mi.kpi.credits')} value={formatCredits(k.credits.value)} delta={chip(k.credits.value, k.credits.prev)}>
        <MiniLine values={k.credits.series} label={t('mi.kpi.credits')} />
      </KpiCard>
    </KpiGrid>
  );
}

// ── Habits ────────────────────────────────────────────────────────────────────────────────────────────────

function StreakCard({ t, d }: { t: T; d: MyInsights }) {
  const s = d.streak;
  return (
    <VizCard icon="flame-outline" title={t('mi.streak')} meta={t('mi.longest', { n: s.longest })} testID="mi-streak">
      <ValueRow value={String(s.current)} unit={s.current === 1 ? t('mi.dayOne') : t('mi.days')} />
      <DayGrid weeks={s.weeks} todayIndex={weekdayOf(istDayKey(new Date(d.asOf)))} label={t('mi.calA11y', { counted: s.counted, weeks: s.weeks.length })} />
      <DayLegend items={[
        { mark: 'counted', label: t('mi.key.counted') },
        { mark: 'frozen', label: t('mi.key.frozen') },
        { mark: 'paused', label: t('mi.key.paused') },
        { mark: 'missed', label: t('mi.key.missed') },
      ]} />
    </VizCard>
  );
}

function RhythmCard({ t, d }: { t: T; d: MyInsights }) {
  const r = d.rhythm;
  if (!r) return <VizCard icon="calendar-outline" title={t('mi.byDay')}><PanelNote icon="time-outline" text={t('mi.bestPending', { n: 7 })} /></VizCard>;
  const days = t('mi.weekdays').split(' ');
  const avg = Math.round((r.byWeekday.reduce((a, b) => a + b, 0) / 7) * 10) / 10;
  return (
    <VizCard icon="calendar-outline" title={t('mi.byDay')} meta={t('mi.avg', { n: avg })} testID="mi-rhythm">
      <BarChart
        values={r.byWeekday}
        labels={days}
        tip={(i) => t('mi.dayTip', { day: days[i] ?? '', n: r.byWeekday[i] ?? 0 })}
        label={t('mi.weekA11y', { list: r.byWeekday.map((n, i) => `${days[i]} ${n}`).join(', ') })}
      />
      <PanelRule />
      <View style={styles.subHead}>
        <Txt variant="caption" tone="textMuted">{t('mi.byHour')}</Txt>
        {r.best ? <Txt variant="caption" tone="accentText">{t('mi.mostly', { span: hourSpan(r.best.hour) })}</Txt> : <Txt variant="caption" tone="textFaint">{t('mi.bestPending', { n: 7 })}</Txt>}
      </View>
      <DotColumns values={r.byHour} rows={6} height={44} highlight={r.best?.hour ?? null} label={t('mi.byHour')} />
      <View style={styles.axisEnds}>
        {t('mi.hours').split(' ').map((h) => <Txt key={h} variant="caption" tone="textFaint">{h}</Txt>)}
      </View>
    </VizCard>
  );
}

function HealthCard({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const h = d.health;
  if (!h) return <VizCard icon="sunny-outline" title={t('mi.healthTitle')}><PanelNote icon="camera-outline" text={t('mi.bestPending', { n: 1 })} /></VizCard>;
  return (
    <VizCard icon="sunny-outline" title={t('mi.healthTitle')} meta={t('mi.eachDot')} testID="mi-health">
      <DotPlot
        points={h.dots.map((x) => ({ value: x.score }))}
        threshold={HEALTH_LOW}
        thresholdLabel={t('mi.below', { n: HEALTH_LOW })}
        tip={(i) => { const x = h.dots[i]!; return t('mi.healthTip', { date: shortDay(x.day, locale), plant: plantName(x.plantId, locale), n: x.score }); }}
        startLabel={shortDay(h.dots[0]!.day, locale)}
        endLabel={shortDay(h.dots.at(-1)!.day, locale)}
        label={t('mi.healthA11y', { avg: h.avg })}
      />
      <Txt variant="caption" tone="textMuted">{t('mi.healthSum', { avg: h.avg, below: h.below, n: HEALTH_LOW })}</Txt>
    </VizCard>
  );
}

function BalanceCard({ t, d }: { t: T; d: MyInsights }) {
  const axes = d.balance.map((a) => ({ label: t(`mi.bal.${a.key}` as MessageKey), value: a.value }));
  return (
    <VizCard icon="leaf-outline" title={t('mi.balance')} meta={t('mi.vsTarget')} testID="mi-balance">
      <Radar axes={axes} target={BALANCE_TARGET[0]} label={t('mi.balanceA11y', { n: BALANCE_TARGET[0], list: axes.map((a) => `${a.label} ${a.value}`).join(', ') })} />
      <Legend>
        <LegendItem color={colors.accent} label={t('mi.you')} />
        <LegendItem color={colors.text} label={`${t('mi.target')} ${BALANCE_TARGET[0]}`} dashed />
      </Legend>
    </VizCard>
  );
}

// ── Plants ────────────────────────────────────────────────────────────────────────────────────────────────

function PlantsCard({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const ps = d.plants;
  if (!ps.length) return <VizCard icon="plant-outline" title={t('mi.plants')}><PanelNote icon="seedling-outline" text={t('mi.plantsEmpty')} /></VizCard>;
  const done = ps.reduce((n, p) => n + Math.min(p.day, p.total), 0);
  const total = ps.reduce((n, p) => n + p.total, 0);
  return (
    <VizCard icon="plant-outline" title={t('mi.plants')} testID="mi-plants">
      <View>
        {ps.map((p) => {
          const name = plantName(p.plantId, locale);
          const pctNow = Math.round((Math.min(p.day, p.total) / Math.max(1, p.total)) * 100);
          const tag = p.status === 'ready'
            ? <View style={[styles.tag, styles.tagGood]}><Txt variant="caption" tone="accentText">{t('mi.ready')}</Txt></View>
            : p.status === 'at_risk' ? <View style={[styles.tag, styles.tagBad]}><Txt variant="caption" tone="danger">{t('mi.atRisk')}</Txt></View> : undefined;
          return (
            <ProgressRow
              key={`${p.plantId}-${p.growId ?? ''}`}
              name={name}
              tag={tag}
              value={Math.min(p.day, p.total)}
              total={p.total}
              pctText={`${pctNow}%`}
              onPress={p.growId ? () => router.push({ pathname: '/plant/[id]', params: { id: p.growId! } }) : undefined}
              a11y={t('mi.plantA11y', { plant: name, day: p.day, total: p.total, pct: pctNow })}
            />
          );
        })}
      </View>
      <PanelRule />
      <Txt variant="caption" tone="textMuted">{t('mi.plantsSum', { done, total, n: ps.length })}</Txt>
    </VizCard>
  );
}

function HarvestCard({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const h = d.harvests;
  if (!h) return <VizCard icon="content-cut" title={t('mi.harvests')}><PanelNote icon="seedling-outline" text={t('mi.harvestsEmpty')} /></VizCard>;
  const rows = h.rows.slice(0, 5);
  const scale = [Math.max(0, Math.min(...rows.map((r) => Math.min(r.days, r.min))) - 1), Math.max(...rows.map((r) => Math.max(r.days, r.max))) + 1] as const;
  return (
    <VizCard icon="content-cut" title={t('mi.harvests')} testID="mi-harvests">
      <ValueRow value={String(h.onTime)} unit={t('mi.onTime', { total: h.rows.length })} />
      <View style={styles.rows}>
        {rows.map((r) => {
          const name = plantName(r.plantId, locale);
          return (
            <PaceBar key={r.growId} name={name} days={r.days} min={r.min} max={r.max} scale={scale} late={r.pace === 'late'}
              value={t('mi.daysShort', { n: r.days })} label={t('mi.paceA11y', { plant: name, days: r.days, min: r.min, max: r.max })} />
          );
        })}
      </View>
      <Txt variant="caption" tone="textFaint">{t('mi.paceKey')}</Txt>
      {h.yields.length >= 3 ? (
        <>
          <PanelRule />
          <View style={styles.inline}>
            <Txt variant="caption" tone="textMuted" style={styles.inlineText}>{t('mi.size')}</Txt>
            <View style={styles.flex}><Spark values={h.yields} height={28} label={t('mi.sizeA11y')} /></View>
          </View>
        </>
      ) : null}
    </VizCard>
  );
}

const FEED_KEY: Record<Feeding, MessageKey> = { natural: 'mi.feed.natural', artificial: 'mi.feed.artificial', none: 'mi.feed.none' };

function paceText(t: T, delta: number): string {
  const n = Math.abs(Math.round(delta * 10) / 10);
  if (n < 0.5) return t('mi.pace.on');
  return delta < 0 ? t('mi.pace.faster', { n }) : t('mi.pace.slower', { n });
}

function FeedingCard({ t, f }: { t: T; f: FeedingCompare | null }) {
  if (!f || !f.enough) {
    const need = f && !f.enough ? f.need : 4;
    return <VizCard icon="compost" title={t('mi.feeding')} testID="mi-feeding"><PanelNote icon="compost" text={need === 1 ? t('mi.feedingNeedOne') : t('mi.feedingNeed', { n: need })} /></VizCard>;
  }
  const lo = Math.min(...f.groups.map((g) => g.daysVsGuide));
  const hi = Math.max(...f.groups.map((g) => g.daysVsGuide));
  return (
    <VizCard icon="compost" title={t('mi.feeding')} testID="mi-feeding">
      <ValueRow value={t(FEED_KEY[f.fastest])} unit={t('mi.fastest')} />
      <View style={styles.rows}>
        {f.groups.map((g) => {
          const grows = g.grows === 1 ? t('mi.growsOne') : t('mi.grows', { n: g.grows });
          const pace = paceText(t, g.daysVsGuide);
          return (
            <ShareBar key={g.feeding} name={t(FEED_KEY[g.feeding])} sub={`${grows} · ${g.successPct}%`}
              ratio={hi === lo ? 1 : 0.35 + 0.65 * ((hi - g.daysVsGuide) / (hi - lo))} value={pace} lead={g.feeding === f.fastest}
              label={t('mi.feedA11y', { name: t(FEED_KEY[g.feeding]), grows, success: g.successPct, pace })} />
          );
        })}
      </View>
      <Txt variant="caption" tone="textFaint">{t('mi.pattern')}</Txt>
    </VizCard>
  );
}

function WeatherCard({ t, w }: { t: T; w: NonNullable<MyInsights['weather']> }) {
  const locale = usePrefs((s) => s.locale);
  const n = w.delta === null ? 0 : Math.abs(w.delta);
  return (
    <VizCard icon="partly-sunny-outline" title={t('mi.weather', { city: cityLabel(w.city) })} testID="mi-weather">
      <DualLine
        series={[{ values: w.days.map((x) => x.max), color: colors.warning }, { values: w.days.map((x) => x.humidity), color: colors.accentText }]}
        xLabels={[shortDay(w.days[0]!.day, locale), shortDay(w.days.at(-1)!.day, locale)]}
        tip={(i) => t('mi.weatherTip', { date: shortDay(w.days[i]!.day, locale), t: w.days[i]!.max, h: w.days[i]!.humidity })}
        label={t('mi.weatherA11y', { city: cityLabel(w.city) })}
      />
      <Legend>
        <LegendItem color={colors.warning} label={t('mi.temp')} />
        <LegendItem color={colors.accentText} label={t('mi.humidity')} />
      </Legend>
      <PanelRule />
      {w.delta === null ? <PanelNote icon="thermometer-outline" text={t('mi.weatherNeed')} />
        : w.delta === 0 ? <PanelNote icon="thermometer-outline" text={t('mi.hotSame')} />
        : <ValueRow value={`${w.delta > 0 ? '+' : '−'}${n}`} unit={`${n === 1 ? t('mi.dayOne') : t('mi.days')} ${w.delta > 0 ? t('mi.hotSlower') : t('mi.hotFaster')}`} />}
      {w.delta ? <Txt variant="caption" tone="textFaint">{t('mi.hotNote')}</Txt> : null}
    </VizCard>
  );
}

// ── Standing and community ────────────────────────────────────────────────────────────────────────────────

function RankCard({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const r = d.rank;
  if (!r) return <VizCard icon="leaderboard-outline" title={t('mi.rank')}><PanelNote icon="leaderboard-outline" text={t('mi.rankOff')} /></VizCard>;
  const top = r.topPercent !== null && r.topPercent <= 50 ? r.topPercent : null;
  return (
    <VizCard icon="leaderboard-outline" title={t('mi.rank')} testID="mi-rank">
      <ValueRow
        value={`#${r.rank}`}
        unit={t('mi.rankOf', { total: r.total })}
        side={top ? <View style={[styles.tag, styles.tagGood]}><Txt variant="caption" tone="accentText">{t('mi.top', { pct: top })}</Txt></View> : undefined}
      />
      {r.history.length >= 2 ? (
        <DotLine
          values={r.history}
          labels={r.months.map((m) => monthShort(m, locale))}
          invert
          tip={(i) => t('mi.rankTip', { month: monthShort(r.months[i]!, locale), n: r.history[i]! })}
          label={t('mi.rankA11y', { rank: r.rank, total: r.total })}
        />
      ) : null}
    </VizCard>
  );
}

function CreditsCard({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const m = d.money;
  const earned = m.weeks.reduce((s, w) => s + w.earned, 0);
  const spent = m.weeks.reduce((s, w) => s + w.spent, 0);
  return (
    <VizCard icon="wallet-outline" title={t('mi.creditsTitle')} meta={t('mi.last8')} testID="mi-credits">
      <ValueRow value={formatCredits(m.creditsNow)} unit={t('mi.credits')} side={<Txt variant="caption" tone="textMuted">{t('mi.xpNow', { n: m.xpNow.toLocaleString('en-IN') })}</Txt>} />
      <MirrorBars
        up={m.weeks.map((w) => w.earned)}
        down={m.weeks.map((w) => w.spent)}
        labels={[shortDay(m.weeks[0]!.start, locale), shortDay(m.weeks.at(-1)!.start, locale)]}
        tip={(i) => t('mi.weekTip', { date: shortDay(m.weeks[i]!.start, locale), e: m.weeks[i]!.earned, s: m.weeks[i]!.spent })}
        label={t('mi.creditsA11y')}
      />
      <Legend>
        <LegendItem color={colors.accent} label={t('mi.earned')} value={`+${earned}`} />
        <LegendItem color={colors.chartDeep} label={t('mi.spent')} value={`−${spent}`} />
      </Legend>
    </VizCard>
  );
}

// One colour per cheer, in CHEER_REACTIONS order: heart, adore, amazing, bravo, aww.
const REACTION_COLOR = [colors.accent, colors.chartDeep, colors.today, colors.chartMid, colors.chartFill] as const;

function WatchersCard({ t, d }: { t: T; d: MyInsights }) {
  const w = d.watchers;
  const counts = CHEER_REACTIONS.map((k) => w.reactions[k]);
  const shares = percents(counts);
  const parts = CHEER_REACTIONS.map((k, i) => ({ label: t(`watch.cheer.${k}` as MessageKey), pct: shares[i] ?? 0, color: REACTION_COLOR[i]! }));
  return (
    <VizCard icon="people-outline" title={t('mi.watchers')} testID="mi-watchers">
      <ValueRow value={String(w.perCheckIn)} unit={t('mi.perCheckIn')} side={<Txt variant="caption" tone="textMuted">{t('mi.followers', { n: w.followersNow })}</Txt>} />
      {w.followers.length >= 3 ? <Spark values={w.followers} label={t('mi.followersA11y', { n: w.followersNow })} /> : null}
      {counts.some((n) => n > 0) ? (
        <>
          <PanelRule />
          <Txt variant="caption" tone="textMuted">{t('mi.reactions')}</Txt>
          <SegmentBar parts={parts} label={t('mi.reactionsA11y', { list: parts.map((p) => `${p.label} ${p.pct}%`).join(', ') })} />
        </>
      ) : null}
    </VizCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  stack: { gap: space.sm },
  loadingNext: { opacity: 0.6 },
  sample: { ...smoothBox(SAMPLE), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs, paddingHorizontal: space.sm },
  sampleTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  value: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  parts: { flexDirection: 'row', gap: space.xs, paddingTop: space.xs },
  part: { ...smoothBox(PART), flex: 1, padding: space.sm, gap: 2 },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  partDot: { width: 8, height: 8, borderRadius: 4 },
  attList: { marginTop: -4 },
  att: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, paddingVertical: 6 },
  attRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  attIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  attDanger: { backgroundColor: colors.dangerSoft },
  attWarn: { backgroundColor: colors.warningSoft },
  attGood: { backgroundColor: colors.accentSoft },
  subHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  axisEnds: { flexDirection: 'row', justifyContent: 'space-between' },
  rows: { gap: space.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  inlineText: { minWidth: 88 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  tagGood: { backgroundColor: colors.accentSoft },
  tagBad: { backgroundColor: colors.dangerSoft },
  foot: { alignItems: 'center', gap: space.xs, paddingTop: space.sm },
  footLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
