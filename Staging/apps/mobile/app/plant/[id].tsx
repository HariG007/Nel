import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  color as colors, getPlant, istDayKey, radius, space,
  type CareTask, type GrowDetail, type InsightTopic, type MessageKey,
} from '@nel/shared';
import { failureOf, useGrow, useHarvestResult, useMarkCare, usePlantInsights, useSos } from '../../src/services';
import { DayTimeline } from '../../src/features/days/DayTimeline';
import { VoiceSheet } from '../../src/features/voice/VoiceSheet';
import { SwapPlantSheet } from '../../src/features/grow/SwapPlantSheet';
import { SosAskSheet } from '../../src/features/sos/SosAskSheet';
import { SosBlock } from '../../src/features/sos/SosBlock';
import { AskGrowerCard } from '../../src/features/chat/AskGrowerCard';
import { INSIGHT_ICON, INSIGHT_TITLE, insightCards } from '../../src/features/insights/lines';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { shortDay } from '../../src/lib/dates';
import {
  Banner, Button, ChoiceRow, EmptyState, ErrorState, FlowSection, Icon, InsightCard, InsightGrid, InsightSkeleton,
  LoadingState, NavRows, Pill, Row, Screen, Sheet, Txt,
  type IconName, RoundButton,
} from '../../src/ui';


const CARE_ICON: Record<CareTask, IconName> = {
  mist: 'water-outline', cover: 'lock-closed-outline', uncover: 'lock-open-outline', light: 'sunny-outline', rinse: 'water',
  water_change: 'refresh', water: 'water-outline', pinch: 'content-cut', harvest_check: 'scissors-outline',
};

/**
 * S21: one plant (PRD 4.4, 11). Today's snap and care, the insight cards (price, weather, pests, feeding; the
 * Feeding plan itself lives in its sheet), the day-by-day timeline, Plant Doctor and Harvest. The rare actions
 * (move, pause, crop failed) sit in the header's ⋯ menu. Care ticks and feeding never touch the streak.
 */
export default function PlantHub() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const grow = useGrow(id ?? '');
  const locale = usePrefs((s) => s.locale);
  const name = grow.data ? getPlant(grow.data.plantId).name[locale] : '';
  const [menu, setMenu] = useState(false);
  const [voice, setVoiceOpen] = useState(false);
  const [swap, setSwap] = useState(false);
  const g = grow.data;
  const ended = g ? g.status === 'harvested' || g.status === 'failed' : true;

  return (
    <>
      <Stack.Screen
        options={{
          title: name,
          headerRight: g && !ended
            ? () => <RoundButton icon="more" label={t('hub.menu')} onPress={() => setMenu(true)} />
            : undefined,
        }}
      />
      {g ? (
        <Sheet visible={menu} onClose={() => setMenu(false)} title={name}>
          <NavRows
            items={[
              ...(g.changeableUntil ? [{ icon: 'refresh' as const, label: t('swap.menu'), sub: t('swap.menuSub'), onPress: () => { setMenu(false); setSwap(true); } }] : []),
              { icon: 'location-outline', label: t('hub.move'), sub: t('hub.move.sub', { n: Math.max(0, 2 - g.movesUsed) }), onPress: () => { setMenu(false); router.push({ pathname: '/move/[id]', params: { id: g.id } }); } },
              { icon: 'chat-outline', label: t('voice.menu'), sub: t('voice.menuSub'), onPress: () => { setMenu(false); setVoiceOpen(true); } },
              { icon: 'airplane', label: t('hub.pause'), sub: t('hub.pause.sub'), onPress: () => { setMenu(false); router.push('/streak'); } },
              { icon: 'book-outline', label: t('hub.failed.action'), sub: t('hub.failed.sub'), onPress: () => { setMenu(false); router.push({ pathname: '/failed/[id]', params: { id: g.id } }); }, tone: 'danger' },
            ]}
          />
        </Sheet>
      ) : null}
      {g ? <VoiceSheet g={g} visible={voice} onClose={() => setVoiceOpen(false)} /> : null}
      {g?.changeableUntil ? <SwapPlantSheet g={g} visible={swap} onClose={() => setSwap(false)} /> : null}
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
  const startDay = (g.days.find((d) => d.outcome === 'today') ?? g.days[Math.min(g.day, g.days.length) - 1] ?? g.days[0])?.day ?? 1;
  const ended = g.status === 'harvested' || g.status === 'failed';
  const openHarvest = () => router.push({ pathname: '/harvest/[id]', params: { id: g.id } });
  const due = g.status === 'snap_today' || g.status === 'at_risk';
  const lastPhoto = [...g.days].reverse().find((d) => d.photoUrl)?.photoUrl ?? g.photoUrl;

  const statusPill =
    g.status === 'at_risk' ? { label: t('garden.badge.atRisk'), tone: 'warning' as const, icon: 'flame' as const }
    : g.status === 'done_today' ? { label: t('home.doneToday'), tone: 'accent' as const, icon: 'checkmark' as const }
    : g.status === 'paused' ? { label: t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? today, locale) }), tone: 'neutral' as const, icon: 'airplane' as const }
    : g.status === 'harvested' ? { label: t('hub.harvested'), tone: 'accent' as const, icon: 'scissors-outline' as const }
    : g.status === 'failed' ? { label: t('hub.failed'), tone: 'neutral' as const, icon: 'book-outline' as const }
    : g.optionalToday ? { label: t('garden.badge.optional'), tone: 'neutral' as const, icon: undefined }
    : { label: t('home.snapToday'), tone: 'accent' as const, icon: 'camera' as const };

  const [asking, setAsking] = useState(false);
  const sos = useSos(g.id);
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
      {g.status === 'paused' ? (
        <Banner icon="airplane" title={t('garden.badge.paused', { date: shortDay(g.pausedUntil ?? today, locale) })} body={t('garden.line.paused')} onPress={() => router.push('/streak')} actionLabel={t('hub.resume')} />
      ) : null}
      {g.status === 'harvested' ? <HarvestStrip growId={g.id} /> : null}
      {g.status === 'failed' ? (
        <Banner icon="book-outline" title={t('learn.see')} body={t('hub.failed')} onPress={() => router.push({ pathname: '/learned/[id]', params: { id: g.id } })} actionLabel={t('learn.see')} />
      ) : null}
      {g.harvestReady && !ended ? (
        <Banner tone="accent" icon="scissors-outline" title={t('garden.line.ready')} body={t('hub.harvest.open')} onPress={openHarvest} actionLabel={t('hub.harvest')} />
      ) : null}
      {!ended ? <SosBlock g={g} onAsk={() => setAsking(true)} /> : null}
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

      {!ended ? <AskGrowerCard grow={g} /> : null}

      <InsightStrip g={g} name={name} />

      <FlowSection title={t('hub.days.title')}>
        <DayTimeline days={g.days} name={name} start={startDay} />
      </FlowSection>

      <FlowSection title={t('hub.more')}>
        <NavRows
          items={[
            { icon: 'medkit-outline', label: t('hub.doctor'), sub: t('hub.doctor.sub'), onPress: () => router.push({ pathname: '/doctor/[id]', params: { id: g.id } }) },
            ...(!ended && !sos.data?.open ? [{
              icon: 'people-outline' as const,
              label: t('sos.ask'),
              sub: sos.data && !sos.data.canAsk.ok && sos.data.canAsk.reason === 'cooldown' ? t('sos.cooldown') : t('sos.askSub'),
              disabled: !!sos.data && !sos.data.canAsk.ok,
              onPress: () => setAsking(true),
            }] : []),
            { icon: 'school-outline', label: t('lh.forPlant'), sub: t('lh.forPlantSub'), onPress: () => router.push({ pathname: '/learn', params: { plant: g.plantId } }) },
            { icon: 'photo-library-outline', label: t('compare.title'), sub: t('compare.menuSub'), onPress: () => router.push({ pathname: '/compare/[id]', params: { id: g.id, mine: '1' } }) },
            {
              icon: 'scissors-outline',
              label: g.status === 'harvested' ? t('harvest.see') : t('hub.harvest'),
              sub: g.status === 'harvested' ? undefined : g.harvestReady ? t('hub.harvest.open') : t('hub.harvest.opens', { n: plant.cycle.min }),
              onPress: g.status === 'harvested' ? () => router.push({ pathname: '/harvested/[id]', params: { id: g.id } }) : openHarvest,
              disabled: g.status === 'harvested' ? false : !g.harvestReady || ended,
            },
          ]}
        />
      </FlowSection>
      {!ended ? <SosAskSheet g={g} visible={asking} onClose={() => setAsking(false)} /> : null}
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
          {insightCards(ins.data, g, t, name, locale).map((c) => (
            <InsightCard
              key={c.topic}
              icon={INSIGHT_ICON[c.topic]}
              title={t(INSIGHT_TITLE[c.topic])}
              line={c.short}
              nudge={c.nudge}
              onPress={() => open(c.topic)}
              a11yLabel={t('ins.open', { title: t(INSIGHT_TITLE[c.topic]), line: c.nudge ? `${c.line}. ${t('ins.nudge')}` : c.line })}
            />
          ))}
        </InsightGrid>
      )}
      {ins.savedAt ? <Txt variant="small" tone="warningText">{t('ins.saved', { date: shortDay(istDayKey(new Date(ins.savedAt)), locale) })}</Txt> : null}
    </FlowSection>
  );
}

/** A harvested plant: its harvest and How I used it (PRD 7.11: a small strip on the plant page). */
function HarvestStrip({ growId }: { growId: string }) {
  const t = useT();
  const h = useHarvestResult(growId);
  const open = () => router.push({ pathname: '/harvested/[id]', params: { id: growId } });
  if (!h.data) return null;
  const dish = h.data.dish;
  return (
    <Banner
      tone="accent"
      icon="trophy"
      title={t('harvest.see')}
      body={dish ? t('harvest.dish.strip', { caption: dish.caption }) : h.data.dishOpen ? t('harvest.dish.add') : t('harvest.done.body', { days: h.data.days })}
      onPress={open}
      actionLabel={t('harvest.see')}
    />
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg },
  flex: { flex: 1, gap: 2 },
  center: { alignItems: 'center', justifyContent: 'center' },
  photo: { aspectRatio: 16 / 10, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.accentSoft },
  photoFoot: { position: 'absolute', left: space.sm, bottom: space.sm, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6 },
  care: { gap: space.xs },
});
