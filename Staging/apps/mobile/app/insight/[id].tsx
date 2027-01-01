import { useEffect, useMemo, useState } from 'react';
import { cityLabel } from '../../src/lib/place';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  STRUGGLE_NAME, canShowPartner, color as colors, commodityLabel, getPlant, istDayKey, radius, space, INSIGHT_TOPICS,
  type InsightForecastDay, type InsightTopic, type PlantInsights, type Recipe, type Source,
} from '@nel/shared';
import {
  Button, Card, DetailRows, EmptyState, ErrorState, FlowSection, Icon, LoadingState, Note, PartnerCard, Pill, PriceBars, Row,
  SourceFooter, TrendLine, Txt, type IconName,
} from '../../src/ui';
import { failureOf, useGrow, usePlantInsights, useSettings } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { clockText, shortDay } from '../../src/lib/dates';
import { usePrefs, useToast } from '../../src/state/prefs';
import { usePartners } from '../../src/state/partners';
import { INSIGHT_ICON, INSIGHT_TITLE, rupees, trendText } from '../../src/features/insights/lines';
import { FeedingPlan } from '../../src/features/feeding/FeedingPlan';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../src/ui/Smooth';

const CARD: SmoothSpec = { radius: radius.md, fill: colors.surface };
const CALLOUT: SmoothSpec = { radius: radius.md, fill: colors.warningSoft };

/**
 * S58: one plant insight in a sheet (PRD 4.5). It opens at half height and drags to full (a native form sheet),
 * shows one topic, and ends with the as-of date, the source and the Draft or sample notes.
 */
export default function InsightSheet() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; topic: string }>();
  const id = params.id ?? '';
  const topic: InsightTopic = (INSIGHT_TOPICS as readonly string[]).includes(params.topic ?? '') ? (params.topic as InsightTopic) : 'price';
  const ins = usePlantInsights(id);
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/plant/[id]', params: { id } }));

  // The title and close button stay put; a hairline appears once the content scrolls under them.
  const [scrolled, setScrolled] = useState(false);
  return (
    <View style={styles.sheet}>
      <View style={[styles.titleBar, { paddingTop: insets.top + space.sm }, scrolled && styles.titleBarLine]} testID="insight-title-bar">
        <View style={styles.iconWrap}><Icon name={INSIGHT_ICON[topic]} size={20} tone="accentText" /></View>
        <Txt variant="h2" accessibilityRole="header" numberOfLines={1} style={styles.flex}>{t(INSIGHT_TITLE[topic])}</Txt>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10} style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="close" size={22} />
        </Pressable>
      </View>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.body, { paddingBottom: space.xl + insets.bottom }]}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(e) => {
          const v = e.nativeEvent.contentOffset.y > 2;
          if (v !== scrolled) setScrolled(v);
        }}
      >
        {ins.isPending ? (
          <LoadingState rows={4} />
        ) : ins.isError || !ins.data ? (
          <ErrorState failure={failureOf(ins.error)} onRetry={() => { ins.refetch(); }} />
        ) : (
          <Topic topic={topic} d={ins.data} savedAt={ins.savedAt} />
        )}
      </ScrollView>
    </View>
  );
}

function Topic({ topic, d, savedAt }: { topic: InsightTopic; d: PlantInsights; savedAt: string | null }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const saved = savedAt ? t('ins.saved', { date: `${shortDay(istDayKey(new Date(savedAt)), locale)}, ${localClock(savedAt)}` }) : null;
  const plantName = getPlant(d.plantId).name[locale];
  if (topic === 'price' && d.price) return <PriceBody d={d} saved={saved} />;
  if (topic === 'weather' && d.weather) return <WeatherBody d={d} saved={saved} />;
  if (topic === 'pests' && d.pests) return <PestsBody d={d} saved={saved} plantName={plantName} />;
  if (topic === 'feeding') return <FeedingBody d={d} saved={saved} plantName={plantName} />;
  return <EmptyState icon={INSIGHT_ICON[topic]} title={t(INSIGHT_TITLE[topic])} body={t('ins.failed')} />;
}

function localClock(iso: string): string {
  const at = new Date(iso);
  return clockText(at.getHours(), at.getMinutes());
}

/** 'Sample data' while the preview runs on sample data; the source line already names where live data comes from. */
function useSample(d: PlantInsights): string | undefined {
  const t = useT();
  return d.sample ? t('ins.sampleShort') : undefined;
}

// ---------------------------------------------------------------------------------------------------------------

function PriceBody({ d, saved }: { d: PlantInsights; saved: string | null }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const p = d.price;
  const sample = useSample(d);
  if (!p) return null;
  const s = p.summary;
  const trendIcon: IconName = s.trend === 'up' ? 'arrow-up-outline' : s.trend === 'down' ? 'arrow-down-outline' : 'remove';
  const weekLabel = (i: number) => (i === 3 ? t('ins.price.thisWeek') : i === 2 ? t('ins.price.lastWeek') : t('ins.price.weeksAgoShort', { n: 3 - i }));
  const weekText = (v: number | null) => (v === null ? t('ins.price.noReport') : t('ins.price.perKg', { price: rupees(v) }));
  const price = t('ins.price.perKg', { price: rupees(s.perKg) });
  const trend = trendText(t, s.trend, s.changePct);
  const where = p.scope === 'state' ? t('ins.price.latestState', { date: shortDay(s.asOf, locale), place: p.place }) : t('ins.price.latest', { date: shortDay(s.asOf, locale), place: cityLabel(p.place) });
  return (
    <View style={styles.gap}>
      {/* Card 1: the latest price, its change and where it is from (founder's pick: variant 3, barely lifted cards). */}
      <Card tone="soft" style={styles.priceCard}>
        {/* The change sits on its own line under the price: it lines up the same in every language and at Large text. */}
        <View style={styles.priceHead} accessible accessibilityLabel={`${price}, ${trend}. ${where}`} testID="price-now">
          <Txt variant="price">{price}</Txt>
          <View style={styles.pillRow}><Pill label={trend} icon={trendIcon} tone={s.trend === 'steady' ? 'neutral' : 'accent'} /></View>
        </View>
        <Txt variant="small" tone="textMuted">{where}</Txt>
        <Txt variant="small" tone="textMuted">{t('ins.price.honest', { commodity: commodityLabel(p.commodity) })}</Txt>
      </Card>
      {p.label !== 'same' ? <Note icon="info-outline">{t(p.label === 'mature_leaf' ? 'ins.price.matureLeaf' : 'ins.price.matureRoot')}</Note> : null}
      {p.scope === 'state' && d.city ? <Note icon="location-outline">{t('ins.price.state', { city: cityLabel(d.city), state: p.place })}</Note> : null}
      {/* Card 2: four weekly averages as bars, this week in Magic Green. */}
      <Card tone="soft" style={styles.priceCard}>
        <View style={styles.cardHead}>
          <Txt variant="bodyStrong" accessibilityRole="header" style={styles.flex}>{t('ins.price.weeks')}</Txt>
          <Txt variant="caption" tone="textFaint">{t('ins.price.weekly')}</Txt>
        </View>
        <PriceBars
          values={s.weeks}
          labels={s.weeks.map((_, i) => weekLabel(i))}
          format={(v) => t('ins.price.rupees', { price: rupees(v) })}
          empty={t('ins.price.noReportShort')}
          label={s.weeks.map((v, i) => `${weekLabel(i)}: ${weekText(v)}`).join('. ')}
        />
      </Card>
      {/* Card 3: the source and the honest notes. */}
      <Card tone="soft" style={styles.priceCard}>
        <SourceFooter sources={[p.source]} asOf={t('ins.asOf', { date: shortDay(s.asOf, locale) })} sample={sample} saved={saved} inCard />
      </Card>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------

function WeatherBody({ d, saved }: { d: PlantInsights; saved: string | null }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const w = d.weather;
  const sample = useSample(d);
  if (!w) return null;
  const today = istDayKey(new Date());
  const dayName = (f: InsightForecastDay, i: number) => (f.day === today || i === 0 ? t('ins.weather.today') : i === 1 ? t('ins.weather.tomorrow') : shortDay(f.day, locale));
  const icon = (f: InsightForecastDay): IconName => (f.condition === 'hot' ? 'thermometer-outline' : f.condition === 'humid' ? 'rainy-outline' : f.condition === 'cold' ? 'snow-outline' : 'sunny-outline');
  return (
    <View style={styles.gap}>
      <View style={styles.list}>
        {w.days.map((f, i) => {
          const row = t('ins.weather.row', { max: f.max, min: f.min, hum: f.humidity, rain: f.rainChance });
          const tip = f.tip ?? t('ins.weather.noTip');
          return (
            <View key={f.day} style={styles.dayCard} accessible accessibilityLabel={`${dayName(f, i)}. ${row}. ${tip}`}>
              <SmoothFill {...CARD} />
              <View style={styles.iconWrap}><Icon name={icon(f)} size={20} tone="accentText" /></View>
              <View style={styles.flexGap}>
                <Txt variant="bodyStrong">{dayName(f, i)}</Txt>
                {/* High / low, humidity and chance of rain as icon and number; the full words are read out. */}
                <View style={styles.stats}>
                  <View style={styles.stat}><Icon name="thermometer-outline" size={15} tone="textMuted" /><Txt variant="small" tone="textMuted">{`${f.max}° / ${f.min}°`}</Txt></View>
                  <View style={styles.stat}><Icon name="water-outline" size={15} tone="textMuted" /><Txt variant="small" tone="textMuted">{`${f.humidity}%`}</Txt></View>
                  <View style={styles.stat}><Icon name="rainy-outline" size={15} tone="textMuted" /><Txt variant="small" tone="textMuted">{`${f.rainChance}%`}</Txt></View>
                </View>
                <Txt variant="small" tone={f.tip ? 'text' : 'textFaint'}>{tip}</Txt>
              </View>
            </View>
          );
        })}
      </View>
      <EnglishNote />
      <Card tone="soft" style={styles.priceCard}>
        <SourceFooter
          sources={[w.source]}
          asOf={t('ins.weather.updated', { time: `${shortDay(istDayKey(new Date(w.updatedAt)), locale)}, ${localClock(w.updatedAt)}`, city: cityLabel(w.city) })}
          notes={[t('ins.weather.viaReminder')]}
          draft
          sample={sample}
          saved={saved}
          inCard
        />
      </Card>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------

function PestsBody({ d, saved, plantName }: { d: PlantInsights; saved: string | null; plantName: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const p = d.pests;
  const sample = useSample(d);
  const sources = useMemo(() => {
    const seen = new Map<string, Source>();
    for (const e of p?.entries ?? []) seen.set(e.source.name, e.source);
    return [...seen.values()];
  }, [p]);
  if (!p) return null;
  const toDoctor = () => router.replace({ pathname: '/doctor/[id]', params: { id: d.growId } });
  return (
    <View style={styles.gap}>
      {p.monthNote ? (
        <View style={styles.callout}>
          <SmoothFill {...CALLOUT} />
          <Txt variant="smallStrong">{t('ins.pests.month')}</Txt>
          <Txt variant="small">{p.monthNote}</Txt>
        </View>
      ) : null}
      {p.struggles && d.city ? (
        <Note icon="people-outline">{t('ins.struggles', { n: p.struggles.reporters, plant: plantName, city: cityLabel(d.city), problem: STRUGGLE_NAME[p.struggles.problem] })}</Note>
      ) : null}
      {p.entries.map((e) => (
        <View key={e.problem} style={styles.entry}>
      <SmoothFill {...CARD} />
          <Row gap={space.xs} wrap>
            <Txt variant="h3">{e.problem}</Txt>
            {e.harmless ? <Pill label={t('ins.pests.harmless')} tone="accent" icon="checkmark" /> : null}
          </Row>
          <DetailRows
            bare
            items={[
              { icon: 'eye-outline', label: t('ins.pests.looks'), text: e.looks },
              { icon: 'leaf-outline', label: t('ins.pests.fix'), text: e.fix },
              ...(e.discard ? [{ icon: 'delete-outline' as const, label: t('ins.pests.discard'), text: e.discard }] : []),
            ]}
          />
        </View>
      ))}
      {/* One way on to Plant Doctor for the whole list, not one per card. */}
      <Button label={t('ins.pests.doctor')} icon="medkit-outline" variant="secondary" onPress={toDoctor} />
      <EnglishNote />
      <Card tone="soft" style={styles.priceCard}>
        <SourceFooter
          sources={sources}
          asOf={t('ins.asOf', { date: shortDay(istDayKey(new Date(d.asOf)), locale) })}
          notes={[t('ins.pests.chemicalShort')]}
          draft
          sample={sample}
          saved={saved}
          inCard
        />
      </Card>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------------------------

function FeedingBody({ d, saved, plantName }: { d: PlantInsights; saved: string | null; plantName: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const f = d.feeding;
  const grow = useGrow(d.growId);
  const settings = useSettings();
  const memory = usePartners();
  const sample = useSample(d);
  const today = istDayKey(new Date());
  const potted = grow.data?.feeding.potted ?? false;
  const card = f.partner;
  const showPartner = !!card && canShowPartner({
    plantId: d.plantId, choice: f.choice, potted, card, today,
    memory: { flag: memory.flag, setting: settings.data?.partnerSuggestions ?? false, hidden: memory.hidden, notInterested: memory.notInterested, sessionCard: memory.sessionCard, shownDays: memory.shownDays },
  });
  const cardKey = card ? `${card.partnerId}:${d.plantId}` : '';
  useEffect(() => {
    if (showPartner && memory.sessionCard !== cardKey) usePartners.getState().markShown(cardKey);
  }, [showPartner, cardKey, memory.sessionCard]);

  const sources = f.recipes.flatMap((r) => r.sources).filter((s, i, all) => all.findIndex((x) => x.name === s.name) === i);

  return (
    <View style={styles.gap}>
      {grow.data ? <FeedingPlan g={grow.data} /> : <LoadingState rows={2} />}
      {showPartner && card ? (
        <PartnerCard
          label={t('ins.partner.sponsored')}
          partner={card.name}
          text={card.product}
          onBuy={() => (card.url ? Linking.openURL(card.url).catch(() => undefined) : toast(t('ins.partner.sample')))}
          onNotInterested={() => { usePartners.getState().notNow(d.plantId); toast(t('ins.partner.notShown', { plant: plantName })); }}
          onHide={() => { usePartners.getState().hide(card.partnerId); toast(t('ins.partner.hidden'), 'done'); }}
        />
      ) : null}
      {f.recipes.length ? (
        <FlowSection title={t('ins.feed.recipes')}>
          {f.recipes.map((r) => <RecipeCard key={r.id} r={r} />)}
        </FlowSection>
      ) : null}
      {f.recipes.length ? <EnglishNote /> : null}
      <Card tone="soft" style={styles.priceCard}>
        <SourceFooter
          sources={sources}
          asOf={t('ins.asOf', { date: shortDay(istDayKey(new Date(d.asOf)), locale) })}
          notes={f.recipes.some((r) => r.scaledByUs) ? [t('ins.feed.scaledShort')] : undefined}
          draft={f.recipes.length > 0}
          sample={f.recipes.length ? sample : undefined}
          saved={saved}
          inCard
        />
      </Card>
    </View>
  );
}

function RecipeCard({ r }: { r: Recipe }) {
  const t = useT();
  return (
    <View style={styles.entry}>
      <SmoothFill {...CARD} />
      <Row gap={space.xs} wrap>
        <Txt variant="h3">{r.name}</Txt>
        <Pill label={r.use} tone="neutral" />
      </Row>
      <Txt variant="smallStrong" tone="textMuted">{t('ins.feed.ingredients')}</Txt>
      <View style={styles.bullets}>
        {r.ingredients.map((x) => (
          <View key={x} style={styles.bulletRow}>
            <View style={styles.bullet} />
            <Txt style={styles.flex}>{x}</Txt>
          </View>
        ))}
      </View>
      <Txt variant="smallStrong" tone="textMuted">{t('ins.feed.steps')}</Txt>
      <View style={styles.bullets}>
        {r.steps.map((s, i) => (
          <View key={s} style={styles.bulletRow}>
            <View style={styles.num}><Txt variant="smallStrong" fixed>{i + 1}</Txt></View>
            <Txt style={styles.flex}>{s}</Txt>
          </View>
        ))}
      </View>
      <DetailRows
        bare
        items={[
          { icon: 'time-outline', label: t('ins.feed.ready'), text: r.readyIn },
          { icon: 'water-outline', label: t('ins.feed.use'), text: r.howToUse },
          { icon: 'shield-checkmark', label: t('ins.feed.safety'), text: r.safety },
        ]}
      />
    </View>
  );
}

/** Agronomy text stays English until the expert has reviewed the Tamil and Kannada versions. */
function EnglishNote() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  return locale === 'en' ? null : <Note icon="info-outline">{t('doctor.englishNote')}</Note>;
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.bg },
  titleBar: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingLeft: space.gutter, paddingRight: space.gutter - 10, paddingBottom: space.sm,
    backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'transparent',
  },
  titleBarLine: { borderBottomColor: colors.border },
  body: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.md },
  flex: { flex: 1 },
  flexGap: { flex: 1, gap: 2 },
  gap: { gap: space.md },
  iconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  priceCard: { padding: 18, gap: space.xs },
  stats: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm, rowGap: 2 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priceHead: { gap: space.xs, marginBottom: space.xxs },
  pillRow: { flexDirection: 'row' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  list: { gap: space.xs },
  dayCard: { ...smoothBox(CARD), flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', padding: space.md },
  callout: { ...smoothBox(CALLOUT), gap: 2, padding: space.md },
  entry: { ...smoothBox(CARD), gap: space.sm, padding: space.md },
  bullets: { gap: 6 },
  bulletRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.accentText },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
