import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  color as colors, getPlant, MIN_FOR_BEST_TIME, radius, space, weekdayOf, istDayKey, type Feeding, type FeedingCompare, type MessageKey, type MyInsights,
} from '@nel/shared';
import { failureOf, useMyInsights } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs } from '../src/state/prefs';
import { hourSpan } from '../src/lib/dates';
import {
  Button, DayBars, formatCredits, DayGrid, DayLegend, ErrorState, Icon, LoadingState, MiniStat, MiniStats, PaceBar, PanelNote, PanelRule, Screen, ShareBar,
  Spark, StatPanel, Txt,
} from '../src/ui';

type T = ReturnType<typeof useT>;

/**
 * S57 My insights (PRD 22.8.3). One card per question a grower asks of their own record: how steady am I, when do I
 * snap, how fast do my plants finish, does feeding or heat change that, where do I stand, who is watching.
 * Each card leads with one number; the picture under it is small and quiet. Without Sprout+ the page is a clearly
 * marked sample with one way forward. Only the grower's own data, never a location finer than the city.
 */
export default function MyInsightsScreen() {
  const t = useT();
  const q = useMyInsights();
  const header = <Stack.Screen options={{ title: t('mi.title') }} />;

  if (q.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={5} /></Screen></>;
  if (q.isError && !q.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(q.error)} onRetry={() => q.refetch()} /></Screen></>;
  }
  const d = q.data;
  const preview = d.mode === 'preview';

  return (
    <>
      {header}
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={() => q.refetch()}
        refreshing={q.isRefetching}
        footer={preview ? <Button label={t('mi.cta')} icon="sparkles" size="lg" full onPress={() => router.push('/plus')} /> : undefined}
      >
        {preview ? (
          <View style={styles.sample} testID="mi-sample">
            <View style={styles.sampleTag}>
              <Icon name="lock-closed-outline" size={12} tone="textMuted" />
              <Txt variant="caption" tone="textMuted">{t('mi.sample')}</Txt>
            </View>
            <Txt variant="small" tone="textMuted" style={styles.flex}>{d.lapsed ? t('mi.lapsedBody') : t('mi.sampleBody')}</Txt>
          </View>
        ) : null}

        <View style={styles.stack}>
          <StreakPanel t={t} d={d} />
          <RhythmPanel t={t} d={d} />
          <HarvestPanel t={t} d={d} />
          <FeedingPanel t={t} f={d.feeding} />
          {d.weather ? <WeatherPanel t={t} w={d.weather} /> : null}
          <RankPanel t={t} d={d} />
          <ProgressPanel t={t} d={d} />
          <WatcherPanel t={t} d={d} />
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

function StreakPanel({ t, d }: { t: T; d: MyInsights }) {
  const s = d.streak;
  const todayIndex = weekdayOf(istDayKey(new Date(d.asOf)));
  return (
    <StatPanel
      label={t('mi.streak')}
      value={String(s.current)}
      unit={s.current === 1 ? t('mi.dayOne') : t('mi.days')}
      side={<Txt variant="small" tone="textMuted">{t('mi.longest', { n: s.longest })}</Txt>}
      testID="mi-streak"
    >
      <DayGrid weeks={s.weeks} todayIndex={todayIndex} label={t('mi.calA11y', { counted: s.counted, weeks: s.weeks.length })} />
      <DayLegend items={[
        { mark: 'counted', label: t('mi.key.counted') },
        { mark: 'frozen', label: t('mi.key.frozen') },
        { mark: 'paused', label: t('mi.key.paused') },
        { mark: 'missed', label: t('mi.key.missed') },
      ]} />
    </StatPanel>
  );
}

function RhythmPanel({ t, d }: { t: T; d: MyInsights }) {
  const r = d.rhythm;
  if (!r) {
    return <StatPanel label={t('mi.rhythm')}><PanelNote icon="time-outline" text={t('mi.bestPending', { n: MIN_FOR_BEST_TIME })} /></StatPanel>;
  }
  const days = t('mi.weekdays').split(' ');
  return (
    <StatPanel
      label={t('mi.rhythm')}
      value={r.best ? hourSpan(r.best.hour) : undefined}
      unit={r.best ? t('mi.usual') : undefined}
      testID="mi-rhythm"
    >
      {r.best ? null : <PanelNote icon="time-outline" text={t('mi.bestPending', { n: MIN_FOR_BEST_TIME })} />}
      <DayBars values={r.byWeekday} labels={days} label={t('mi.weekA11y', { list: r.byWeekday.map((n, i) => `${days[i]} ${n}`).join(', ') })} />
      {r.firstTryPct !== null ? (
        <>
          <PanelRule />
          <View style={styles.inline}>
            <View style={styles.inlineText}>
              <Txt variant="caption" tone="textMuted">{t('mi.firstTry')}</Txt>
              <Txt variant="h2" style={styles.num}>{`${r.firstTryPct}%`}</Txt>
            </View>
            <View style={styles.inlineChart}>
              <Spark values={r.firstTryWeekly} label={t('mi.firstTryA11y', { pct: r.firstTryPct })} />
            </View>
          </View>
        </>
      ) : null}
    </StatPanel>
  );
}

function HarvestPanel({ t, d }: { t: T; d: MyInsights }) {
  const locale = usePrefs((s) => s.locale);
  const h = d.harvests;
  if (!h) return <StatPanel label={t('mi.harvests')}><PanelNote icon="seedling-outline" text={t('mi.harvestsEmpty')} /></StatPanel>;
  const rows = h.rows.slice(0, 5);
  // One ruler for every row: a day before the earliest to a day after the latest.
  const scale = [Math.max(0, Math.min(...rows.map((r) => Math.min(r.days, r.min))) - 1), Math.max(...rows.map((r) => Math.max(r.days, r.max))) + 1] as const;
  return (
    <StatPanel label={t('mi.harvests')} value={String(h.onTime)} unit={t('mi.onTime', { total: h.rows.length })} testID="mi-harvests">
      <View style={styles.rows}>
        {rows.map((r) => {
          const name = getPlant(r.plantId).name[locale].replace(/ microgreens$/i, '');
          return (
            <PaceBar
              key={r.growId}
              name={name}
              days={r.days}
              min={r.min}
              max={r.max}
              scale={scale}
              late={r.pace === 'late'}
              value={t('mi.daysShort', { n: r.days })}
              label={t('mi.paceA11y', { plant: name, days: r.days, min: r.min, max: r.max })}
            />
          );
        })}
      </View>
      <Txt variant="caption" tone="textFaint">{t('mi.paceKey')}</Txt>
      {h.yields.length >= 3 ? (
        <>
          <PanelRule />
          <View style={styles.inline}>
            <View style={styles.inlineText}><Txt variant="caption" tone="textMuted">{t('mi.size')}</Txt></View>
            <View style={styles.inlineChart}><Spark values={h.yields} height={28} label={t('mi.sizeA11y')} /></View>
          </View>
        </>
      ) : null}
    </StatPanel>
  );
}

const FEED_KEY: Record<Feeding, MessageKey> = { natural: 'mi.feed.natural', artificial: 'mi.feed.artificial', none: 'mi.feed.none' };

function paceText(t: T, delta: number): string {
  const n = Math.abs(Math.round(delta * 10) / 10);
  if (n < 0.5) return t('mi.pace.on');
  return delta < 0 ? t('mi.pace.faster', { n }) : t('mi.pace.slower', { n });
}

function FeedingPanel({ t, f }: { t: T; f: FeedingCompare | null }) {
  if (!f) return <StatPanel label={t('mi.feeding')}><PanelNote icon="compost" text={t('mi.feedingNeed', { n: 4 })} /></StatPanel>;
  if (!f.enough) {
    return (
      <StatPanel label={t('mi.feeding')} testID="mi-feeding">
        <PanelNote icon="compost" text={f.need === 1 ? t('mi.feedingNeedOne') : t('mi.feedingNeed', { n: f.need })} />
      </StatPanel>
    );
  }
  const lo = Math.min(...f.groups.map((g) => g.daysVsGuide));
  const hi = Math.max(...f.groups.map((g) => g.daysVsGuide));
  return (
    <StatPanel label={t('mi.feeding')} value={t(FEED_KEY[f.fastest])} unit={t('mi.fastest')} testID="mi-feeding">
      <View style={styles.rows}>
        {f.groups.map((g) => {
          const grows = g.grows === 1 ? t('mi.growsOne') : t('mi.grows', { n: g.grows });
          const pace = paceText(t, g.daysVsGuide);
          return (
            <ShareBar
              key={g.feeding}
              name={t(FEED_KEY[g.feeding])}
              sub={`${grows} · ${g.successPct}%`}
              ratio={hi === lo ? 1 : 0.35 + 0.65 * ((hi - g.daysVsGuide) / (hi - lo))}
              value={pace}
              lead={g.feeding === f.fastest}
              label={t('mi.feedA11y', { name: t(FEED_KEY[g.feeding]), grows, success: g.successPct, pace })}
            />
          );
        })}
      </View>
      <Txt variant="caption" tone="textFaint">{t('mi.pattern')}</Txt>
    </StatPanel>
  );
}

function WeatherPanel({ t, w }: { t: T; w: NonNullable<MyInsights['weather']> }) {
  if (w.delta === null) {
    return <StatPanel label={t('mi.weather', { city: w.city })}><PanelNote icon="thermometer-outline" text={t('mi.weatherNeed')} /></StatPanel>;
  }
  if (w.delta === 0) {
    return <StatPanel label={t('mi.weather', { city: w.city })}><PanelNote icon="thermometer-outline" text={t('mi.hotSame')} /></StatPanel>;
  }
  const n = Math.abs(w.delta);
  return (
    <StatPanel
      label={t('mi.weather', { city: w.city })}
      value={`${w.delta > 0 ? '+' : '−'}${n}`}
      unit={`${n === 1 ? t('mi.dayOne') : t('mi.days')} ${w.delta > 0 ? t('mi.hotSlower') : t('mi.hotFaster')}`}
      testID="mi-weather"
    >
      <Txt variant="caption" tone="textFaint">{t('mi.hotNote')}</Txt>
    </StatPanel>
  );
}

function RankPanel({ t, d }: { t: T; d: MyInsights }) {
  const r = d.rank;
  if (!r) return <StatPanel label={t('mi.rank')}><PanelNote icon="leaderboard-outline" text={t('mi.rankOff')} /></StatPanel>;
  const top = r.topPercent !== null && r.topPercent <= 50 ? r.topPercent : null;
  return (
    <StatPanel
      label={t('mi.rank')}
      value={`#${r.rank}`}
      unit={t('mi.rankOf', { total: r.total })}
      side={top ? <View style={styles.top}><Txt variant="caption" tone="accentText">{t('mi.top', { pct: top })}</Txt></View> : undefined}
      testID="mi-rank"
    >
      <Spark values={r.history} invert label={t('mi.rankA11y', { rank: r.rank, total: r.total })} />
    </StatPanel>
  );
}

function ProgressPanel({ t, d }: { t: T; d: MyInsights }) {
  const p = d.progress;
  return (
    <StatPanel label={t('mi.progress')}>
      <MiniStats>
        <MiniStat label={t('mi.xp')} value={p.xpNow.toLocaleString('en-IN')}>
          <Spark values={p.xp} height={28} tone="ink" label={t('mi.trendA11y', { what: t('mi.xp'), now: p.xpNow })} />
        </MiniStat>
        <MiniStat label={t('mi.credits')} value={formatCredits(p.creditsNow)}>
          <Spark values={p.credits} height={28} tone="ink" label={t('mi.trendA11y', { what: t('mi.credits'), now: p.creditsNow })} />
        </MiniStat>
      </MiniStats>
    </StatPanel>
  );
}

function WatcherPanel({ t, d }: { t: T; d: MyInsights }) {
  const w = d.watchers;
  return (
    <StatPanel
      label={t('mi.watchers')}
      value={String(w.perCheckIn)}
      unit={t('mi.perCheckIn')}
      side={<Txt variant="small" tone="textMuted">{t('mi.followers', { n: w.followersNow })}</Txt>}
      testID="mi-watchers"
    >
      <Spark values={w.followers} label={t('mi.followersA11y', { n: w.followersNow })} />
    </StatPanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: space.sm },
  sample: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs, paddingHorizontal: space.sm,
    borderRadius: radius.md, backgroundColor: colors.notePill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.notePillEdge,
  },
  sampleTag: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  rows: { gap: space.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  inlineText: { gap: 2, minWidth: 96 },
  inlineChart: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  top: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.accentSoft },
  foot: { alignItems: 'center', gap: space.xs, paddingTop: space.sm },
  footLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
