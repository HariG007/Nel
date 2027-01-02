import { useEffect } from 'react';
import { AppState, DevSettings, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { dayPhase, HUBS, themeForPhase, themeMode, type ThemeMode } from '@nel/shared';
import { useMe } from '../services';
import { useSession } from '../state/session';
import { readThemeHint, saveThemeHint, type ThemeHint } from './hint';

/** After this long away, coming back into a different part of the day reloads quietly into the right theme. */
export const THEME_AWAY_MS = 10 * 60 * 1000;

/** The theme the grower's settings and the sun at their city call for now (a preview override wins). */
export function wantedTheme(hint: ThemeHint = readThemeHint()): ThemeMode {
  if (hint.force) return hint.force;
  const hub = HUBS.find((h) => h.city === hint.city) ?? HUBS[0];
  return themeForPhase(dayPhase(new Date(), hub?.lat, hub?.lng), hint.nightDark);
}

/** Reloads the app's code (the next start picks the theme). Never throws. */
export function reloadApp(): void {
  try {
    if (Platform.OS === 'web') { globalThis.location?.reload(); return; }
    Updates.reloadAsync().catch(() => { if (__DEV__) DevSettings.reload(); });
  } catch {
    // stay as we are: the next start picks the theme
  }
}

/**
 * Keeps the theme in step with the sun at the grower's city: remembers the city hub for the next start (the city
 * name only), and when the app comes back after 10 minutes or more into a different part of the day (day to night
 * or back), reloads so every screen builds its styles in the right theme. A preview override wins.
 */
export function ThemeSync() {
  // The account is asked for only once signed up: before that there is no city to remember.
  const onboarded = useSession((s) => s.stage === 'onboarded');
  useEffect(() => {
    let away = 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') { away = Date.now(); return; }
      if (s !== 'active' || !away) return;
      const long = Date.now() - away >= THEME_AWAY_MS;
      away = 0;
      if (!long) return;
      const hint = readThemeHint();
      if (hint.force) return;
      if (wantedTheme(hint) !== themeMode()) reloadApp();
    });
    return () => sub.remove();
  }, []);
  return onboarded ? <RememberCity /> : null;
}

/** Remembers the grower's city hub for the next start (the city name only). */
function RememberCity() {
  const me = useMe();
  const city = me.data?.city ?? null;
  useEffect(() => { if (city) saveThemeHint({ city }); }, [city]);
  return null;
}
