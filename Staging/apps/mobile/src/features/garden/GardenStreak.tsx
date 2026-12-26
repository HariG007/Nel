import { useCallback, useEffect, useMemo, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { activeWeatherPause, harvestRest, istDayKey, streakFlame } from '@nel/shared';
import { useAppStatus, useGarden, useMe, useStreakInfo } from '../../services';
import { usePrefs } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { StreakPill, type StreakIconState } from '../../ui';

/** Below this width, or with Large text, the pill shows the number alone so the Garden's title keeps its room. */
const UNIT_MIN_WIDTH = 360;

/**
 * The Garden header's streak (founder, 27 Dec 2026; Care moved to the side panel). The icon says today:
 *   lit      today is snapped
 *   frozen   a Freeze covers today
 *   paused   today is protected: a travel pause, a weather pause for the city, or the rest after a harvest
 *   waiting  the streak needs today's snap
 *   out      no streak yet
 * The glow moment plays once, the first time the Garden is in view after the streak went up (today's snap); the
 * streak shown is then remembered, so later visits show the white pill at rest. A streak that fell (a missed day) is
 * remembered quietly. Tapping it opens the streak calendar. Watchers have no grower streak, so they see nothing here.
 */
/** Today's streak and its icon state, from the streak's day log, the garden and the city's weather pause. */
export function useStreakToday() {
  const me = useMe();
  const info = useStreakInfo();
  const garden = useGarden();
  const appStatus = useAppStatus();
  const m = me.data;
  const today = istDayKey(new Date());
  const count = info.data?.streak.current ?? m?.streak.current ?? null;
  const state = useMemo<StreakIconState>(() => {
    const log = info.data?.log;
    const grows = garden.data ?? [];
    const snappedToday = grows.some((g) => g.status === 'done_today') || !!log?.done.includes(today);
    if (log?.frozen.includes(today) && !snappedToday) return 'frozen';
    const weather = m && !m.browseOnly ? activeWeatherPause(appStatus.data, m.city, today) : null;
    const rest = m && garden.isSuccess ? harvestRest({ harvestedOn: m.lastHarvestOn ?? null, activePlants: grows.length, today }) : null;
    const protectedToday = !!log?.paused.includes(today) || !!info.data?.pause.days.includes(today) || !!weather || !!rest;
    const flame = streakFlame({ current: count ?? 0, snappedToday, protectedToday });
    return flame === 'resting' ? 'paused' : flame;
  }, [info.data, garden.data, garden.isSuccess, appStatus.data, m, today, count]);
  const ready = count !== null && info.isSuccess && garden.isSuccess && !info.isFetching;
  return { count, state, ready, today, role: m?.role ?? null, hasPlants: (garden.data ?? []).length > 0 };
}

/** The pill's words for a screen reader: the streak and what today needs. */
export function useStreakLabel(count: number | null, state: StreakIconState): string {
  const t = useT();
  const n = count ?? 0;
  return count === null ? t('streak.pill.loading')
    : state === 'lit' ? t('streak.pill.a11y.lit', { n })
      : state === 'frozen' ? t('streak.pill.a11y.frozen', { n })
        : state === 'paused' ? t('streak.pill.a11y.paused', { n })
          : state === 'waiting' ? t('streak.pill.a11y.waiting', { n })
            : t('streak.pill.a11y.out');
}

export function GardenStreak() {
  const t = useT();
  const { count, state, ready, role } = useStreakToday();
  const label = useStreakLabel(count, state);
  const largeText = usePrefs((s) => s.largeText);
  const seen = usePrefs((s) => s.streakSeen);
  const setSeen = usePrefs((s) => s.setStreakSeen);
  const { width } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));

  // The moment: only with fresh numbers, on screen, and when the streak went up since it was last shown.
  const from = focused && ready && count !== null && seen !== null && count > seen && state === 'lit' ? seen : null;
  useEffect(() => {
    if (!ready || count === null) return;
    // First time ever: remember quietly (an existing streak never replays from zero). A fall: remember quietly too.
    if (seen === null || count < seen) setSeen(count);
    // Up, but today is not lit (a gifted Freeze, a correction): nothing to celebrate, remember it.
    else if (count > seen && state !== 'lit') setSeen(count);
  }, [ready, count, seen, state, setSeen]);
  const end = useCallback(() => { if (count !== null) setSeen(count); }, [count, setSeen]);

  if (role === 'watcher') return null;
  return (
    <StreakPill
      count={count}
      state={state}
      from={from}
      unit={largeText || width < UNIT_MIN_WIDTH ? null : t('streak.pill.unit')}
      label={label}
      hint={t('streak.pill.hint')}
      onPress={() => router.push('/streak')}
      onMomentEnd={end}
      testID="garden-streak"
    />
  );
}
