import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  addDays, color as colors, daysToBeatBest, daysToFreeFreeze, istDayKey, MAX_PAUSE_DAYS, monthOf, podiumRuns, radius, rescueAsk, RESCUE_MIN_STREAK, space,
  streakMonth, streakThisWeek, type MessageKey, type StreakCalDay, type StreakInfo,
} from '@nel/shared';
import { failureOf, useBuyFreeze, useGarden, useMe, usePause, useResumePause, useSettings, useStreakInfo, useUpdateSettings } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { monthLabel, monthShort, shortDay, weekdayHeader } from '../src/lib/dates';
import { useStreakToday } from '../src/features/garden/GardenStreak';
import {
  Button, DetailRows, ErrorState, GroupRow, IcePodium, Icon, ListGroup, LoadingState, Note, Pill, Screen, Segmented, Sheet, StreakCalendar, StreakIcon,
  StreakWeek, SwitchRow, Txt, type IceSpot, type StreakIconState,
} from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface };

/**
 * S26 Streak and freezes (PRD 2.4, 5.2, 7.3, 16.4). It opens from the Garden header's streak pill (founder, 27 Dec
 * 2026, after the Cult reference): the streak big with its living icon, what today needs and how far the best is, and
 * this week; then the month as a calendar (back to the first snap's month); then the ice podium of your three longest
 * streaks with the Freezes you hold and a quick buy; then rows: Pause for travel, followers saving the streak, the
 * rules. When today still needs a snap, "Snap today" waits at the bottom.
 */
export default function StreakScreen() {
  const t = useT();
  const info = useStreakInfo();
  const header = <Stack.Screen options={{ title: t('streak.title') }} />;
  if (info.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (info.isError || !info.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(info.error)} onRetry={() => info.refetch()} /></Screen></>;
  }
  return <>{header}<Body s={info.data} /></>;
}

type SheetKind = 'freezes' | 'pause' | 'rules' | null;

function Body({ s }: { s: StreakInfo }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const close = () => setSheet(null);
  const pausedTill = s.pause.days.at(-1);
  const pauseValue = s.pause.days.length && pausedTill
    ? t('streak.rows.pause.on', { date: shortDay(pausedTill, locale) })
    : s.pause.available === 'used' ? t('streak.rows.pause.used') : s.pause.available === 'no_plants' ? undefined : t('streak.rows.pause.plan');
  const rules = useRules();
  const asking = useRescueAsking(s);
  const today = useStreakToday();
  const day = today.today;
  const [month, setMonth] = useState(() => monthOf(day));
  const [picked, setPicked] = useState<string | null>(null);
  const cal = useMemo(() => streakMonth({ month, today: day, log: s.log }), [month, day, s.log]);
  const week = useMemo(() => streakThisWeek({ today: day, log: s.log }), [day, s.log]);
  const weekdays = useMemo(() => weekdayHeader(locale).map((w) => (locale === 'en' ? w.slice(0, 1) : w)), [locale]);
  const dayWord = (d: StreakCalDay) => t(`streak.day.${d.state}` as MessageKey);
  const dayLabel = (d: StreakCalDay) => `${d.today ? `${t('in.today')}, ` : ''}${shortDay(d.day, locale)}: ${dayWord(d)}`;
  const pickedDay = picked ? cal.weeks.flat().find((d) => d?.day === picked) ?? null : null;
  const go = (to: string | null) => { if (to) { setMonth(to); setPicked(null); } };
  const needsSnap = (today.state === 'waiting' || today.state === 'out') && today.hasPlants;

  return (
    <Screen
      withTabBar={false}
      underHeader
      footer={needsSnap ? <Button label={t('streak.snapCta')} icon="camera" size="lg" full onPress={() => router.navigate('/snap')} /> : undefined}
    >
      <View style={styles.card} testID="streak-hero">
        <SmoothFill {...CARD} />
        <Hero s={s} state={today.state} />
        <StreakWeek days={week.days} runs={week.runs} weekdays={weekdays} dayLabel={dayLabel} label={t('streak.week')} />
      </View>
      <StreakCalendar
        month={cal}
        title={monthLabel(cal.month, locale)}
        weekdays={weekdays}
        onPrev={() => go(cal.prev)}
        onNext={() => go(cal.next)}
        prevLabel={t('streak.cal.prev')}
        nextLabel={t('streak.cal.next')}
        dayLabel={dayLabel}
        selected={picked}
        onSelect={setPicked}
        label={t('streak.cal.label', { month: monthLabel(cal.month, locale) })}
        detail={pickedDay ? <Txt variant="smallStrong">{`${shortDay(pickedDay.day, locale)} · ${dayWord(pickedDay)}`}</Txt> : undefined}
        totals={[
          { key: 'done', label: t('streak.cal.snaps'), value: cal.counts.done },
          { key: 'frozen', label: t('streak.cal.freezes'), value: cal.counts.frozen },
          { key: 'paused', label: t('streak.cal.paused'), value: cal.counts.paused },
          { key: 'missed', label: t('streak.cal.missed'), value: cal.counts.missed },
        ]}
      />
      <View style={styles.card} testID="streak-card">
        <SmoothFill {...CARD} />
        <Podium s={s} />
        <FreezeLine s={s} onOpen={() => setSheet('freezes')} />
      </View>
      <ListGroup>
        <GroupRow icon="airplane" label={t('streak.pause')} value={pauseValue} onPress={() => setSheet('pause')} testID="row-pause" />
        <RescueSwitch />
        <GroupRow icon="calendar-outline" label={t('streak.rows.rules')} value={t('streak.rows.rulesN', { n: rules.length })} onPress={() => setSheet('rules')} testID="row-rules" />
      </ListGroup>
      {asking ? <Note icon="snow-outline">{t('rescue.tonight')}</Note> : null}

      <Sheet visible={sheet === 'freezes'} onClose={close} title={t('streak.freezes')}>
        <FreezeSheet s={s} />
      </Sheet>
      <Sheet visible={sheet === 'pause'} onClose={close} title={t('streak.pause')}>
        <Pause s={s} onSaved={close} />
      </Sheet>
      <Sheet visible={sheet === 'rules'} onClose={close} title={t('streak.rules')}>
        <DetailRows items={rules} />
        <Txt variant="small" tone="textMuted">{t('streak.freezes.gift', { n: s.giftEveryDays })}</Txt>
      </Sheet>
    </Screen>
  );
}

function useRules() {
  const t = useT();
  return [
    { icon: 'calendar-outline' as const, label: t('streak.rule.label.day'), text: t('streak.rule.day') },
    { icon: 'snow-outline' as const, label: t('streak.rule.label.missed'), text: t('streak.rule.missed') },
    { icon: 'refresh' as const, label: t('streak.rule.label.comeback'), text: t('streak.rule.comeback') },
    { icon: 'leaf-outline' as const, label: t('streak.rule.label.slow'), text: t('streak.rule.slow') },
    { icon: 'sunny-outline' as const, label: t('streak.rule.label.morning'), text: t('streak.rule.morning') },
    { icon: 'people-outline' as const, label: t('streak.rule.label.rescue'), text: t('rescue.body', { n: RESCUE_MIN_STREAK }) },
  ];
}

/** The streak big with its living icon, what today needs, how far the best is, and the best as a pill. */
function Hero({ s, state }: { s: StreakInfo; state: StreakIconState }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const { current, longest } = s.streak;
  const pausedTill = s.pause.days.at(-1);
  const toBeat = daysToBeatBest(current, longest);
  const todayLine = t(`streak.today.${state}` as MessageKey);
  const sub = pausedTill
    ? t('streak.hero.paused', { date: shortDay(pausedTill, locale) })
    : current === 0
      ? t('streak.hero.newSub')
      : toBeat === 0
        ? t('streak.hero.top')
        : toBeat === 1 ? t('streak.hero.beatOne') : t('streak.hero.beat', { n: toBeat });
  const best = longest > current ? t('streak.hero.best', { n: longest }) : null;
  return (
    <View style={styles.hero} accessible accessibilityRole="header" accessibilityLabel={[t('streak.hero.title', { n: current }), todayLine, sub, best].filter(Boolean).join('. ')}>
      <View style={styles.heroTop}>
        <StreakIcon state={state} size={64} testID={`streak-hero-${state}`} />
        <View style={styles.heroNum}>
          <Txt variant="hero" fixed numberOfLines={1}>{String(current)}</Txt>
          <Txt variant="h3" numberOfLines={1}>{t('streak.pill.unit')}</Txt>
        </View>
        {best ? <Pill label={best} /> : null}
      </View>
      <View style={styles.heroText}>
        <Txt variant="bodyStrong">{todayLine}</Txt>
        <Txt variant="small" tone="textMuted">{sub}</Txt>
      </View>
    </View>
  );
}

/** Your three longest streaks on the ice: the current one is "Now", the longest past one "Best", the others by month. */
function Podium({ s }: { s: StreakInfo }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const spots = useMemo<IceSpot[]>(() => podiumRuns(s.streak.current, s.runs).map((r) => ({
    place: r.place,
    days: r.days,
    now: r.now,
    label: r.now ? t('streak.ice.now') : r.days >= s.streak.longest ? t('streak.ice.best') : r.endedOn ? monthShort(r.endedOn.slice(0, 7), locale) : '',
    accessibilityLabel: r.now
      ? t('streak.ice.nowA11y', { n: r.days })
      : t('streak.ice.pastA11y', { n: r.days, date: r.endedOn ? shortDay(r.endedOn, locale) : '' }),
  })), [s.streak.current, s.streak.longest, s.runs, t, locale]);
  return (
    <View style={styles.podium} accessibilityLabel={t('streak.ice.podiumA11y')}>
      <IcePodium spots={spots} testID="ice-podium" />
    </View>
  );
}

/** "1 of 2 Freezes", how far the next free one is, and a quick buy. The line opens how Freezes work. */
function FreezeLine({ s, onOpen }: { s: StreakInfo; onOpen: () => void }) {
  const t = useT();
  const held = s.streak.freezes;
  const full = held >= s.freezeCap;
  const next = daysToFreeFreeze(s.streak.current, held, s.freezeCap, s.earnEvery);
  const title = t('streak.fz.count', { n: held, cap: s.freezeCap });
  const sub = full || next === null ? t('streak.fz.allReady') : next === 1 ? t('streak.fz.nextOne') : t('streak.fz.next', { n: next });
  const buy = useBuyFreezeAction(s);
  return (
    <View style={styles.freeze}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${sub}`}
        accessibilityHint={t('streak.fz.openHint')}
        style={({ pressed }) => [styles.freezeOpen, pressed && styles.pressed]}
        testID="freeze-line"
      >
        <View style={styles.dot}><Icon name="snow" size={20} /></View>
        <View style={styles.flex}>
          <Txt variant="bodyStrong">{title}</Txt>
          <Txt variant="small" tone="textMuted">{sub}</Txt>
        </View>
      </Pressable>
      <Button
        label={full ? t('streak.fz.fullBtn') : String(s.freezePrice)}
        icon={full ? undefined : 'add'}
        variant={full ? 'secondary' : 'primary'}
        loading={buy.pending}
        onPress={buy.run}
        accessibilityLabel={full ? t('streak.freezes.full') : t('streak.freezes.buy', { price: s.freezePrice })}
      />
    </View>
  );
}

/** Buying a Freeze: says why when the slots are full or the credits are short, and never charges twice. */
function useBuyFreezeAction(s: StreakInfo) {
  const t = useT();
  const toast = useToast((p) => p.show);
  const buy = useBuyFreeze();
  const me = useMe();
  const attempt = useRef(0);
  const full = s.streak.freezes >= s.freezeCap;
  // The account's own balance is the freshest; the server checks again and refuses a short balance anyway.
  const credits = me.data?.credits ?? s.credits;
  const short = credits < s.freezePrice;
  return {
    pending: buy.isPending,
    run: () => {
      if (buy.isPending) return;
      if (full) return toast(t('streak.freezes.full'));
      if (short) return toast(t('streak.freezes.short', { credits, price: s.freezePrice }));
      attempt.current += 1;
      buy.mutate({ key: `freeze:${Date.now()}:${attempt.current}` }, {
        onSuccess: () => toast(t('streak.freezes.bought')),
        onError: (e) => toast(failureOf(e).message),
      });
    },
  };
}

/** How Freezes work, the days they covered lately, gifts, and the buy button. */
function FreezeSheet({ s }: { s: StreakInfo }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const buy = useBuyFreezeAction(s);
  const full = s.streak.freezes >= s.freezeCap;
  return (
    <>
      <Txt tone="textMuted">{t('streak.freezes.body', { every: s.earnEvery })}</Txt>
      {s.frozenDays.length ? <Note icon="snow-outline">{t('streak.freezes.used', { dates: s.frozenDays.map((d) => shortDay(d, locale)).join(', ') })}</Note> : null}
      <Txt variant="small" tone="textMuted">{t('streak.freezes.gift', { n: s.giftEveryDays })}</Txt>
      <Button
        label={full ? t('streak.freezes.full') : t('streak.freezes.buy', { price: s.freezePrice })}
        icon="snow-outline"
        variant="secondary"
        disabled={full}
        loading={buy.pending}
        onPress={buy.run}
      />
    </>
  );
}

/**
 * Save-the-streak rescue (PRD 7.3): the grower chooses whether followers may gift a Freeze. From 9 pm IST, with a
 * streak of 5 days or more, no Freeze and no snap today, followers see the ask; a gift applies only if still needed.
 */
function useRescueAsking(s: StreakInfo): boolean {
  const settings = useSettings();
  const garden = useGarden();
  const on = settings.data?.rescueOptIn ?? false;
  const snapped = (garden.data ?? []).some((g) => g.status === 'done_today');
  return rescueAsk({ optedIn: on, streak: s.streak.current, freezes: s.streak.freezes, snappedToday: snapped }, new Date());
}

function RescueSwitch() {
  const t = useT();
  const settings = useSettings();
  const update = useUpdateSettings();
  return (
    <SwitchRow
      icon="people-outline"
      label={t('streak.rows.rescue')}
      value={settings.data?.rescueOptIn ?? false}
      disabled={!settings.data || update.isPending}
      onChange={(v) => update.mutate({ rescueOptIn: v }, { onError: (e) => useToast.getState().show(failureOf(e).message) })}
    />
  );
}

/** Pause for travel: 1 to 3 days from today or tomorrow, once per crop, for the whole garden; can end early. */
function Pause({ s, onSaved }: { s: StreakInfo; onSaved: () => void }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const toast = useToast((p) => p.show);
  const pause = usePause();
  const resume = useResumePause();
  const [start, setStart] = useState<'today' | 'tomorrow'>('tomorrow');
  const [days, setDays] = useState(2);
  const attempt = useRef(0);
  const today = istDayKey(new Date());
  const from = start === 'today' ? today : addDays(today, 1);
  const to = addDays(from, days - 1);
  const on = s.pause.days;

  if (on.length) {
    const first = on[0]!, last = on.at(-1)!;
    const pausedRange = on.length === 1 ? shortDay(first, locale) : t('streak.pause.range', { from: shortDay(first, locale), to: shortDay(last, locale) });
    return (
      <>
        <View style={styles.trip} accessible accessibilityLabel={`${t('streak.pause.onTitle')}: ${pausedRange}`}>
          <View style={styles.tripIcon}><Icon name="airplane" size={18} tone="accentText" /></View>
          <View style={styles.flex}>
            <Txt variant="h3">{pausedRange}</Txt>
            <Txt variant="small" tone="textMuted">{t('streak.pause.onTitle')}</Txt>
          </View>
        </View>
        <Button
          label={t('streak.pause.end')}
          variant="secondary"
          full
          loading={resume.isPending}
          onPress={() => {
            if (resume.isPending) return;
            attempt.current += 1;
            resume.mutate({ key: `resume:${today}:${attempt.current}` }, {
              onSuccess: () => toast(t('streak.pause.ended')),
              onError: (e) => toast(failureOf(e).message),
            });
          }}
        />
      </>
    );
  }
  if (s.pause.available === 'used') return <Note icon="info-outline">{t('streak.pause.used')}</Note>;
  if (s.pause.available === 'no_plants') return <Note icon="info-outline">{t('streak.pause.none')}</Note>;
  const range = days === 1 ? shortDay(from, locale) : t('streak.pause.range', { from: shortDay(from, locale), to: shortDay(to, locale) });
  return (
    <>
      <Segmented
        options={[{ key: 'today', label: t('streak.pause.today') }, { key: 'tomorrow', label: t('streak.pause.tomorrow') }]}
        value={start}
        onChange={setStart}
      />
      <Segmented
        options={Array.from({ length: MAX_PAUSE_DAYS }, (_, i) => {
          const n = i + 1;
          return { key: String(n) as '1' | '2' | '3', label: n === 1 ? t('streak.pause.day', { n }) : t('streak.pause.daysN', { n }) };
        })}
        value={String(days) as '1' | '2' | '3'}
        onChange={(k) => setDays(Number(k))}
      />
      <View style={styles.trip} accessible accessibilityLabel={`${range}. ${t('streak.pause.keeps')}`}>
        <View style={styles.tripIcon}><Icon name="airplane" size={18} /></View>
        <View style={styles.flex}>
          <Txt variant="h3">{range}</Txt>
          <Txt variant="small" tone="textMuted">{t('streak.pause.keeps')}</Txt>
        </View>
      </View>
      <Button
        label={t('streak.pause.save')}
        full
        loading={pause.isPending}
        onPress={() => {
          if (pause.isPending) return;
          attempt.current += 1;
          pause.mutate({ days, start, key: `pause:${today}:${attempt.current}` }, {
            onSuccess: () => { toast(t('streak.pause.saved')); onSaved(); },
            onError: (e) => toast(failureOf(e).message),
          });
        }}
      />
      <Txt variant="caption" tone="textMuted" align="center">{t('streak.pause.limit')}</Txt>
    </>
  );
}

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), padding: space.md, gap: space.md },
  hero: { gap: space.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroNum: { flex: 1, minWidth: 0, gap: 0 },
  heroText: { gap: 2 },
  flex: { flex: 1, minWidth: 0 },
  podium: { marginHorizontal: -space.xxs },
  freeze: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  freezeOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, borderRadius: radius.sm },
  pressed: { opacity: 0.7 },
  dot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  trip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  tripIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
});
